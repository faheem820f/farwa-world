/* =========================================================
FARWA WORLD — PAYMENT WEBHOOK FOUNDATION
File: supabase/payment-webhooks.sql
Version: 1.0.0

DEPENDENCIES:

- supabase/orders.sql
- supabase/commissions.sql

SECURITY:

- Only trusted server-side backend may call processing RPC.
- Never expose service_role key in browser JavaScript.
- Verify provider webhook signatures in backend BEFORE
  calling the database processing function.
  ========================================================= */

-- =========================================================
-- 1. PAYMENT TRANSACTIONS
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_payment_transactions (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

order_id UUID NOT NULL
    REFERENCES public.fw_marketplace_orders(id)
    ON DELETE RESTRICT,

provider TEXT NOT NULL,
provider_reference TEXT,

payment_method TEXT,

amount NUMERIC(14,2) NOT NULL,
currency TEXT NOT NULL,

transaction_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (
        transaction_status IN (
            'pending',
            'processing',
            'succeeded',
            'failed',
            'cancelled',
            'refunded',
            'partially_refunded',
            'chargeback'
        )
    ),

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_payment_amount_positive
    CHECK (amount > 0)

);

CREATE INDEX IF NOT EXISTS idx_fw_payment_transactions_order
ON public.fw_payment_transactions(order_id);

CREATE INDEX IF NOT EXISTS idx_fw_payment_transactions_provider
ON public.fw_payment_transactions(provider, provider_reference);

-- =========================================================
-- 2. WEBHOOK EVENT LOG
-- Idempotency: one provider event is recorded once.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_payment_webhook_events (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

provider TEXT NOT NULL,

provider_event_id TEXT NOT NULL,

event_type TEXT NOT NULL,

provider_reference TEXT,

order_id UUID
    REFERENCES public.fw_marketplace_orders(id)
    ON DELETE RESTRICT,

processing_status TEXT NOT NULL DEFAULT 'received'
    CHECK (
        processing_status IN (
            'received',
            'processed',
            'ignored',
            'failed'
        )
    ),

processing_message TEXT,

received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

processed_at TIMESTAMPTZ,

CONSTRAINT fw_webhook_provider_event_unique
    UNIQUE (provider, provider_event_id)

);

CREATE INDEX IF NOT EXISTS idx_fw_webhook_order
ON public.fw_payment_webhook_events(order_id);

CREATE INDEX IF NOT EXISTS idx_fw_webhook_status
ON public.fw_payment_webhook_events(processing_status);

-- =========================================================
-- 3. ENABLE RLS
-- =========================================================

ALTER TABLE public.fw_payment_transactions
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_payment_webhook_events
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fw_payment_transactions
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_payment_webhook_events
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE
ON public.fw_payment_transactions
TO service_role;

GRANT SELECT, INSERT, UPDATE
ON public.fw_payment_webhook_events
TO service_role;

-- =========================================================
-- 4. UPDATED AT TRIGGER
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_payment_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
NEW.updated_at = NOW();
RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fw_payment_transactions_updated_at
ON public.fw_payment_transactions;

CREATE TRIGGER trg_fw_payment_transactions_updated_at
BEFORE UPDATE ON public.fw_payment_transactions
FOR EACH ROW
EXECUTE FUNCTION public.fw_payment_set_updated_at();

-- =========================================================
-- 5. PROCESS VERIFIED PAYMENT EVENT

-- IMPORTANT:
-- Call this function ONLY after the backend has verified
-- the payment provider's webhook signature and authenticity.

-- It does NOT verify external provider signatures itself.
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_process_verified_payment(
p_provider TEXT,
p_provider_event_id TEXT,
p_event_type TEXT,
p_order_id UUID,
p_provider_reference TEXT,
p_amount NUMERIC,
p_currency TEXT,
p_payment_method TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_order RECORD;
v_event_id UUID;
v_inserted_event UUID;
v_existing_event_status TEXT;
v_transaction_id UUID;
v_normalized_event TEXT;
BEGIN

-- -----------------------------------------------------
-- A. BASIC INPUT VALIDATION
-- -----------------------------------------------------

IF NULLIF(TRIM(p_provider), '') IS NULL
   OR NULLIF(TRIM(p_provider_event_id), '') IS NULL
   OR NULLIF(TRIM(p_event_type), '') IS NULL
   OR p_order_id IS NULL
   OR NULLIF(TRIM(p_provider_reference), '') IS NULL
   OR p_amount IS NULL
   OR p_amount <= 0
   OR NULLIF(TRIM(p_currency), '') IS NULL
THEN
    RAISE EXCEPTION 'Invalid payment event information.';
END IF;

v_normalized_event := LOWER(TRIM(p_event_type));


-- -----------------------------------------------------
-- B. LOCK ORDER
-- -----------------------------------------------------

SELECT *
INTO v_order
FROM public.fw_marketplace_orders
WHERE id = p_order_id
FOR UPDATE;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
END IF;


-- -----------------------------------------------------
-- C. VERIFY AMOUNT AND CURRENCY
-- -----------------------------------------------------

IF ROUND(v_order.grand_total, 2) <> ROUND(p_amount, 2) THEN
    RAISE EXCEPTION 'Payment amount does not match order total.';
END IF;

IF UPPER(v_order.currency) <> UPPER(TRIM(p_currency)) THEN
    RAISE EXCEPTION 'Payment currency does not match order currency.';
END IF;


-- -----------------------------------------------------
-- D. RECORD EVENT ONCE
-- -----------------------------------------------------

INSERT INTO public.fw_payment_webhook_events (
    provider,
    provider_event_id,
    event_type,
    provider_reference,
    order_id,
    processing_status
)
VALUES (
    TRIM(p_provider),
    TRIM(p_provider_event_id),
    TRIM(p_event_type),
    TRIM(p_provider_reference),
    p_order_id,
    'received'
)
ON CONFLICT (provider, provider_event_id)
DO NOTHING
RETURNING id INTO v_inserted_event;


IF v_inserted_event IS NULL THEN

    SELECT processing_status
    INTO v_existing_event_status
    FROM public.fw_payment_webhook_events
    WHERE provider = TRIM(p_provider)
      AND provider_event_id = TRIM(p_provider_event_id);

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'duplicate', TRUE,
        'processing_status', v_existing_event_status,
        'message', 'This provider event was already received.'
    );

