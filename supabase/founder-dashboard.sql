/* =========================================================
FARWA WORLD — FOUNDER FINANCIAL DASHBOARD
File: supabase/founder-dashboard.sql

Requires:
orders.sql
commissions.sql
refunds.sql
payouts.sql

Access: Trusted backend using service_role only.
========================================================= */

-- =========================================================
-- 1. FOUNDER FINANCIAL DASHBOARD
-- Separate totals by currency.
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_founder_dashboard_summary()
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$

WITH currencies AS (

SELECT currency
FROM public.fw_marketplace_ledger

UNION

SELECT currency
FROM public.fw_founder_expenses

UNION

SELECT currency
FROM public.fw_marketplace_orders

),

ledger_summary AS (

SELECT
    currency,

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission'
    ), 0) AS founder_commission,

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'founder_commission_reversal'
    ), 0) AS founder_reversals,

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payable'
    ), 0) AS seller_payables,

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payable_reversal'
    ), 0) AS seller_reversals,

    COALESCE(SUM(amount) FILTER (
        WHERE entry_type = 'seller_payout'
    ), 0) AS seller_payouts

FROM public.fw_marketplace_ledger
GROUP BY currency

),

expense_summary AS (

SELECT
    currency,
    SUM(amount) AS expenses

FROM public.fw_founder_expenses
GROUP BY currency

),

sales_summary AS (

SELECT
    currency,

    COUNT(*) FILTER (
        WHERE payment_status = 'paid'
    ) AS paid_orders,

    COUNT(*) FILTER (
        WHERE payment_status = 'partially_refunded'
    ) AS partially_refunded_orders,

    COUNT(*) FILTER (
        WHERE payment_status = 'refunded'
    ) AS refunded_orders,

    COALESCE(SUM(total_amount) FILTER (
        WHERE payment_status IN (
            'paid',
            'partially_refunded',
            'refunded',
            'chargeback'
        )
    ), 0) AS recorded_order_value

FROM public.fw_marketplace_orders
GROUP BY currency

),

payout_summary AS (

SELECT
    currency,

    COALESCE(SUM(amount) FILTER (
        WHERE payout_status = 'pending'
    ), 0) AS pending_payouts,

    COALESCE(SUM(amount) FILTER (
        WHERE payout_status = 'processing'
    ), 0) AS processing_payouts,

    COALESCE(SUM(amount) FILTER (
        WHERE payout_status = 'paid'
    ), 0) AS completed_payouts,

    COALESCE(SUM(amount) FILTER (
        WHERE payout_status = 'failed'
    ), 0) AS failed_payouts

FROM public.fw_seller_payouts
GROUP BY currency

)

SELECT JSONB_BUILD_OBJECT(

'generated_at', NOW(),

'currencies',

COALESCE(

    (

        SELECT JSONB_AGG(

            JSONB_BUILD_OBJECT(

                'currency', c.currency,

                'paid_orders',
                COALESCE(s.paid_orders, 0),

                'partially_refunded_orders',
                COALESCE(s.partially_refunded_orders, 0),

                'refunded_orders',
                COALESCE(s.refunded_orders, 0),

                'recorded_order_value',
                COALESCE(s.recorded_order_value, 0),

                'founder_commission',
                COALESCE(l.founder_commission, 0),

                'founder_commission_reversals',
                COALESCE(l.founder_reversals, 0),

                'net_founder_commission',

                COALESCE(l.founder_commission, 0)
                - COALESCE(l.founder_reversals, 0),

                'seller_payables',
                COALESCE(l.seller_payables, 0),

                'seller_payable_reversals',
                COALESCE(l.seller_reversals, 0),

                'net_seller_payables',

                COALESCE(l.seller_payables, 0)
                - COALESCE(l.seller_reversals, 0),

                'seller_payouts',
                COALESCE(l.seller_payouts, 0),

                'pending_payouts',
                COALESCE(p.pending_payouts, 0),

                'processing_payouts',
                COALESCE(p.processing_payouts, 0),

                'completed_payouts',
                COALESCE(p.completed_payouts, 0),

                'failed_payouts',
                COALESCE(p.failed_payouts, 0),

                'business_expenses',
                COALESCE(e.expenses, 0),

                'net_commission_after_expenses',

                COALESCE(l.founder_commission, 0)
                - COALESCE(l.founder_reversals, 0)
                - COALESCE(e.expenses, 0)

            )

        )

        FROM currencies c

        LEFT JOIN ledger_summary l
            ON l.currency = c.currency

        LEFT JOIN expense_summary e
            ON e.currency = c.currency

        LEFT JOIN sales_summary s
            ON s.currency = c.currency

        LEFT JOIN payout_summary p
            ON p.currency = c.currency

    ),

    '[]'::JSONB

)

);

