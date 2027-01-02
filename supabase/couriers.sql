/* =========================================================
   FARWA WORLD — COURIER REGISTRATION & VERIFICATION
   File: supabase/couriers.sql

   Requires:
   - supabase/order-payment-integrity.sql

   Security:
   - Private courier records
   - Verified couriers only
   - Backend-only sensitive operations
========================================================= */

-- =========================================================
-- 1. COURIER PROFILES
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_couriers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL UNIQUE
        REFERENCES auth.users(id) ON DELETE RESTRICT,

    courier_number TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,

    country TEXT,
    city TEXT,

    verification_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN (
            'pending',
            'under_review',
            'verified',
            'rejected',
            'suspended'
        )),

    is_available BOOLEAN NOT NULL DEFAULT FALSE,

    verified_at TIMESTAMPTZ,
    verified_by UUID,
    rejection_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fw_couriers_status
ON public.fw_couriers(verification_status);

CREATE INDEX IF NOT EXISTS idx_fw_couriers_city
ON public.fw_couriers(country, city);


-- =========================================================
-- 2. COURIER DOCUMENTS
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_courier_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    courier_id UUID NOT NULL
        REFERENCES public.fw_couriers(id) ON DELETE RESTRICT,

    document_type TEXT NOT NULL
        CHECK (document_type IN (
            'identity_document',
            'profile_photo',
            'vehicle_document',
            'driving_license',
            'other'
        )),

    storage_path TEXT NOT NULL,

    verification_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN (
            'pending',
            'approved',
            'rejected'
        )),

    reviewer_note TEXT,
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fw_courier_documents
ON public.fw_courier_documents(courier_id);


-- =========================================================
-- 3. PRIVATE DOCUMENT STORAGE
-- =========================================================

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'farwa-courier-documents',
    'farwa-courier-documents',
    FALSE,
    10485760,
    ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf'
    ]
)
ON CONFLICT (id)
DO UPDATE SET
    public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = EXCLUDED.allowed_mime_types;


-- =========================================================
-- 4. COURIER ASSIGNMENT HISTORY
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_courier_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    delivery_id UUID NOT NULL
        REFERENCES public.fw_order_deliveries(id)
        ON DELETE RESTRICT,

    courier_id UUID NOT NULL
        REFERENCES public.fw_couriers(id)
        ON DELETE RESTRICT,

    assignment_status TEXT NOT NULL DEFAULT 'assigned'
        CHECK (assignment_status IN (
            'assigned',
            'accepted',
            'rejected',
            'completed',
            'cancelled',
            'reassigned'
        )),

    assigned_by UUID,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fw_courier_assignments_courier
ON public.fw_courier_assignments(courier_id, assigned_at DESC);

CREATE INDEX IF NOT EXISTS idx_fw_courier_assignments_delivery
ON public.fw_courier_assignments(delivery_id);


-- =========================================================
-- 5. COURIER AUDIT LOGS
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_courier_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    courier_id UUID
        REFERENCES public.fw_couriers(id)
        ON DELETE RESTRICT,

    action TEXT NOT NULL,
    description TEXT,
    performed_by UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =========================================================
-- 6. REGISTER COURIER
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_register_courier(
    p_user_id UUID,
    p_courier_number TEXT,
    p_full_name TEXT,
    p_phone TEXT,
    p_country TEXT DEFAULT NULL,
    p_city TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_courier_id UUID;
BEGIN
    IF p_user_id IS NULL
       OR NULLIF(TRIM(p_courier_number), '') IS NULL
       OR NULLIF(TRIM(p_full_name), '') IS NULL
       OR NULLIF(TRIM(p_phone), '') IS NULL THEN
        RAISE EXCEPTION 'Required courier information is missing.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM auth.users WHERE id = p_user_id
    ) THEN
        RAISE EXCEPTION 'User account does not exist.';
    END IF;

    INSERT INTO public.fw_couriers (
        user_id,
        courier_number,
        full_name,
        phone,
        country,
        city
    )
    VALUES (
        p_user_id,
        TRIM(p_courier_number),
        TRIM(p_full_name),
        TRIM(p_phone),
        p_country,
        p_city
    )
    RETURNING id INTO v_courier_id;

    INSERT INTO public.fw_courier_audit_logs (
        courier_id,
        action,
        description,
        performed_by
    )
    VALUES (
        v_courier_id,
        'registered',
        'Courier registration submitted.',
        p_user_id
    );

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'courier_id', v_courier_id,
        'courier_number', p_courier_number,
        'verification_status', 'pending'
    );
END;
$$;


