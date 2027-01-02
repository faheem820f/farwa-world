/* =========================================================
FARWA WORLD — SINGLE FOUNDER ACCESS CONTROL
File: supabase/founder-access.sql

One founder account only.
Founder registration is service-role only.
========================================================= */

-- 1. SINGLE FOUNDER ACCOUNT

CREATE TABLE IF NOT EXISTS public.fw_platform_founder (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

user_id UUID NOT NULL UNIQUE
    REFERENCES auth.users(id)
    ON DELETE RESTRICT,

founder_status TEXT NOT NULL DEFAULT 'active'
    CHECK (founder_status IN ('active', 'suspended')),

registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_single_founder_only
    CHECK (id IS NOT NULL)

);

-- Enforce exactly one founder record.

CREATE UNIQUE INDEX IF NOT EXISTS
fw_platform_single_founder_unique
ON public.fw_platform_founder ((TRUE));

-- 2. FOUNDER ACCESS AUDIT LOG

CREATE TABLE IF NOT EXISTS public.fw_founder_access_logs (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

founder_user_id UUID,

action TEXT NOT NULL,

description TEXT,

performed_by UUID,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS
idx_fw_founder_access_logs_created
ON public.fw_founder_access_logs(created_at DESC);

-- 3. REGISTER THE EXISTING FOUNDER ACCOUNT
-- Only trusted backend/service_role can call this function.
-- It cannot create a second founder.

CREATE OR REPLACE FUNCTION public.fw_register_platform_founder(
p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
v_founder_id UUID;
BEGIN

IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Founder user ID is required.';
END IF;

IF NOT EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = p_user_id
) THEN
    RAISE EXCEPTION 'User account does not exist.';
END IF;

IF EXISTS (
    SELECT 1
    FROM public.fw_platform_founder
) THEN
    RAISE EXCEPTION 'A founder account is already registered.';
END IF;

INSERT INTO public.fw_platform_founder (
    user_id,
    founder_status
)
VALUES (
    p_user_id,
    'active'
)
RETURNING id INTO v_founder_id;

INSERT INTO public.fw_founder_access_logs (
    founder_user_id,
    action,
    description,
    performed_by
)
VALUES (
    p_user_id,
    'founder_registered',
    'Initial platform founder registered through trusted backend.',
    NULL
);

RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'founder_record_id', v_founder_id,
    'founder_user_id', p_user_id,
    'status', 'active'
);

END;
$$;

-- 4. CHECK FOUNDER STATUS
-- Server-side only.

CREATE OR REPLACE FUNCTION public.fw_is_platform_founder(
p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$

SELECT EXISTS (
SELECT 1
FROM public.fw_platform_founder
WHERE user_id = p_user_id
AND founder_status = 'active'
);

$$;

-- 5. UPDATE FOUNDER STATUS
-- Only trusted backend can suspend/reactivate founder.

CREATE OR REPLACE FUNCTION public.fw_update_founder_status(
p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_user_id UUID;
BEGIN

IF p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'Invalid founder status.';
END IF;

UPDATE public.fw_platform_founder
SET
    founder_status = p_status,
    updated_at = NOW()
RETURNING user_id INTO v_user_id;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Founder account is not registered.';
END IF;

INSERT INTO public.fw_founder_access_logs (
    founder_user_id,
    action,
    description
)
VALUES (
    v_user_id,
    'founder_status_changed',
    'Founder status changed to ' || p_status
);

RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'founder_user_id', v_user_id,
    'status', p_status
);

END;
$$;

-- 6. SECURITY

ALTER TABLE public.fw_platform_founder
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_founder_access_logs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fw_platform_founder
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_founder_access_logs
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE
ON public.fw_platform_founder
TO service_role;

GRANT SELECT, INSERT
ON public.fw_founder_access_logs
TO service_role;

REVOKE ALL ON FUNCTION
public.fw_register_platform_founder(UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_is_platform_founder(UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
public.fw_update_founder_status(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_register_platform_founder(UUID)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_is_platform_founder(UUID)
TO service_role;

GRANT EXECUTE ON FUNCTION
public.fw_update_founder_status(TEXT)
TO service_role;

-- 7. INSTALLATION CHECK

SELECT
'Farwa World Single Founder Access' AS system_name,
'Database security installed' AS setup_status,
(
SELECT COUNT(*)
FROM public.fw_platform_founder
) AS registered_founder_count,
NOW() AS installed_at;
