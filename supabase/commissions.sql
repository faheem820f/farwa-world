/* =========================================================
FARWA WORLD — COMMISSION & REVENUE LEDGER
File: supabase/commissions.sql
Version: 1.0.0
Run after: supabase/orders.sql

IMPORTANT:
This file records financial balances.
Actual payouts require an approved payment gateway.
========================================================= */

-- 1. ORDER ITEM SELLER SNAPSHOTS

ALTER TABLE public.fw_marketplace_order_items
ADD COLUMN IF NOT EXISTS seller_id UUID,
ADD COLUMN IF NOT EXISTS category TEXT;

UPDATE public.fw_marketplace_order_items oi
SET
seller_id = p.seller_id,
category = p.category
FROM public.fw_marketplace_products p
WHERE oi.product_id = p.id
AND (oi.seller_id IS NULL OR oi.category IS NULL);

CREATE INDEX IF NOT EXISTS idx_fw_order_items_seller
ON public.fw_marketplace_order_items(seller_id);

-- 2. COMMISSION RULES

CREATE TABLE IF NOT EXISTS public.fw_commission_rules (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
rule_name TEXT NOT NULL,

rule_scope TEXT NOT NULL
    CHECK (rule_scope IN ('default', 'category', 'seller')),

category TEXT,
seller_id UUID,

commission_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
is_active BOOLEAN NOT NULL DEFAULT TRUE,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_commission_rate_range
    CHECK (commission_rate >= 0 AND commission_rate <= 100),

CONSTRAINT fw_commission_scope_check
    CHECK (
        (rule_scope = 'default'
            AND category IS NULL AND seller_id IS NULL)
        OR
        (rule_scope = 'category'
            AND category IS NOT NULL AND seller_id IS NULL)
        OR
        (rule_scope = 'seller'
            AND seller_id IS NOT NULL AND category IS NULL)
    )

);

CREATE UNIQUE INDEX IF NOT EXISTS fw_commission_default_unique
ON public.fw_commission_rules(rule_scope)
WHERE rule_scope = 'default';

CREATE UNIQUE INDEX IF NOT EXISTS fw_commission_category_unique
ON public.fw_commission_rules(category)
WHERE rule_scope = 'category';

CREATE UNIQUE INDEX IF NOT EXISTS fw_commission_seller_unique
ON public.fw_commission_rules(seller_id)
WHERE rule_scope = 'seller';

INSERT INTO public.fw_commission_rules (
rule_name,
rule_scope,
commission_rate,
is_active
)
VALUES ('Default Commission', 'default', 0, TRUE)
ON CONFLICT DO NOTHING;

-- 3. FINANCIAL LEDGER

