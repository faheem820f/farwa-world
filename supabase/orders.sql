-- ============================================================
-- FARWA WORLD
-- SECURE MARKETPLACE ORDER SYSTEM
-- File: supabase/orders.sql
-- ============================================================
-- Requirements:
--   fw_marketplace_products
--   fw_marketplace_cart

-- Product columns used:
--   id, name, price, currency, stock, status, delivery_fee

-- Cart columns used:
--   id, user_id, product_id, quantity

-- IMPORTANT:
-- Run this script in Supabase SQL Editor.
-- Do not expose service_role keys in frontend code.
-- ============================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.fw_marketplace_orders (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

order_number TEXT NOT NULL UNIQUE,

user_id UUID NOT NULL
    REFERENCES auth.users(id)
    ON DELETE RESTRICT,

customer_name TEXT NOT NULL,
customer_phone TEXT NOT NULL,
customer_email TEXT,

country TEXT NOT NULL,
city TEXT NOT NULL,
postal_code TEXT,
delivery_address TEXT NOT NULL,
delivery_notes TEXT,

currency TEXT NOT NULL,

subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
delivery_total NUMERIC(14,2) NOT NULL DEFAULT 0,
grand_total NUMERIC(14,2) NOT NULL DEFAULT 0,

order_status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (
        order_status IN (
            'pending_payment',
            'confirmed',
            'processing',
            'shipped',
            'delivered',
            'cancelled',
            'expired'
        )
    ),

payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (
        payment_status IN (
            'pending',
            'processing',
            'paid',
            'failed',
            'refunded',
            'partially_refunded'
        )
    ),

payment_method TEXT,
payment_provider TEXT,
payment_reference TEXT,

inventory_reserved BOOLEAN NOT NULL DEFAULT TRUE,
reservation_expires_at TIMESTAMPTZ NOT NULL,

customer_notes TEXT,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_order_positive_subtotal
    CHECK (subtotal >= 0),

CONSTRAINT fw_order_positive_delivery
    CHECK (delivery_total >= 0),

CONSTRAINT fw_order_positive_total
    CHECK (grand_total >= 0)

);

-- 3. ORDER ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.fw_marketplace_order_items (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

order_id UUID NOT NULL
    REFERENCES public.fw_marketplace_orders(id)
    ON DELETE CASCADE,

product_id UUID,

product_name TEXT NOT NULL,

quantity INTEGER NOT NULL
    CHECK (quantity > 0),

unit_price NUMERIC(14,2) NOT NULL
    CHECK (unit_price >= 0),

delivery_fee NUMERIC(14,2) NOT NULL DEFAULT 0
    CHECK (delivery_fee >= 0),

currency TEXT NOT NULL,

line_total NUMERIC(14,2) NOT NULL
    CHECK (line_total >= 0),

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);

