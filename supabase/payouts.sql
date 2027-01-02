/* =========================================================
FARWA WORLD — SELLER PAYOUT & FOUNDER REVENUE
File: supabase/payouts.sql

Requires:
commissions.sql
refunds.sql

IMPORTANT:
Actual money transfers require a verified payment gateway.
This SQL records and controls payout accounting.
========================================================= */

-- =========================================================
-- 1. FOUNDER BUSINESS EXPENSES
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_founder_expenses (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

expense_reference TEXT NOT NULL UNIQUE,

expense_category TEXT NOT NULL,

description TEXT,

amount NUMERIC(14,2) NOT NULL
    CHECK (amount > 0),

currency TEXT NOT NULL,

expense_date DATE NOT NULL DEFAULT CURRENT_DATE,

recorded_by UUID,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_founder_expenses_date
ON public.fw_founder_expenses(expense_date DESC);

-- =========================================================
-- 2. SELLER AVAILABLE BALANCE
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_get_seller_available_balance(
p_seller_id UUID,
p_currency TEXT
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_earned NUMERIC(14,2);
v_reversed NUMERIC(14,2);
v_paid NUMERIC(14,2);
v_reserved NUMERIC(14,2);
BEGIN

SELECT
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payable'
    ), 0),

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payable_reversal'
    ), 0),

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payout'
    ), 0)

INTO
    v_earned,
    v_reversed,
    v_paid

FROM public.fw_marketplace_ledger
WHERE seller_id = p_seller_id
  AND UPPER(currency) = UPPER(p_currency);


SELECT COALESCE(SUM(amount), 0)
INTO v_reserved
FROM public.fw_seller_payouts
WHERE seller_id = p_seller_id
  AND UPPER(currency) = UPPER(p_currency)
  AND payout_status IN ('pending', 'processing');


RETURN GREATEST(
    0,
    v_earned - v_reversed - v_paid - v_reserved
);

END;
$$;

-- =========================================================
-- 3. CREATE SELLER PAYOUT REQUEST
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_create_seller_payout_request(
p_seller_id UUID,
p_amount NUMERIC,
p_currency TEXT,
p_payout_reference TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_available NUMERIC(14,2);
v_payout_id UUID;
BEGIN

IF p_seller_id IS NULL THEN
    RAISE EXCEPTION 'Seller ID is required.';
END IF;

IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payout amount must be greater than zero.';
END IF;

IF p_currency IS NULL OR LENGTH(TRIM(p_currency)) = 0 THEN
    RAISE EXCEPTION 'Currency is required.';
END IF;

IF p_payout_reference IS NULL
   OR LENGTH(TRIM(p_payout_reference)) = 0 THEN
    RAISE EXCEPTION 'Payout reference is required.';
END IF;


-- Prevent simultaneous payout requests from overspending balance.

PERFORM pg_advisory_xact_lock(
    hashtextextended(
        p_seller_id::TEXT || ':' || UPPER(p_currency),
        0
    )
);


v_available :=
    public.fw_get_seller_available_balance(
        p_seller_id,
        UPPER(p_currency)
    );


IF p_amount > v_available THEN
    RAISE EXCEPTION
        'Insufficient seller balance. Available: %',
        v_available;
END IF;


INSERT INTO public.fw_seller_payouts (
    payout_reference,
    seller_id,
    amount,
    currency,
    payout_status
)
VALUES (
    p_payout_reference,
    p_seller_id,
    p_amount,
    UPPER(p_currency),
    'pending'
)
RETURNING id INTO v_payout_id;


RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'payout_id', v_payout_id,
    'payout_reference', p_payout_reference,
    'amount', p_amount,
    'currency', UPPER(p_currency),
    'status', 'pending',
    'available_balance', v_available - p_amount
);

END;
$$;

-- =========================================================
-- 4. PROCESS VERIFIED PAYOUT RESULT

