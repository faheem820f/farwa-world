/* =========================================================
FARWA WORLD — REFUNDS & FINANCIAL REVERSALS
File: supabase/refunds.sql

Features:

1. Refund records
2. Partial and full refunds
3. Chargeback records
4. Founder commission reversals
5. Seller payable reversals
6. Duplicate webhook protection
7. Server-side-only financial processing

Run after:
orders.sql
commissions.sql
payment-webhooks.sql
========================================================= */

-- =========================================================
-- 1. REFUND RECORDS
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_marketplace_refunds (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

order_id UUID NOT NULL
    REFERENCES public.fw_marketplace_orders(id)
    ON DELETE RESTRICT,

provider_event_id TEXT NOT NULL UNIQUE,

provider_reference TEXT,

refund_type TEXT NOT NULL
    CHECK (
        refund_type IN ('refund', 'chargeback')
    ),

refund_status TEXT NOT NULL DEFAULT 'completed'
    CHECK (
        refund_status IN (
            'completed',
            'reversed',
            'disputed'
        )
    ),

amount NUMERIC(14,2) NOT NULL
    CHECK (amount > 0),

currency TEXT NOT NULL,

reason TEXT,

processed_by TEXT NOT NULL DEFAULT 'verified_backend',

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_refunds_order
ON public.fw_marketplace_refunds(order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fw_refunds_status
ON public.fw_marketplace_refunds(refund_status);

-- =========================================================
-- 2. LEDGER REVERSAL REFERENCES
-- Multiple partial refunds must be allowed.
-- Existing unique index on (order_item_id, entry_type)
-- must not block separate refund events.
-- =========================================================

DROP INDEX IF EXISTS
public.fw_ledger_order_item_type_unique;

CREATE UNIQUE INDEX IF NOT EXISTS
fw_ledger_entry_reference_unique
ON public.fw_marketplace_ledger(entry_reference);

-- =========================================================
-- 3. PROCESS VERIFIED REFUND OR CHARGEBACK

-- IMPORTANT:
-- Only call this function from a trusted backend after
-- verifying the payment provider's webhook signature.
-- Never call it directly from the browser.
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_process_verified_refund(
p_order_id UUID,
p_provider_event_id TEXT,
p_provider_reference TEXT,
p_amount NUMERIC,
p_currency TEXT,
p_reason TEXT DEFAULT NULL,
p_refund_type TEXT DEFAULT 'refund'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE

v_order RECORD;

v_order_total NUMERIC(14,2);
v_previous_refunds NUMERIC(14,2);
v_remaining NUMERIC(14,2);

v_commission_total NUMERIC(14,2);
v_seller_total NUMERIC(14,2);

v_commission_reversal NUMERIC(14,2);
v_seller_reversal NUMERIC(14,2);

v_ratio NUMERIC;

v_refund_id UUID;

v_event_exists BOOLEAN;

BEGIN

-- Validate request

IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be greater than zero.';
END IF;

IF p_provider_event_id IS NULL
   OR LENGTH(TRIM(p_provider_event_id)) = 0 THEN
    RAISE EXCEPTION 'Provider event ID is required.';
END IF;

IF p_refund_type NOT IN ('refund', 'chargeback') THEN
    RAISE EXCEPTION 'Invalid refund type.';
END IF;

IF p_currency IS NULL OR LENGTH(TRIM(p_currency)) = 0 THEN
    RAISE EXCEPTION 'Currency is required.';
END IF;


-- Lock order against concurrent financial operations

SELECT *
INTO v_order
FROM public.fw_marketplace_orders
WHERE id = p_order_id
FOR UPDATE;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
END IF;


-- Verify currency

IF UPPER(v_order.currency) <> UPPER(p_currency) THEN
    RAISE EXCEPTION 'Refund currency does not match order currency.';
END IF;


-- Only paid orders can be refunded or charged back

IF v_order.payment_status NOT IN (
    'paid',
    'partially_refunded',
    'chargeback'
) THEN
    RAISE EXCEPTION 'Order is not eligible for refund.';
END IF;


-- Idempotency check

SELECT EXISTS (
    SELECT 1
    FROM public.fw_marketplace_refunds
    WHERE provider_event_id = p_provider_event_id
)
INTO v_event_exists;

IF v_event_exists THEN
    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'duplicate', TRUE,
        'message', 'This provider event was already processed.'
    );
END IF;


-- Calculate original order total from saved order items

SELECT COALESCE(SUM(line_total), 0)
INTO v_order_total
FROM public.fw_marketplace_order_items
WHERE order_id = p_order_id;

IF v_order_total <= 0 THEN
    RAISE EXCEPTION 'Order total could not be calculated.';
END IF;


-- Calculate previous completed refunds and chargebacks

SELECT COALESCE(SUM(amount), 0)
INTO v_previous_refunds
FROM public.fw_marketplace_refunds
WHERE order_id = p_order_id
  AND refund_status = 'completed';


v_remaining := v_order_total - v_previous_refunds;

IF p_amount > v_remaining THEN
    RAISE EXCEPTION
        'Refund exceeds the remaining refundable amount.';
END IF;


-- Commission and seller payable already posted?

SELECT
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission'
    ), 0),

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payable'
    ), 0)

