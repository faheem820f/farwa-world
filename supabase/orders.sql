/* =========================================================
FARWA WORLD — MARKETPLACE ORDERS SYSTEM
File: supabase/orders.sql
Version: 2.0.0

REQUIREMENT:
Run supabase/cart.sql first.

Connected Checkout RPC:
fw_create_marketplace_order(
p_customer_name,
p_customer_phone,
p_customer_email,
p_country,
p_city,
p_postal_code,
p_delivery_address,
p_delivery_notes
)
========================================================= */

-- =========================================================
-- 1. ORDERS TABLE
-- =========================================================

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

currency TEXT NOT NULL DEFAULT 'USD',

subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
delivery_total NUMERIC(14,2) NOT NULL DEFAULT 0,
grand_total NUMERIC(14,2) NOT NULL DEFAULT 0,

order_status TEXT NOT NULL DEFAULT 'pending_payment',

payment_status TEXT NOT NULL DEFAULT 'pending',

payment_method TEXT,
payment_provider TEXT,
payment_reference TEXT,

inventory_reserved BOOLEAN NOT NULL DEFAULT FALSE,
reservation_expires_at TIMESTAMPTZ,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_orders_subtotal_nonnegative
    CHECK (subtotal >= 0),

CONSTRAINT fw_orders_delivery_nonnegative
    CHECK (delivery_total >= 0),

CONSTRAINT fw_orders_total_nonnegative
    CHECK (grand_total >= 0),

CONSTRAINT fw_orders_status_check
    CHECK (
        order_status IN (
            'pending_payment',
            'processing',
            'confirmed',
            'shipped',
            'delivered',
            'cancelled',
            'expired',
            'refunded'
        )
    ),

CONSTRAINT fw_orders_payment_status_check
    CHECK (
        payment_status IN (
            'pending',
            'paid',
            'failed',
            'expired',
            'refunded',
            'partially_refunded',
            'chargeback'
        )
    )

);