-- 4. INDEXES
CREATE INDEX IF NOT EXISTS idx_fw_orders_user
ON public.fw_marketplace_orders(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fw_orders_status
ON public.fw_marketplace_orders(order_status, payment_status);

CREATE INDEX IF NOT EXISTS idx_fw_orders_expiry
ON public.fw_marketplace_orders(reservation_expires_at)
WHERE inventory_reserved = TRUE;

CREATE INDEX IF NOT EXISTS idx_fw_order_items_order
ON public.fw_marketplace_order_items(order_id);

CREATE INDEX IF NOT EXISTS idx_fw_order_items_product
ON public.fw_marketplace_order_items(product_id);

-- 5. ROW LEVEL SECURITY
ALTER TABLE public.fw_marketplace_orders
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_marketplace_order_items
ENABLE ROW LEVEL SECURITY;

-- Users can read only their own orders.
DROP POLICY IF EXISTS "fw_orders_read_own"
ON public.fw_marketplace_orders;

CREATE POLICY "fw_orders_read_own"
ON public.fw_marketplace_orders
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- Users can read items belonging to their own orders.
DROP POLICY IF EXISTS "fw_order_items_read_own"
ON public.fw_marketplace_order_items;

CREATE POLICY "fw_order_items_read_own"
ON public.fw_marketplace_order_items
FOR SELECT
TO authenticated
USING (
EXISTS (
SELECT 1
FROM public.fw_marketplace_orders o
WHERE o.id = order_id
AND o.user_id = (SELECT auth.uid())
)
);

-- No direct client INSERT, UPDATE or DELETE policies
-- are created for either table.
-- Order creation must use the secure database function.

-- 6. PRIVILEGES
REVOKE ALL ON public.fw_marketplace_orders
FROM anon, authenticated;

REVOKE ALL ON public.fw_marketplace_order_items
FROM anon, authenticated;

GRANT SELECT ON public.fw_marketplace_orders
TO authenticated;

GRANT SELECT ON public.fw_marketplace_order_items
TO authenticated;

-- 7. EXPIRE UNPAID ORDERS AND RELEASE RESERVED STOCK
CREATE OR REPLACE FUNCTION public.fw_expire_marketplace_orders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
expired_order RECORD;
expired_count INTEGER := 0;
BEGIN

FOR expired_order IN
    SELECT o.id
    FROM public.fw_marketplace_orders o
    WHERE o.order_status = 'pending_payment'
      AND o.payment_status = 'pending'
      AND o.inventory_reserved = TRUE
      AND o.reservation_expires_at <= NOW()
    FOR UPDATE SKIP LOCKED
LOOP

    -- Restore stock from the original order items.
    UPDATE public.fw_marketplace_products p
    SET
        stock = p.stock + item_totals.reserved_quantity,
        updated_at = NOW()
    FROM (
        SELECT
            product_id,
            SUM(quantity)::INTEGER AS reserved_quantity
        FROM public.fw_marketplace_order_items
        WHERE order_id = expired_order.id
          AND product_id IS NOT NULL
        GROUP BY product_id
    ) AS item_totals
    WHERE p.id = item_totals.product_id;

    UPDATE public.fw_marketplace_orders
    SET
        order_status = 'expired',
        inventory_reserved = FALSE,
        updated_at = NOW()
    WHERE id = expired_order.id
      AND order_status = 'pending_payment'
      AND payment_status = 'pending'
      AND inventory_reserved = TRUE;

    expired_count := expired_count + 1;

END LOOP;

RETURN expired_count;

END;
$$;

-- 8. CREATE SECURE MARKETPLACE ORDER
CREATE OR REPLACE FUNCTION public.fw_create_marketplace_order(

p_customer_name TEXT,
p_customer_phone TEXT,
p_customer_email TEXT,

p_country TEXT,
p_city TEXT,
p_postal_code TEXT,
p_delivery_address TEXT,
p_delivery_notes TEXT

)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE

v_user_id UUID;

v_cart RECORD;
v_product RECORD;

v_order_id UUID;
v_order_number TEXT;

v_currency TEXT;

v_subtotal NUMERIC(14,2) := 0;
v_delivery NUMERIC(14,2) := 0;
v_total NUMERIC(14,2) := 0;

v_item_count INTEGER := 0;

v_updated_stock INTEGER;

BEGIN

-- Authentication is mandatory.
v_user_id := auth.uid();

IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
END IF;


-- Validate customer information.
IF p_customer_name IS NULL
   OR LENGTH(TRIM(p_customer_name)) < 2
   OR LENGTH(TRIM(p_customer_name)) > 100 THEN
    RAISE EXCEPTION 'Please provide a valid customer name.';
END IF;

IF p_customer_phone IS NULL
   OR LENGTH(TRIM(p_customer_phone)) < 5
   OR LENGTH(TRIM(p_customer_phone)) > 25 THEN
    RAISE EXCEPTION 'Please provide a valid phone number.';
END IF;

IF p_customer_email IS NOT NULL
   AND LENGTH(TRIM(p_customer_email)) > 150 THEN
    RAISE EXCEPTION 'Email address is too long.';
END IF;

IF p_country IS NULL
   OR LENGTH(TRIM(p_country)) < 2
   OR LENGTH(TRIM(p_country)) > 100 THEN
    RAISE EXCEPTION 'Please provide a valid country.';
END IF;

IF p_city IS NULL
   OR LENGTH(TRIM(p_city)) < 2
   OR LENGTH(TRIM(p_city)) > 100 THEN
    RAISE EXCEPTION 'Please provide a valid city.';
END IF;

IF p_postal_code IS NOT NULL
   AND LENGTH(TRIM(p_postal_code)) > 20 THEN
    RAISE EXCEPTION 'Postal code is too long.';
END IF;

IF p_delivery_address IS NULL
   OR LENGTH(TRIM(p_delivery_address)) < 5
   OR LENGTH(TRIM(p_delivery_address)) > 500 THEN
    RAISE EXCEPTION 'Please provide a valid delivery address.';
END IF;

IF p_delivery_notes IS NOT NULL
   AND LENGTH(TRIM(p_delivery_notes)) > 500 THEN
    RAISE EXCEPTION 'Delivery instructions are too long.';
END IF;


-- Release stock held by expired unpaid orders.
PERFORM public.fw_expire_marketplace_orders();


-- Lock the customer's cart rows.
PERFORM c.id
FROM public.fw_marketplace_cart c
WHERE c.user_id = v_user_id
FOR UPDATE;


-- The cart must contain products.
IF NOT EXISTS (
    SELECT 1
    FROM public.fw_marketplace_cart c
    WHERE c.user_id = v_user_id
) THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
END IF;


-- Verify every cart row has an existing product.
IF EXISTS (
    SELECT 1
    FROM public.fw_marketplace_cart c
    LEFT JOIN public.fw_marketplace_products p
        ON p.id = c.product_id
    WHERE c.user_id = v_user_id
      AND p.id IS NULL
) THEN
    RAISE EXCEPTION 'Your cart contains a product that no longer exists.';
END IF;


-- Check quantities before creating the order.
IF EXISTS (
    SELECT 1
    FROM public.fw_marketplace_cart c
    WHERE c.user_id = v_user_id
      AND (
          c.quantity IS NULL
          OR c.quantity < 1
          OR c.quantity > 100
      )
) THEN
    RAISE EXCEPTION 'One or more product quantities are invalid.';
END IF;


-- Lock product rows in a stable order.
-- This prevents concurrent orders from reserving the same stock.
FOR v_cart IN
    SELECT
        c.id AS cart_id,
        c.product_id,
        c.quantity
    FROM public.fw_marketplace_cart c
    WHERE c.user_id = v_user_id
    ORDER BY c.product_id
LOOP

    SELECT
        p.id,
        p.name,
        p.price,
        p.currency,
        p.stock,
        p.status,
        p.delivery_fee
    INTO v_product
    FROM public.fw_marketplace_products p
    WHERE p.id = v_cart.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'A product in your cart is unavailable.';
    END IF;

    IF v_product.status <> 'active' THEN
        RAISE EXCEPTION 'A product is not currently available.';
    END IF;

    IF v_product.price IS NULL
       OR v_product.price <= 0 THEN
        RAISE EXCEPTION 'A product has an invalid price.';
    END IF;

    IF v_product.stock IS NULL
       OR v_product.stock < v_cart.quantity THEN
        RAISE EXCEPTION 'Insufficient stock for product: %', v_product.name;
    END IF;

    IF v_product.currency IS NULL
       OR LENGTH(TRIM(v_product.currency)) <> 3 THEN
        RAISE EXCEPTION 'A product has an invalid currency.';
    END IF;

    IF v_product.delivery_fee IS NULL
       OR v_product.delivery_fee < 0 THEN
        RAISE EXCEPTION 'A product has an invalid delivery fee.';
    END IF;

    IF v_currency IS NULL THEN
        v_currency := UPPER(v_product.currency);
    ELSIF v_currency <> UPPER(v_product.currency) THEN
        RAISE EXCEPTION 'Products with different currencies must be checked out separately.';
    END IF;

    v_subtotal := v_subtotal
        + (v_product.price * v_cart.quantity);

    v_delivery := v_delivery
        + v_product.delivery_fee;

    v_item_count := v_item_count + 1;

END LOOP;


-- Calculate totals using database product prices.
v_total := v_subtotal + v_delivery;


-- Create a unique order reference.
v_order_id := gen_random_uuid();

v_order_number :=
    'FW-' ||
    TO_CHAR(NOW() AT TIME ZONE 'UTC','YYYYMMDD') ||
    '-' ||
    UPPER(SUBSTRING(REPLACE(v_order_id::TEXT,'-',''),1,10));


-- Create an unpaid order.
INSERT INTO public.fw_marketplace_orders (

    id,
    order_number,
    user_id,

    customer_name,
    customer_phone,
    customer_email,

    country,
    city,
    postal_code,
    delivery_address,
    delivery_notes,

    currency,
    subtotal,
    delivery_total,
    grand_total,

    order_status,
    payment_status,

    inventory_reserved,
    reservation_expires_at

)
VALUES (

    v_order_id,
    v_order_number,
    v_user_id,

    TRIM(p_customer_name),
    TRIM(p_customer_phone),
    NULLIF(TRIM(COALESCE(p_customer_email,'')),''),

    TRIM(p_country),
    TRIM(p_city),
    NULLIF(TRIM(COALESCE(p_postal_code,'')),''),
    TRIM(p_delivery_address),
    NULLIF(TRIM(COALESCE(p_delivery_notes,'')),''),

    v_currency,
    v_subtotal,
    v_delivery,
    v_total,

    'pending_payment',
    'pending',

    TRUE,
    NOW() + INTERVAL '30 minutes'

);


-- Create order-item snapshots and reserve inventory.
FOR v_cart IN
    SELECT
        c.id AS cart_id,
        c.product_id,
        c.quantity
    FROM public.fw_marketplace_cart c
    WHERE c.user_id = v_user_id
    ORDER BY c.product_id
LOOP

    SELECT
        p.id,
        p.name,
        p.price,
        p.currency,
        p.stock,
        p.status,
        p.delivery_fee
    INTO v_product
    FROM public.fw_marketplace_products p
    WHERE p.id = v_cart.product_id
    FOR UPDATE;

    -- Conditional stock deduction.
    UPDATE public.fw_marketplace_products
    SET
        stock = stock - v_cart.quantity,
        updated_at = NOW()
    WHERE id = v_cart.product_id
      AND status = 'active'
      AND stock >= v_cart.quantity;

    GET DIAGNOSTICS v_updated_stock = ROW_COUNT;

    IF v_updated_stock <> 1 THEN
        RAISE EXCEPTION 'Stock changed while processing your order. Please try again.';
    END IF;


    INSERT INTO public.fw_marketplace_order_items (

        order_id,
        product_id,
        product_name,
        quantity,
        unit_price,
        delivery_fee,
        currency,
        line_total

    )
    VALUES (

        v_order_id,
        v_product.id,
        v_product.name,
        v_cart.quantity,
        v_product.price,
        v_product.delivery_fee,
        UPPER(v_product.currency),
        v_product.price * v_cart.quantity

    );

END LOOP;


-- Clear only this customer's cart.
DELETE FROM public.fw_marketplace_cart
WHERE user_id = v_user_id;


-- Return a safe order summary.
RETURN JSONB_BUILD_OBJECT(

    'success', TRUE,
    'order_id', v_order_id,
    'order_number', v_order_number,

    'order_status', 'pending_payment',
    'payment_status', 'pending',

    'currency', v_currency,
    'subtotal', v_subtotal,
    'delivery_total', v_delivery,
    'grand_total', v_total,

    'items', v_item_count,

    'reservation_expires_at',
    NOW() + INTERVAL '30 minutes',

    'message',
    'Order created. Payment has not been received or confirmed.'

);

END;
$$;

-- 9. FUNCTION ACCESS CONTROL

REVOKE ALL ON FUNCTION
public.fw_create_marketplace_order(
TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT
)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.fw_create_marketplace_order(
TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT
)
TO authenticated;

REVOKE ALL ON FUNCTION
public.fw_expire_marketplace_orders()
FROM PUBLIC, anon, authenticated;

-- 10. UPDATED_AT TRIGGER
CREATE OR REPLACE FUNCTION public.fw_set_order_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
NEW.updated_at = NOW();
RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS fw_orders_updated_at
ON public.fw_marketplace_orders;

CREATE TRIGGER fw_orders_updated_at
BEFORE UPDATE ON public.fw_marketplace_orders
FOR EACH ROW
EXECUTE FUNCTION public.fw_set_order_updated_at();

-- ============================================================
-- SETUP COMPLETE

-- Orders are created as:
--   order_status  = pending_payment
--   payment_status = pending

-- Stock is reserved for 30 minutes.

-- Expired reservations can be released by running:

-- SELECT public.fw_expire_marketplace_orders();

-- A scheduled server-side job should call this function
-- periodically after pg_cron or another trusted scheduler
-- has been configured.

-- NEVER mark an order as paid from frontend JavaScript.
-- Payment confirmation must come from a verified provider
-- webhook handled by a trusted backend.
-- ============================================================