-- =========================================================
-- 7. REVIEW COURIER
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_review_courier(
    p_courier_id UUID,
    p_status TEXT,
    p_review_note TEXT DEFAULT NULL,
    p_reviewer_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    IF p_status NOT IN ('verified', 'rejected', 'suspended') THEN
        RAISE EXCEPTION 'Invalid verification status.';
    END IF;

    IF p_status = 'verified' THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.fw_courier_documents
            WHERE courier_id = p_courier_id
              AND document_type = 'identity_document'
              AND verification_status = 'approved'
        ) THEN
            RAISE EXCEPTION 'An approved identity document is required.';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.fw_courier_documents
            WHERE courier_id = p_courier_id
              AND verification_status = 'pending'
        ) THEN
            RAISE EXCEPTION 'Pending documents must be reviewed first.';
        END IF;
    END IF;

    UPDATE public.fw_couriers
    SET
        verification_status = p_status,
        is_available = CASE
            WHEN p_status = 'verified' THEN is_available
            ELSE FALSE
        END,
        verified_at = CASE
            WHEN p_status = 'verified' THEN NOW()
            ELSE verified_at
        END,
        verified_by = p_reviewer_id,
        rejection_reason = CASE
            WHEN p_status = 'rejected' THEN p_review_note
            ELSE NULL
        END,
        updated_at = NOW()
    WHERE id = p_courier_id
    RETURNING user_id INTO v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Courier not found.';
    END IF;

    INSERT INTO public.fw_courier_audit_logs (
        courier_id,
        action,
        description,
        performed_by
    )
    VALUES (
        p_courier_id,
        'verification_' || p_status,
        p_review_note,
        p_reviewer_id
    );

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'courier_id', p_courier_id,
        'verification_status', p_status
    );
END;
$$;


-- =========================================================
-- 8. COURIER AVAILABILITY
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_set_courier_availability(
    p_courier_id UUID,
    p_available BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE public.fw_couriers
    SET
        is_available = p_available,
        updated_at = NOW()
    WHERE id = p_courier_id
      AND verification_status = 'verified';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Courier is not verified or does not exist.';
    END IF;

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'courier_id', p_courier_id,
        'is_available', p_available
    );
END;
$$;


-- =========================================================
-- 9. ASSIGN VERIFIED COURIER
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_assign_verified_courier(
    p_delivery_id UUID,
    p_courier_id UUID,
    p_assigned_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_delivery RECORD;
    v_courier RECORD;
    v_assignment_id UUID;
BEGIN
    SELECT *
    INTO v_delivery
    FROM public.fw_order_deliveries
    WHERE id = p_delivery_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery not found.';
    END IF;

    IF v_delivery.delivery_status NOT IN (
        'waiting_assignment',
        'assigned'
    ) THEN
        RAISE EXCEPTION 'Delivery cannot be assigned in its current status.';
    END IF;

    SELECT *
    INTO v_courier
    FROM public.fw_couriers
    WHERE id = p_courier_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Courier not found.';
    END IF;

    IF v_courier.verification_status <> 'verified'
       OR v_courier.is_available = FALSE THEN
        RAISE EXCEPTION 'Courier must be verified and available.';
    END IF;

    -- Do not allow another active assignment for this delivery.
    IF EXISTS (
        SELECT 1
        FROM public.fw_courier_assignments
        WHERE delivery_id = p_delivery_id
          AND assignment_status IN ('assigned', 'accepted')
    ) THEN
        RAISE EXCEPTION 'Delivery already has an active courier assignment.';
    END IF;

    INSERT INTO public.fw_courier_assignments (
        delivery_id,
        courier_id,
        assignment_status,
        assigned_by
    )
    VALUES (
        p_delivery_id,
        p_courier_id,
        'assigned',
        p_assigned_by
    )
    RETURNING id INTO v_assignment_id;

    UPDATE public.fw_order_deliveries
    SET
        courier_id = v_courier.user_id,
        courier_name = v_courier.full_name,
        courier_phone = v_courier.phone,
        delivery_status = 'assigned',
        assigned_at = NOW(),
        updated_at = NOW()
    WHERE id = p_delivery_id;

    UPDATE public.fw_couriers
    SET
        is_available = FALSE,
        updated_at = NOW()
    WHERE id = p_courier_id;

    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'assignment_id', v_assignment_id,
        'delivery_id', p_delivery_id,
        'courier_id', p_courier_id,
        'courier_number', v_courier.courier_number,
        'delivery_status', 'assigned'
    );
END;
$$;


-- =========================================================
-- 10. ROW LEVEL SECURITY
-- =========================================================

ALTER TABLE public.fw_couriers
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_courier_documents
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_courier_assignments
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_courier_audit_logs
ENABLE ROW LEVEL SECURITY;


REVOKE ALL ON public.fw_couriers
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_courier_documents
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_courier_assignments
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_courier_audit_logs
FROM PUBLIC, anon, authenticated;


GRANT SELECT, INSERT, UPDATE
ON public.fw_couriers
TO service_role;

GRANT SELECT, INSERT, UPDATE
ON public.fw_courier_documents
TO service_role;

GRANT SELECT, INSERT, UPDATE
ON public.fw_courier_assignments
TO service_role;

GRANT SELECT, INSERT
ON public.fw_courier_audit_logs
TO service_role;


-- =========================================================
-- 11. FUNCTION PERMISSIONS
-- =========================================================

REVOKE ALL ON FUNCTION
public.fw_register_courier(UUID, TEXT, TEXT, TEXT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_review_courier(UUID, TEXT, TEXT, UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_set_courier_availability(UUID, BOOLEAN)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_assign_verified_courier(UUID, UUID, UUID)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION
public.fw_register_courier(UUID, TEXT, TEXT, TEXT, TEXT, TEXT)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_review_courier(UUID, TEXT, TEXT, UUID)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_set_courier_availability(UUID, BOOLEAN)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_assign_verified_courier(UUID, UUID, UUID)
TO service_role;


-- =========================================================
-- 12. INSTALLATION CHECK
-- =========================================================

SELECT
    'Farwa World Courier Management' AS system_name,
    'SQL migration completed' AS setup_status,
    NOW() AS installed_at;