CREATE INDEX IF NOT EXISTS idx_fw_orders_user
ON public.fw_marketplace_orders(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fw_orders_status
ON public.fw_marketplace_orders(order_status, payment_status);

CREATE INDEX IF NOT EXISTS idx_fw_orders_reservation
ON public.fw_marketplace_orders(reservation_expires_at)
WHERE inventory_reserved = TRUE;

-- =========================================================
-- 2. ORDER ITEMS TABLE
-- =========================================================

CREATE TABLE IF NOT EXISTS public.fw_marketplace_order_items (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

order_id UUID NOT NULL
    REFERENCES public.fw_marketplace_orders(id)
    ON DELETE CASCADE,

product_id UUID,

product_name TEXT NOT NULL,

quantity INTEGER NOT NULL,

unit_price NUMERIC(14,2) NOT NULL,

delivery_fee NUMERIC(14,2) NOT NULL DEFAULT 0,

currency TEXT NOT NULL,

line_total NUMERIC(14,2) NOT NULL,

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_order_items_quantity_positive
    CHECK (quantity > 0),

CONSTRAINT fw_order_items_price_nonnegative
    CHECK (unit_price >= 0),

CONSTRAINT fw_order_items_delivery_nonnegative
    CHECK (delivery_fee >= 0),

CONSTRAINT fw_order_items_total_nonnegative
    CHECK (line_total >= 0)

);

CREATE INDEX IF NOT EXISTS idx_fw_order_items_order
ON public.fw_marketplace_order_items(order_id);

CREATE INDEX IF NOT EXISTS idx_fw_order_items_product
ON public.fw_marketplace_order_items(product_id);

-- =========================================================
-- 3. UPDATED AT TRIGGER
-- =========================================================

CREATE OR REPLACE FUNCTION public.fw_orders_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
NEW.updated_at = NOW();
RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fw_orders_updated_at
ON public.fw_marketplace_orders;

CREATE TRIGGER trg_fw_orders_updated_at
BEFORE UPDATE ON public.fw_marketplace_orders
FOR EACH ROW
EXECUTE FUNCTION public.fw_orders_set_updated_at();

-- =========================================================
-- 4. ENABLE ROW LEVEL SECURITY
-- =========================================================

ALTER TABLE public.fw_marketplace_orders
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.fw_marketplace_order_items
ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- 5. REMOVE OLD POLICIES
-- =========================================================

DROP POLICY IF EXISTS fw_orders_select_own
ON public.fw_marketplace_orders;

DROP POLICY IF EXISTS fw_order_items_select_own
ON public.fw_marketplace_order_items;

-- =========================================================
-- 6. CUSTOMERS CAN READ THEIR OWN ORDERS
-- =========================================================

CREATE POLICY fw_orders_select_own
ON public.fw_marketplace_orders
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY fw_order_items_select_own
ON public.fw_marketplace_order_items
FOR SELECT
TO authenticated
USING (
EXISTS (
SELECT 1
FROM public.fw_marketplace_orders o
WHERE o.id = fw_marketplace_order_items.order_id
AND o.user_id = (SELECT auth.uid())
)
);

-- =========================================================
-- 7. TABLE PERMISSIONS
-- =========================================================

REVOKE ALL ON public.fw_marketplace_orders
FROM anon, authenticated;

REVOKE ALL ON public.fw_marketplace_order_items
FROM anon, authenticated;

GRANT SELECT ON public.fw_marketplace_orders
TO authenticated;

GRANT SELECT ON public.fw_marketplace_order_items
TO authenticated;

-- =========================================================
-- 8. EXPIRE UNPAID ORDERS AND RESTORE RESERVED STOCK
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
      AND payment_status = 'pending'
      AND inventory_reserved = TRUE
      AND reservation_expires_at <= NOW()
    ORDER BY reservation_expires_at
    FOR UPDATE SKIP LOCKED
LOOP

    FOR v_item IN
        SELECT product_id, quantity
        FROM public.fw_marketplace_order_items
        WHERE order_id = v_order.id
          AND product_id IS NOT NULL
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
    WHERE id = v_order.id
      AND order_status = 'pending_payment'
      AND payment_status = 'pending'
      AND inventory_reserved = TRUE;

    IF FOUND THEN
        v_expired_count := v_expired_count + 1;
    END IF;

END LOOP;

RETURN v_expired_count;

END;
$$;

-- =========================================================
-- 9. CREATE MARKETPLACE ORDER
-- =========================================================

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
SET search_path = public, auth, pg_temp
AS $$
DECLARE
v_user_id UUID;

v_cart RECORD;
v_product RECORD;

v_order_id UUID;
v_order_number TEXT;

v_currency TEXT;
v_current_currency TEXT;

v_subtotal NUMERIC(14,2) := 0;
v_delivery NUMERIC(14,2) := 0;
v_line_total NUMERIC(14,2);

v_item_count INTEGER := 0;
v_reservation_minutes INTEGER := 30;

BEGIN

-- ---------------------------------------------
-- A. AUTHENTICATION
-- ---------------------------------------------

v_user_id := auth.uid();

IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
END IF;


-- ---------------------------------------------
-- B. CUSTOMER INFORMATION VALIDATION
-- ---------------------------------------------

IF NULLIF(TRIM(p_customer_name), '') IS NULL THEN
    RAISE EXCEPTION 'Customer name is required.';
END IF;

IF NULLIF(TRIM(p_customer_phone), '') IS NULL THEN
    RAISE EXCEPTION 'Customer phone is required.';
END IF;

IF NULLIF(TRIM(p_country), '') IS NULL THEN
    RAISE EXCEPTION 'Country is required.';
END IF;

IF NULLIF(TRIM(p_city), '') IS NULL THEN
    RAISE EXCEPTION 'City is required.';
END IF;

IF NULLIF(TRIM(p_delivery_address), '') IS NULL THEN
    RAISE EXCEPTION 'Delivery address is required.';
END IF;


-- ---------------------------------------------
-- C. EXPIRE OLD UNPAID ORDERS
-- ---------------------------------------------

PERFORM public.fw_expire_marketplace_orders();


-- ---------------------------------------------
-- D. LOCK USER CART
-- ---------------------------------------------

PERFORM 1
FROM public.fw_marketplace_cart
WHERE user_id = v_user_id
FOR UPDATE;

IF NOT FOUND THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
END IF;


-- ---------------------------------------------
-- E. LOCK PRODUCTS AND VALIDATE CART
-- Product rows are locked in consistent order.
-- ---------------------------------------------

FOR v_cart IN
    SELECT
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
        RAISE EXCEPTION 'A product in your cart no longer exists.';
    END IF;

    IF v_product.status <> 'active' THEN
        RAISE EXCEPTION 'A product in your cart is not available.';
    END IF;

    IF v_cart.quantity IS NULL OR v_cart.quantity < 1 THEN
        RAISE EXCEPTION 'Invalid product quantity.';
    END IF;

    IF v_product.stock IS NULL
       OR v_product.stock < v_cart.quantity THEN
        RAISE EXCEPTION 'Insufficient stock for product: %',
            v_product.name;
    END IF;

    IF v_product.price IS NULL OR v_product.price < 0 THEN
        RAISE EXCEPTION 'Invalid product price.';
    END IF;

    IF v_product.delivery_fee IS NULL
       OR v_product.delivery_fee < 0 THEN
        RAISE EXCEPTION 'Invalid delivery fee.';
    END IF;

    v_current_currency := COALESCE(v_product.currency, 'USD');

    IF v_currency IS NULL THEN
        v_currency := v_current_currency;
    ELSIF v_currency <> v_current_currency THEN
        RAISE EXCEPTION
            'Products with different currencies cannot be ordered together.';
    END IF;

    v_subtotal := v_subtotal
        + (v_product.price * v_cart.quantity);

    -- Delivery fee is charged once per cart line.
    v_delivery := v_delivery + v_product.delivery_fee;

    v_item_count := v_item_count + 1;

END LOOP;


IF v_item_count = 0 THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
END IF;


-- ---------------------------------------------
-- F. GENERATE ORDER IDENTIFIER
-- ---------------------------------------------

v_order_id := gen_random_uuid();

v_order_number :=
    'FW-' ||
    TO_CHAR(NOW(), 'YYYYMMDDHH24MISS') ||
    '-' ||
    UPPER(SUBSTRING(REPLACE(v_order_id::TEXT, '-', ''), 1, 6));


-- ---------------------------------------------
-- G. CREATE ORDER
-- Payment is pending. No payment is claimed here.
-- ---------------------------------------------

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
    NULLIF(TRIM(p_customer_email), ''),
    TRIM(p_country),
    TRIM(p_city),
    NULLIF(TRIM(p_postal_code), ''),
    TRIM(p_delivery_address),
    NULLIF(TRIM(p_delivery_notes), ''),
    COALESCE(v_currency, 'USD'),
    v_subtotal,
    v_delivery,
    v_subtotal + v_delivery,
    'pending_payment',
    'pending',
    TRUE,
    NOW() + MAKE_INTERVAL(mins => v_reservation_minutes)
);