-- Backend must verify the payment provider's response.
-- Never mark payout as paid from frontend.
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_process_seller_payout(
p_payout_id UUID,
p_new_status TEXT,
p_provider_reference TEXT DEFAULT NULL,
p_failure_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_payout RECORD;
v_available NUMERIC(14,2);
BEGIN

IF p_new_status NOT IN ('processing', 'paid', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid payout status.';
END IF;


SELECT *
INTO v_payout
FROM public.fw_seller_payouts
WHERE id = p_payout_id
FOR UPDATE;


IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found.';
END IF;


PERFORM pg_advisory_xact_lock(
    hashtextextended(
        v_payout.seller_id::TEXT || ':' || UPPER(v_payout.currency),
        0
    )
);


IF v_payout.payout_status IN ('paid', 'failed', 'cancelled') THEN

    IF v_payout.payout_status = p_new_status THEN
        RETURN JSONB_BUILD_OBJECT(
            'success', TRUE,
            'duplicate', TRUE,
            'payout_id', p_payout_id,
            'status', v_payout.payout_status
        );
    END IF;

    RAISE EXCEPTION 'Finalized payout cannot be changed.';
END IF;


IF p_new_status = 'paid' THEN

    IF p_provider_reference IS NULL
       OR LENGTH(TRIM(p_provider_reference)) = 0 THEN
        RAISE EXCEPTION 'Verified provider reference is required.';
    END IF;


    v_available :=
        public.fw_get_seller_available_balance(
            v_payout.seller_id,
            v_payout.currency
        )
        + v_payout.amount;


    IF v_payout.amount > v_available THEN
        RAISE EXCEPTION 'Insufficient balance for payout.';
    END IF;


    UPDATE public.fw_seller_payouts
    SET
        payout_status = 'paid',
        provider_reference = p_provider_reference,
        processed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_payout_id;


    INSERT INTO public.fw_marketplace_ledger (
        entry_reference,
        entry_type,
        seller_id,
        currency,
        amount,
        description,
        reference_id
    )
    VALUES (
        'FW-PAYOUT-' || p_payout_id::TEXT,
        'seller_payout',
        v_payout.seller_id,
        v_payout.currency,
        v_payout.amount,
        'Verified seller payout',
        p_provider_reference
    );


ELSIF p_new_status = 'processing' THEN

    UPDATE public.fw_seller_payouts
    SET
        payout_status = 'processing',
        provider_reference = p_provider_reference,
        updated_at = NOW()
    WHERE id = p_payout_id;


ELSE

    UPDATE public.fw_seller_payouts
    SET
        payout_status = p_new_status,
        failure_reason = p_failure_reason,
        provider_reference = p_provider_reference,
        processed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_payout_id;

END IF;


RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'payout_id', p_payout_id,
    'status', p_new_status,
    'amount', v_payout.amount,
    'currency', v_payout.currency
);

END;
$$;

-- =========================================================
-- 5. FOUNDER FINANCIAL SUMMARY
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_get_founder_financial_summary()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_result JSONB;
BEGIN

SELECT JSONB_BUILD_OBJECT(

    'total_founder_commission',
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission'
    ), 0),

    'commission_reversals',
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission_reversal'
    ), 0),

    'net_founder_commission',
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission'
    ), 0)
    -
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission_reversal'
    ), 0),

    'total_seller_payables',
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payable'
    ), 0),

    'total_seller_payouts',
    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payout'
    ), 0)

)
INTO v_result

FROM public.fw_marketplace_ledger;


RETURN v_result;

END;
$$;

-- =========================================================
-- 6. EXPENSE SUMMARY
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_get_founder_expense_summary(
p_currency TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_total NUMERIC(14,2);
BEGIN

SELECT COALESCE(SUM(amount), 0)
INTO v_total
FROM public.fw_founder_expenses
WHERE UPPER(currency) = UPPER(p_currency);


RETURN JSONB_BUILD_OBJECT(
    'currency', UPPER(p_currency),
    'total_expenses', v_total
);

END;
$$;

-- =========================================================
-- 7. SECURITY — SERVER SIDE ONLY
-- =========================================================

ALTER TABLE public.fw_founder_expenses
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fw_founder_expenses
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON public.fw_founder_expenses
TO service_role;

REVOKE ALL ON FUNCTION
public.fw_get_seller_available_balance(UUID, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_create_seller_payout_request(UUID, NUMERIC, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_process_seller_payout(UUID, TEXT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_get_founder_financial_summary()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_get_founder_expense_summary(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_get_seller_available_balance(UUID, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_create_seller_payout_request(UUID, NUMERIC, TEXT, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_process_seller_payout(UUID, TEXT, TEXT, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_get_founder_financial_summary()
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_get_founder_expense_summary(TEXT)
TO service_role;

-- =========================================================
-- 8. INSTALLATION CHECK
-- =========================================================

SELECT
'Farwa World Seller Payout & Founder Revenue' AS system_name,
'SQL migration completed' AS setup_status,
NOW() AS installed_at;
