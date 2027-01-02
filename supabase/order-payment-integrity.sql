/* =========================================================
FARWA WORLD — ORDER & DELIVERY INTEGRITY
File: supabase/order-payment-integrity.sql

Includes:

1. Seller/category snapshots for commission calculation
2. Safe expiry of pending and failed payment reservations
3. Private customer delivery addresses
4. Courier assignment records
5. Private courier location history
6. Delivery photo proof records
7. OTP-based delivery confirmation

Run after:
orders.sql
commissions.sql
========================================================= */

-- =========================================================
-- 1. ORDER ITEM SELLER AND CATEGORY SNAPSHOTS
-- =========================================================

ALTER TABLE public.fw_marketplace_order_items
ADD COLUMN IF NOT EXISTS seller_id UUID,
ADD COLUMN IF NOT EXISTS category TEXT;

UPDATE public.fw_marketplace_order_items oi
SET
seller_id = p.seller_id,
category = p.category
FROM public.fw_marketplace_products p
WHERE oi.product_id = p.id
AND (
oi.seller_id IS NULL
OR oi.category IS NULL
);

CREATE OR REPLACE FUNCTION public.fw_snapshot_order_item_seller()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
SELECT p.seller_id, p.category
INTO NEW.seller_id, NEW.category
FROM public.fw_marketplace_products p
WHERE p.id = NEW.product_id;

IF NEW.seller_id IS NULL THEN
    RAISE EXCEPTION 'Product seller information is missing.';
END IF;

RETURN NEW;

END;
$$;

DROP TRIGGER IF EXISTS trg_fw_snapshot_order_item_seller
ON public.fw_marketplace_order_items;

CREATE TRIGGER trg_fw_snapshot_order_item_seller
BEFORE INSERT ON public.fw_marketplace_order_items
FOR EACH ROW
EXECUTE FUNCTION public.fw_snapshot_order_item_seller();

CREATE INDEX IF NOT EXISTS idx_fw_order_items_seller
ON public.fw_marketplace_order_items(seller_id);

-- =========================================================
-- 2. EXPIRE PENDING OR FAILED ORDERS AND RESTORE STOCK
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_expire_marketplace_orders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_order RECORD;
v_item RECORD;
v_expired_count INTEGER := 0;
BEGIN

FOR v_order IN
    SELECT id
    FROM public.fw_marketplace_orders
    WHERE order_status = 'pending_payment'
      AND payment_status IN ('pending', 'failed')
      AND inventory_reserved = TRUE
      AND reservation_expires_at <= NOW()
    FOR UPDATE SKIP LOCKED
LOOP

    FOR v_item IN
        SELECT product_id, quantity
        FROM public.fw_marketplace_order_items
        WHERE order_id = v_order.id
    LOOP

        UPDATE public.fw_marketplace_products
        SET
            stock = stock + v_item.quantity,
            updated_at = NOW()
        WHERE id = v_item.product_id;

    END LOOP;

    UPDATE public.fw_marketplace_orders
    SET
        order_status = 'expired',
        payment_status = 'expired',
        inventory_reserved = FALSE,
        updated_at = NOW()
    WHERE id = v_order.id;

    v_expired_count := v_expired_count + 1;

END LOOP;

RETURN v_expired_count;

END;
$$;

REVOKE ALL ON FUNCTION
public.fw_expire_marketplace_orders()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_expire_marketplace_orders()
TO service_role;