-- ---------------------------------------------
-- H. CREATE ORDER ITEM SNAPSHOTS
-- AND RESERVE INVENTORY
-- ---------------------------------------------

FOR v_cart IN
    SELECT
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

    IF NOT FOUND
       OR v_product.status <> 'active'
       OR v_product.stock < v_cart.quantity THEN
        RAISE EXCEPTION
            'Product availability changed. Please try again.';
    END IF;

    v_line_total := (v_product.price * v_cart.quantity)
        + v_product.delivery_fee;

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
        COALESCE(v_product.currency, 'USD'),
        v_line_total
    );

    UPDATE public.fw_marketplace_products
    SET
        stock = stock - v_cart.quantity,
        updated_at = NOW()
    WHERE id = v_product.id
      AND stock >= v_cart.quantity;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Stock reservation failed. Please try again.';
    END IF;

END LOOP;


-- ---------------------------------------------
-- I. EMPTY CUSTOMER CART
-- ---------------------------------------------

DELETE FROM public.fw_marketplace_cart
WHERE user_id = v_user_id;


-- ---------------------------------------------
-- J. RETURN ORDER INFORMATION
-- ---------------------------------------------

RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'currency', COALESCE(v_currency, 'USD'),
    'subtotal', v_subtotal,
    'delivery_total', v_delivery,
    'grand_total', v_subtotal + v_delivery,
    'order_status', 'pending_payment',
    'payment_status', 'pending',
    'inventory_reserved', TRUE,
    'reservation_minutes', v_reservation_minutes
);

END;
$$;

-- =========================================================
-- 10. SECURE FUNCTION PERMISSIONS
-- =========================================================

REVOKE ALL ON FUNCTION
public.fw_create_marketplace_order(
TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.fw_create_marketplace_order(
TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
)
TO authenticated;

REVOKE ALL ON FUNCTION
public.fw_expire_marketplace_orders()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.fw_expire_marketplace_orders()
TO service_role;

-- =========================================================
-- 11. COMPLETION CHECK
-- =========================================================

SELECT
'Farwa World Orders System' AS system_name,
'Installed' AS setup_status,
NOW() AS installed_at;