CREATE TABLE IF NOT EXISTS public.fw_marketplace_ledger (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

entry_reference TEXT NOT NULL UNIQUE,

entry_type TEXT NOT NULL CHECK (
    entry_type IN (
        'founder_commission',
        'seller_payable',
        'founder_commission_reversal',
        'seller_payable_reversal',
        'seller_payout',
        'seller_payout_reversal',
        'refund_adjustment',
        'chargeback_adjustment'
    )
),

order_id UUID REFERENCES public.fw_marketplace_orders(id)
    ON DELETE RESTRICT,

order_item_id UUID REFERENCES public.fw_marketplace_order_items(id)
    ON DELETE RESTRICT,

seller_id UUID,
currency TEXT NOT NULL,
amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
description TEXT,
reference_id TEXT,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_ledger_order
ON public.fw_marketplace_ledger(order_id);

CREATE INDEX IF NOT EXISTS idx_fw_ledger_seller
ON public.fw_marketplace_ledger(seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fw_ledger_type
ON public.fw_marketplace_ledger(entry_type, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS fw_ledger_order_item_type_unique
ON public.fw_marketplace_ledger(order_item_id, entry_type)
WHERE order_item_id IS NOT NULL
AND entry_type IN (
'founder_commission',
'seller_payable',
'founder_commission_reversal',
'seller_payable_reversal'
);

-- 4. SELLER PAYOUTS

CREATE TABLE IF NOT EXISTS public.fw_seller_payouts (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

payout_reference TEXT NOT NULL UNIQUE,
seller_id UUID NOT NULL,

amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
currency TEXT NOT NULL,

payout_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (
        payout_status IN (
            'pending',
            'processing',
            'paid',
            'failed',
            'cancelled',
            'reversed'
        )
    ),

payment_provider TEXT,
provider_reference TEXT,
failure_reason TEXT,

requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
processed_at TIMESTAMPTZ,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_payout_seller
ON public.fw_seller_payouts(seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fw_payout_status
ON public.fw_seller_payouts(payout_status);

-- 5. UPDATED AT FUNCTION

CREATE OR REPLACE FUNCTION public.fw_commission_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
NEW.updated_at = NOW();
RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fw_commission_rules_updated_at
ON public.fw_commission_rules;

CREATE TRIGGER trg_fw_commission_rules_updated_at
BEFORE UPDATE ON public.fw_commission_rules
FOR EACH ROW
EXECUTE FUNCTION public.fw_commission_set_updated_at();

DROP TRIGGER IF EXISTS trg_fw_seller_payouts_updated_at
ON public.fw_seller_payouts;

CREATE TRIGGER trg_fw_seller_payouts_updated_at
BEFORE UPDATE ON public.fw_seller_payouts
FOR EACH ROW
EXECUTE FUNCTION public.fw_commission_set_updated_at();

-- 6. GET COMMISSION RATE
-- Priority: Seller > Category > Default

CREATE OR REPLACE FUNCTION public.fw_get_commission_rate(
p_seller_id UUID,
p_category TEXT
)
RETURNS NUMERIC
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_rate NUMERIC;
BEGIN

SELECT commission_rate
INTO v_rate
FROM public.fw_commission_rules
WHERE rule_scope = 'seller'
  AND seller_id = p_seller_id
  AND is_active = TRUE
LIMIT 1;

IF FOUND THEN
    RETURN v_rate;
END IF;

SELECT commission_rate
INTO v_rate
FROM public.fw_commission_rules
WHERE rule_scope = 'category'
  AND category = p_category
  AND is_active = TRUE
LIMIT 1;

IF FOUND THEN
    RETURN v_rate;
END IF;

SELECT commission_rate
INTO v_rate
FROM public.fw_commission_rules
WHERE rule_scope = 'default'
  AND is_active = TRUE
LIMIT 1;

RETURN COALESCE(v_rate, 0);

END;
$$;

-- 7. POST COMMISSIONS AFTER VERIFIED PAYMENT

CREATE OR REPLACE FUNCTION public.fw_post_order_commissions(
p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_order RECORD;
v_item RECORD;

v_rate NUMERIC(7,4);
v_commission NUMERIC(14,2);
v_seller_payable NUMERIC(14,2);

v_founder_total NUMERIC(14,2) := 0;
v_seller_total NUMERIC(14,2) := 0;
v_processed INTEGER := 0;

BEGIN

SELECT *
INTO v_order
FROM public.fw_marketplace_orders
WHERE id = p_order_id
FOR UPDATE;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
END IF;

IF v_order.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'Verified payment required.';
END IF;

IF v_order.order_status IN ('cancelled', 'expired', 'refunded') THEN
    RAISE EXCEPTION 'Order is not eligible for commission.';
END IF;

IF EXISTS (
    SELECT 1
    FROM public.fw_marketplace_ledger
    WHERE order_id = p_order_id
    AND entry_type IN ('founder_commission', 'seller_payable')
) THEN
    RAISE EXCEPTION 'Commission already posted.';
END IF;

FOR v_item IN
    SELECT *
    FROM public.fw_marketplace_order_items
    WHERE order_id = p_order_id
    ORDER BY id
LOOP

    IF v_item.seller_id IS NULL THEN
        RAISE EXCEPTION 'Seller information missing.';
    END IF;

    v_rate := public.fw_get_commission_rate(
        v_item.seller_id,
        v_item.category
    );

    v_commission := ROUND(
        (v_item.unit_price * v_item.quantity) * v_rate / 100,
        2
    );

    v_seller_payable :=
        (v_item.unit_price * v_item.quantity)
        + v_item.delivery_fee
        - v_commission;

    IF v_seller_payable < 0 THEN
        RAISE EXCEPTION 'Invalid seller payable.';
    END IF;

    INSERT INTO public.fw_marketplace_ledger (
        entry_reference,
        entry_type,
        order_id,
        order_item_id,
        seller_id,
        currency,
        amount,
        description
    )
    VALUES (
        'FW-COM-' || v_item.id::TEXT,
        'founder_commission',
        p_order_id,
        v_item.id,
        v_item.seller_id,
        v_order.currency,
        v_commission,
        'Farwa World founder commission'
    );

    INSERT INTO public.fw_marketplace_ledger (
        entry_reference,
        entry_type,
        order_id,
        order_item_id,
        seller_id,
        currency,
        amount,
        description
    )
    VALUES (
        'FW-SELLER-' || v_item.id::TEXT,
        'seller_payable',
        p_order_id,
        v_item.id,
        v_item.seller_id,
        v_order.currency,
        v_seller_payable,
        'Seller payable after commission'
    );

    v_founder_total := v_founder_total + v_commission;
    v_seller_total := v_seller_total + v_seller_payable;
    v_processed := v_processed + 1;

END LOOP;

RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'order_id', p_order_id,
    'processed_items', v_processed,
    'currency', v_order.currency,
    'founder_commission', v_founder_total,
    'seller_payable', v_seller_total
);

END;
$$;

-- 8. SECURITY

ALTER TABLE public.fw_commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fw_marketplace_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fw_seller_payouts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fw_commission_rules
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_marketplace_ledger
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_seller_payouts
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.fw_commission_rules TO service_role;

GRANT SELECT, INSERT
ON public.fw_marketplace_ledger TO service_role;

GRANT SELECT, INSERT, UPDATE
ON public.fw_seller_payouts TO service_role;

-- 9. FUNCTION PERMISSIONS

REVOKE ALL ON FUNCTION
public.fw_get_commission_rate(UUID, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_post_order_commissions(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_get_commission_rate(UUID, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_post_order_commissions(UUID)
TO service_role;

-- 10. INSTALLATION CHECK

SELECT
'Farwa World Commission System' AS system_name,
'Installed' AS setup_status,
NOW() AS installed_at;