-- =========================================================
-- 3. PRIVATE DELIVERY RECORD
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_order_deliveries (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

order_id UUID NOT NULL UNIQUE
    REFERENCES public.fw_marketplace_orders(id)
    ON DELETE RESTRICT,

courier_id UUID,

courier_name TEXT,
courier_phone TEXT,

recipient_name TEXT NOT NULL,
recipient_phone TEXT NOT NULL,

country TEXT,
city TEXT,
area TEXT,
street_address TEXT NOT NULL,
building_number TEXT,
apartment_number TEXT,
postal_code TEXT,
delivery_instructions TEXT,

delivery_status TEXT NOT NULL DEFAULT 'waiting_assignment'
    CHECK (
        delivery_status IN (
            'waiting_assignment',
            'assigned',
            'picked_up',
            'out_for_delivery',
            'delivered',
            'failed',
            'returned',
            'cancelled'
        )
    ),

delivery_otp_hash TEXT,

otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
otp_verified_at TIMESTAMPTZ,

assigned_at TIMESTAMPTZ,
picked_up_at TIMESTAMPTZ,
out_for_delivery_at TIMESTAMPTZ,
delivered_at TIMESTAMPTZ,

delivery_failure_reason TEXT,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_delivery_courier
ON public.fw_order_deliveries(courier_id);

CREATE INDEX IF NOT EXISTS idx_fw_delivery_status
ON public.fw_order_deliveries(delivery_status);

CREATE INDEX IF NOT EXISTS idx_fw_delivery_order
ON public.fw_order_deliveries(order_id);

-- =========================================================
-- 4. DELIVERY STATUS HISTORY
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_delivery_status_history (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

delivery_id UUID NOT NULL
    REFERENCES public.fw_order_deliveries(id)
    ON DELETE RESTRICT,

old_status TEXT,
new_status TEXT NOT NULL,

changed_by UUID,
change_note TEXT,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_delivery_history
ON public.fw_delivery_status_history(delivery_id, created_at DESC);

-- =========================================================
-- 5. COURIER LOCATION HISTORY
-- Private — never publicly accessible
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_delivery_locations (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

delivery_id UUID NOT NULL
    REFERENCES public.fw_order_deliveries(id)
    ON DELETE RESTRICT,

courier_id UUID NOT NULL,

latitude NUMERIC(10,7) NOT NULL
    CHECK (latitude BETWEEN -90 AND 90),

longitude NUMERIC(10,7) NOT NULL
    CHECK (longitude BETWEEN -180 AND 180),

accuracy_meters NUMERIC(10,2),

recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

CREATE INDEX IF NOT EXISTS idx_fw_delivery_locations
ON public.fw_delivery_locations(delivery_id, recorded_at DESC);

-- =========================================================
-- 6. DELIVERY PHOTO PROOF
-- Store private file paths, not public image URLs
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_delivery_proofs (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

delivery_id UUID NOT NULL
    REFERENCES public.fw_order_deliveries(id)
    ON DELETE RESTRICT,

courier_id UUID NOT NULL,

proof_type TEXT NOT NULL
    CHECK (
        proof_type IN (
            'package_at_door',
            'package_handover',
            'delivery_location',
            'other'
        )
    ),

storage_path TEXT NOT NULL,

original_file_name TEXT,
mime_type TEXT,
file_size_bytes BIGINT,

captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_delivery_proof_file_size_check
    CHECK (
        file_size_bytes IS NULL
        OR file_size_bytes BETWEEN 1 AND 10485760
    )

);

CREATE INDEX IF NOT EXISTS idx_fw_delivery_proofs
ON public.fw_delivery_proofs(delivery_id);

-- =========================================================
-- 7. PRIVATE STORAGE BUCKET FOR DELIVERY PHOTOS
-- =========================================================

INSERT INTO storage.buckets (
id,
name,
public,
file_size_limit,
allowed_mime_types
)
VALUES (
'farwa-delivery-proofs',
'farwa-delivery-proofs',
FALSE,
10485760,
ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id)
DO UPDATE SET
public = FALSE,
file_size_limit = 10485760,
allowed_mime_types =
ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- =========================================================
-- 8. RECORD DELIVERY STATUS CHANGES
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_record_delivery_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN

IF TG_OP = 'INSERT' THEN

    INSERT INTO public.fw_delivery_status_history (
        delivery_id,
        old_status,
        new_status,
        changed_by
    )
    VALUES (
        NEW.id,
        NULL,
        NEW.delivery_status,
        auth.uid()
    );

ELSIF OLD.delivery_status IS DISTINCT FROM NEW.delivery_status THEN

    INSERT INTO public.fw_delivery_status_history (
        delivery_id,
        old_status,
        new_status,
        changed_by
    )
    VALUES (
        NEW.id,
        OLD.delivery_status,
        NEW.delivery_status,
        auth.uid()
    );

END IF;

NEW.updated_at = NOW();

RETURN NEW;

END;
$$;

DROP TRIGGER IF EXISTS trg_fw_delivery_status_history
ON public.fw_order_deliveries;

CREATE TRIGGER trg_fw_delivery_status_history
BEFORE INSERT OR UPDATE OF delivery_status
ON public.fw_order_deliveries
FOR EACH ROW
EXECUTE FUNCTION public.fw_record_delivery_status();

-- =========================================================
-- 9. ACCEPT LOCATION ONLY DURING ACTIVE DELIVERY
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_validate_delivery_location()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_status TEXT;
v_courier UUID;
BEGIN

SELECT delivery_status, courier_id
INTO v_status, v_courier
FROM public.fw_order_deliveries
WHERE id = NEW.delivery_id;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Delivery record not found.';
END IF;

IF v_status NOT IN (
    'assigned',
    'picked_up',
    'out_for_delivery'
) THEN
    RAISE EXCEPTION 'Location tracking is not active.';
END IF;

IF v_courier IS DISTINCT FROM NEW.courier_id THEN
    RAISE EXCEPTION 'Courier is not assigned to this delivery.';
END IF;

RETURN NEW;

END;
$$;

DROP TRIGGER IF EXISTS trg_fw_validate_delivery_location
ON public.fw_delivery_locations;

CREATE TRIGGER trg_fw_validate_delivery_location
BEFORE INSERT ON public.fw_delivery_locations
FOR EACH ROW
EXECUTE FUNCTION public.fw_validate_delivery_location();

-- =========================================================
-- 10. CONFIRM DELIVERY WITH VERIFIED OTP HASH
-- Backend must verify the customer OTP and pass its hash.
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_confirm_delivery(
p_delivery_id UUID,
p_courier_id UUID,
p_verified_otp_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
v_delivery RECORD;
BEGIN

SELECT *
INTO v_delivery
FROM public.fw_order_deliveries
WHERE id = p_delivery_id
FOR UPDATE;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Delivery not found.';
END IF;

IF v_delivery.courier_id IS DISTINCT FROM p_courier_id THEN
    RAISE EXCEPTION 'Courier assignment mismatch.';
END IF;

IF v_delivery.delivery_status <> 'out_for_delivery' THEN
    RAISE EXCEPTION 'Order is not out for delivery.';
END IF;

IF v_delivery.delivery_otp_hash IS NULL
   OR v_delivery.delivery_otp_hash <> p_verified_otp_hash THEN
    RAISE EXCEPTION 'Delivery verification failed.';
END IF;

UPDATE public.fw_order_deliveries
SET
    delivery_status = 'delivered',
    otp_verified = TRUE,
    otp_verified_at = NOW(),
    delivered_at = NOW(),
    delivery_otp_hash = NULL,
    updated_at = NOW()
WHERE id = p_delivery_id;

UPDATE public.fw_marketplace_orders
SET
    order_status = 'delivered',
    updated_at = NOW()
WHERE id = v_delivery.order_id;

RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'delivery_id', p_delivery_id,
    'order_id', v_delivery.order_id,
    'delivery_status', 'delivered',
    'otp_verified', TRUE,
    'delivered_at', NOW()
);

END;
$$;

-- =========================================================
-- 11. SECURITY — SERVER SIDE ONLY
-- =========================================================

ALTER TABLE public.fw_order_deliveries
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_delivery_status_history
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_delivery_locations
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_delivery_proofs
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.fw_order_deliveries
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_delivery_status_history
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_delivery_locations
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.fw_delivery_proofs
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE
ON public.fw_order_deliveries
TO service_role;

GRANT SELECT, INSERT
ON public.fw_delivery_status_history
TO service_role;

GRANT SELECT, INSERT
ON public.fw_delivery_locations
TO service_role;

GRANT SELECT, INSERT
ON public.fw_delivery_proofs
TO service_role;

REVOKE ALL ON FUNCTION
public.fw_confirm_delivery(UUID, UUID, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_confirm_delivery(UUID, UUID, TEXT)
TO service_role;

-- =========================================================
-- 12. INSTALLATION CHECK
-- =========================================================

SELECT
'Farwa World Order & Delivery Integrity' AS system_name,
'SQL migration completed' AS setup_status,
NOW() AS installed_at;