INTO
    v_commission_total,
    v_seller_total

FROM public.fw_marketplace_ledger
WHERE order_id = p_order_id;


-- Store refund event

INSERT INTO public.fw_marketplace_refunds (
    order_id,
    provider_event_id,
    provider_reference,
    refund_type,
    refund_status,
    amount,
    currency,
    reason
)
VALUES (
    p_order_id,
    p_provider_event_id,
    p_provider_reference,
    p_refund_type,
    'completed',
    p_amount,
    UPPER(p_currency),
    p_reason
)
RETURNING id INTO v_refund_id;


-- Calculate proportional financial reversals.
-- Ledger amounts remain positive; reversal is identified
-- by its entry_type.

v_ratio := p_amount / v_order_total;

v_commission_reversal := ROUND(
    v_commission_total * v_ratio,
    2
);

v_seller_reversal := ROUND(
    v_seller_total * v_ratio,
    2
);


-- Founder commission reversal

IF v_commission_reversal > 0 THEN

    INSERT INTO public.fw_marketplace_ledger (
        entry_reference,
        entry_type,
        order_id,
        seller_id,
        currency,
        amount,
        description,
        reference_id
    )
    VALUES (
        'FW-REFUND-FOUNDER-' || v_refund_id::TEXT,
        'founder_commission_reversal',
        p_order_id,
        NULL,
        UPPER(p_currency),
        v_commission_reversal,
        'Founder commission reversal',
        p_provider_event_id
    );

END IF;


-- Seller payable reversal

IF v_seller_reversal > 0 THEN

    INSERT INTO public.fw_marketplace_ledger (
        entry_reference,
        entry_type,
        order_id,
        seller_id,
        currency,
        amount,
        description,
        reference_id
    )
    SELECT
        'FW-REFUND-SELLER-' || v_refund_id::TEXT,
        'seller_payable_reversal',
        p_order_id,
        NULL,
        UPPER(p_currency),
        v_seller_reversal,
        'Seller payable reversal',
        p_provider_event_id;

END IF;


-- Update order payment status

IF p_refund_type = 'chargeback' THEN

    UPDATE public.fw_marketplace_orders
    SET
        payment_status = 'chargeback',
        updated_at = NOW()
    WHERE id = p_order_id;

ELSIF p_amount >= v_remaining THEN

    UPDATE public.fw_marketplace_orders
    SET
        payment_status = 'refunded',
        order_status = 'refunded',
        updated_at = NOW()
    WHERE id = p_order_id;

ELSE

    UPDATE public.fw_marketplace_orders
    SET
        payment_status = 'partially_refunded',
        updated_at = NOW()
    WHERE id = p_order_id;

END IF;


RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'refund_id', v_refund_id,
    'order_id', p_order_id,
    'refund_type', p_refund_type,
    'refund_amount', p_amount,
    'currency', UPPER(p_currency),
    'founder_commission_reversed',
        v_commission_reversal,
    'seller_payable_reversed',
        v_seller_reversal,
    'remaining_refundable_amount',
        v_remaining - p_amount
);

END;
$$;

-- =========================================================
-- 4. SECURITY — SERVER ONLY
-- =========================================================

ALTER TABLE public.fw_marketplace_refunds
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fw_marketplace_refunds
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON public.fw_marketplace_refunds
TO service_role;

REVOKE ALL ON FUNCTION
public.fw_process_verified_refund(
UUID,
TEXT,
TEXT,
NUMERIC,
TEXT,
TEXT,
TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_process_verified_refund(
UUID,
TEXT,
TEXT,
NUMERIC,
TEXT,
TEXT,
TEXT
)
TO service_role;

-- =========================================================
-- 5. INSTALLATION CHECK
-- =========================================================

SELECT
'Farwa World Refund & Chargeback System' AS system_name,
'SQL migration completed' AS setup_status,
NOW() AS installed_at;