$$;

-- =========================================================
-- 2. MONTHLY FOUNDER REVENUE REPORT
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_founder_monthly_report(
p_year INTEGER DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
p_month INTEGER DEFAULT EXTRACT(MONTH FROM CURRENT_DATE)::INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE

v_start DATE;
v_end DATE;
v_result JSONB;

BEGIN

IF p_year < 2000 OR p_year > 2200 THEN
    RAISE EXCEPTION 'Invalid report year.';
END IF;

IF p_month < 1 OR p_month > 12 THEN
    RAISE EXCEPTION 'Invalid report month.';
END IF;

v_start := MAKE_DATE(p_year, p_month, 1);
v_end := (v_start + INTERVAL '1 month')::DATE;


WITH monthly_ledger AS (

    SELECT
        currency,

        COALESCE(SUM(amount) FILTER (
            WHERE entry_type = 'founder_commission'
        ), 0) AS commission,

        COALESCE(SUM(amount) FILTER (
            WHERE entry_type = 'founder_commission_reversal'
        ), 0) AS commission_reversals,

        COALESCE(SUM(amount) FILTER (
            WHERE entry_type = 'seller_payable'
        ), 0) AS seller_payables,

        COALESCE(SUM(amount) FILTER (
            WHERE entry_type = 'seller_payable_reversal'
        ), 0) AS seller_reversals

    FROM public.fw_marketplace_ledger

    WHERE created_at >= v_start
      AND created_at < v_end

    GROUP BY currency

),

monthly_expenses AS (

    SELECT
        currency,
        SUM(amount) AS expenses

    FROM public.fw_founder_expenses

    WHERE expense_date >= v_start
      AND expense_date < v_end

    GROUP BY currency

),

monthly_payouts AS (

    SELECT
        currency,

        COALESCE(SUM(amount) FILTER (
            WHERE payout_status = 'paid'
              AND processed_at >= v_start
              AND processed_at < v_end
        ), 0) AS paid_payouts

    FROM public.fw_seller_payouts

    GROUP BY currency

)

SELECT COALESCE(

    JSONB_AGG(

        JSONB_BUILD_OBJECT(

            'currency', l.currency,

            'founder_commission', l.commission,

            'commission_reversals', l.commission_reversals,

            'net_commission',
            l.commission - l.commission_reversals,

            'seller_payables', l.seller_payables,

            'seller_reversals', l.seller_reversals,

            'seller_payouts',
            COALESCE(p.paid_payouts, 0),

            'business_expenses',
            COALESCE(e.expenses, 0),

            'net_commission_after_expenses',

            l.commission
            - l.commission_reversals
            - COALESCE(e.expenses, 0)

        )

    ),

    '[]'::JSONB

)

INTO v_result

FROM monthly_ledger l

LEFT JOIN monthly_expenses e
    ON e.currency = l.currency

LEFT JOIN monthly_payouts p
    ON p.currency = l.currency;


RETURN JSONB_BUILD_OBJECT(

    'year', p_year,

    'month', p_month,

    'period_start', v_start,

    'period_end', v_end,

    'report', v_result

);

END;
$$;

-- =========================================================
-- 3. SELLER FINANCIAL SUMMARY
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_founder_seller_financial_report(
p_seller_id UUID,
p_currency TEXT
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$

SELECT JSONB_BUILD_OBJECT(

'seller_id', p_seller_id,

'currency', UPPER(p_currency),

'total_earned',

COALESCE(SUM(amount) FILTER (
    WHERE entry_type = 'seller_payable'
), 0),

'total_reversed',

COALESCE(SUM(amount) FILTER (
    WHERE entry_type = 'seller_payable_reversal'
), 0),

'total_paid',

COALESCE(SUM(amount) FILTER (
    WHERE entry_type = 'seller_payout'
), 0),

'available_balance',

public.fw_get_seller_available_balance(
    p_seller_id,
    UPPER(p_currency)
)

)

FROM public.fw_marketplace_ledger

WHERE seller_id = p_seller_id
AND UPPER(currency) = UPPER(p_currency);

$$;

-- =========================================================
-- 4. SECURITY
-- =========================================================

REVOKE ALL ON FUNCTION
public.fw_founder_dashboard_summary()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_founder_monthly_report(INTEGER, INTEGER)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_founder_seller_financial_report(UUID, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_founder_dashboard_summary()
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_founder_monthly_report(INTEGER, INTEGER)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_founder_seller_financial_report(UUID, TEXT)
TO service_role;

-- =========================================================
-- 5. INSTALLATION CHECK
-- =========================================================

SELECT
'Farwa World Founder Dashboard' AS system_name,
'SQL migration completed' AS setup_status,
NOW() AS installed_at;
