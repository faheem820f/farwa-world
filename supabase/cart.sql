-- ============================================================
-- FARWA WORLD
-- SECURE SHOPPING CART DATABASE
-- File: supabase/cart.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.fw_marketplace_cart (

id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

user_id UUID NOT NULL
    REFERENCES auth.users(id)
    ON DELETE CASCADE,

product_id UUID NOT NULL
    REFERENCES public.fw_marketplace_products(id)
    ON DELETE CASCADE,

quantity INTEGER NOT NULL DEFAULT 1
    CHECK (quantity BETWEEN 1 AND 100),

created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

CONSTRAINT fw_cart_unique_user_product
    UNIQUE (user_id, product_id)

);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_fw_cart_user
ON public.fw_marketplace_cart(user_id);

CREATE INDEX IF NOT EXISTS idx_fw_cart_product
ON public.fw_marketplace_cart(product_id);

-- ROW LEVEL SECURITY
ALTER TABLE public.fw_marketplace_cart
ENABLE ROW LEVEL SECURITY;

-- REMOVE ONLY OUR OWN POLICIES
DROP POLICY IF EXISTS "fw_cart_select_own"
ON public.fw_marketplace_cart;

DROP POLICY IF EXISTS "fw_cart_insert_own"
ON public.fw_marketplace_cart;

DROP POLICY IF EXISTS "fw_cart_update_own"
ON public.fw_marketplace_cart;

DROP POLICY IF EXISTS "fw_cart_delete_own"
ON public.fw_marketplace_cart;

-- USERS CAN VIEW ONLY THEIR CART
CREATE POLICY "fw_cart_select_own"
ON public.fw_marketplace_cart
FOR SELECT
TO authenticated
USING (
user_id = (SELECT auth.uid())
);

-- USERS CAN ADD ONLY TO THEIR OWN CART
CREATE POLICY "fw_cart_insert_own"
ON public.fw_marketplace_cart
FOR INSERT
TO authenticated
WITH CHECK (
user_id = (SELECT auth.uid())
AND quantity BETWEEN 1 AND 100
AND EXISTS (
SELECT 1
FROM public.fw_marketplace_products p
WHERE p.id = product_id
AND p.status = 'active'
)
);

-- USERS CAN UPDATE ONLY THEIR OWN CART
CREATE POLICY "fw_cart_update_own"
ON public.fw_marketplace_cart
FOR UPDATE
TO authenticated
USING (
user_id = (SELECT auth.uid())
)
WITH CHECK (
user_id = (SELECT auth.uid())
AND quantity BETWEEN 1 AND 100
);

-- USERS CAN DELETE ONLY THEIR OWN CART
CREATE POLICY "fw_cart_delete_own"
ON public.fw_marketplace_cart
FOR DELETE
TO authenticated
USING (
user_id = (SELECT auth.uid())
);

-- TABLE PRIVILEGES
REVOKE ALL ON public.fw_marketplace_cart
FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.fw_marketplace_cart
TO authenticated;

-- UPDATED_AT TRIGGER
CREATE OR REPLACE FUNCTION public.fw_cart_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
NEW.updated_at = NOW();
RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS fw_cart_updated_at_trigger
ON public.fw_marketplace_cart;

CREATE TRIGGER fw_cart_updated_at_trigger
BEFORE UPDATE ON public.fw_marketplace_cart
FOR EACH ROW
EXECUTE FUNCTION public.fw_cart_updated_at();

-- ============================================================
-- FARWA WORLD CART DATABASE READY
-- Users can access only their own shopping cart.
-- Product prices must always be revalidated at checkout.
-- ============================================================