END IF;

v_event_id := v_inserted_event;


-- -----------------------------------------------------
-- E. HANDLE SUCCESSFUL PAYMENT
-- -----------------------------------------------------

IF v_normalized_event IN (
    'payment.succeeded',
    'payment_success',
    'charge.succeeded'
) THEN

    IF v_order.payment_status = 'paid' THEN

        UPDATE public.fw_payment_webhook_events
        SET
            processing_status = 'ignored',
            processing_message = 'Order was already marked paid.',
            processed_at = NOW()
        WHERE id = v_event_id;

        RETURN JSONB_BUILD_OBJECT(
            'success', TRUE,
            'duplicate_payment', TRUE,
            'message', 'Order was already paid.'
        );

    END IF;

    IF v_order.order_status <> 'pending_payment'
       OR v_order.inventory_reserved <> TRUE
       OR v_order.reservation_expires_at <= NOW()
    THEN

        UPDATE public.fw_payment_webhook_events
        SET
            processing_status = 'failed',
            processing_message =
                'Order is not eligible for payment confirmation.',
            processed_at = NOW()
        WHERE id = v_event_id;

        RAISE EXCEPTION
            'Order reservation is no longer valid. Manual reconciliation required.';
    END IF;


    UPDATE public.fw_marketplace_orders
    SET
        payment_status = 'paid',
        order_status = 'confirmed',
        payment_method = p_payment_method,
        payment_provider = TRIM(p_provider),
        payment_reference = TRIM(p_provider_reference),
        updated_at = NOW()
    WHERE id = p_order_id;


    INSERT INTO public.fw_payment_transactions (
        order_id,
        provider,
        provider_reference,
        payment_method,
        amount,
        currency,
        transaction_status
    )
    VALUES (
        p_order_id,
        TRIM(p_provider),
        TRIM(p_provider_reference),
        p_payment_method,
        p_amount,
        UPPER(TRIM(p_currency)),
        'succeeded'
    )
    RETURNING id INTO v_transaction_id;


    -- Commission posting occurs in the same database
    -- transaction. Failure rolls back payment confirmation.
    PERFORM public.fw_post_order_commissions(p_order_id);


    UPDATE public.fw_payment_webhook_events
    SET
        processing_status = 'processed',
        processing_message = 'Verified payment processed.',
        processed_at = NOW()
    WHERE id = v_event_id;


    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'order_id', p_order_id,
        'transaction_id', v_transaction_id,
        'payment_status', 'paid',
        'order_status', 'confirmed',
        'commission_posted', TRUE
    );


-- -----------------------------------------------------
-- F. HANDLE FAILED PAYMENT
-- -----------------------------------------------------

ELSIF v_normalized_event IN (
    'payment.failed',
    'payment_failure',
    'charge.failed'
) THEN

    IF v_order.payment_status = 'pending' THEN

        UPDATE public.fw_marketplace_orders
        SET
            payment_status = 'failed',
            updated_at = NOW()
        WHERE id = p_order_id;

    END IF;

    INSERT INTO public.fw_payment_transactions (
        order_id,
        provider,
        provider_reference,
        payment_method,
        amount,
        currency,
        transaction_status
    )
    VALUES (
        p_order_id,
        TRIM(p_provider),
        TRIM(p_provider_reference),
        p_payment_method,
        p_amount,
        UPPER(TRIM(p_currency)),
        'failed'
    );

    UPDATE public.fw_payment_webhook_events
    SET
        processing_status = 'processed',
        processing_message = 'Payment failure recorded.',
        processed_at = NOW()
    WHERE id = v_event_id;

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'order_id', p_order_id,
        'payment_status', 'failed'
    );


-- -----------------------------------------------------
-- G. UNKNOWN EVENT
-- -----------------------------------------------------

ELSE

    UPDATE public.fw_payment_webhook_events
    SET
        processing_status = 'ignored',
        processing_message = 'Unsupported event type.',
        processed_at = NOW()
    WHERE id = v_event_id;

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'ignored', TRUE,
        'message', 'Unsupported payment event.'
    );

END IF;

END;
$$;

-- =========================================================
-- 6. FUNCTION ACCESS
-- =========================================================

REVOKE ALL ON FUNCTION
public.fw_process_verified_payment(
TEXT, TEXT, TEXT, UUID, TEXT, NUMERIC, TEXT, TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_process_verified_payment(
TEXT, TEXT, TEXT, UUID, TEXT, NUMERIC, TEXT, TEXT
)
TO service_role;

-- =========================================================
-- 7. INSTALLATION CHECK
-- =========================================================

SELECT
'Farwa World Payment Webhook Foundation' AS system_name,
'Installed' AS setup_status,
NOW() AS installed_at;
