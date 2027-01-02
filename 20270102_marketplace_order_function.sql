CREATE OR REPLACE FUNCTION public.fw_place_marketplace_order(
    p_items jsonb,
    p_shipping_details jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_order_id uuid;
    v_item jsonb;
    v_product record;
    v_quantity integer;

    v_subtotal numeric(12,2) := 0;
    v_delivery_fee numeric(12,2) := 0;
    v_total numeric(12,2) := 0;
    v_item_delivery numeric(12,2) := 0;
    v_currency text := NULL;
    v_product_id uuid;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Please sign in before ordering.';
    END IF;

    IF p_items IS NULL THEN
        RAISE EXCEPTION 'Invalid order items.';
    END IF;

    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid order items.';
    END IF;

    IF jsonb_array_length(p_items) = 0
       OR jsonb_array_length(p_items) > 50 THEN
        RAISE EXCEPTION 'Invalid order items.';
    END IF;

    IF p_shipping_details IS NULL
       OR jsonb_typeof(p_shipping_details) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Invalid shipping details.';
    END IF;

    IF COALESCE(TRIM(p_shipping_details->>'full_name'), '') = ''
       OR COALESCE(TRIM(p_shipping_details->>'phone'), '') = ''
       OR COALESCE(TRIM(p_shipping_details->>'address'), '') = ''
       OR COALESCE(TRIM(p_shipping_details->>'country'), '') = '' THEN
        RAISE EXCEPTION 'Complete shipping details are required.';
    END IF;

    INSERT INTO public.fw_marketplace_orders (
        buyer_id,
        order_number,
        total_amount,
        subtotal_amount,
        delivery_fee,
        currency,
        payment_method,
        payment_status,
        order_status,
        shipping_details
    )
    VALUES (
        v_user_id,
        'FW-' || UPPER(SUBSTR(gen_random_uuid()::text, 1, 8)),
        0,
        0,
        0,
        'USD',
        'cod',
        'unpaid',
        'pending',
        p_shipping_details
    )
    RETURNING id INTO v_order_id;

    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(p_items)
    LOOP
        IF NOT (v_item ? 'product_id')
           OR NOT (v_item ? 'quantity') THEN
            RAISE EXCEPTION 'Invalid product item.';
        END IF;

        IF COALESCE(v_item->>'product_id', '')
           !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'Invalid product ID.';
        END IF;

        IF COALESCE(v_item->>'quantity', '')
           !~ '^[0-9]+$' THEN
            RAISE EXCEPTION 'Invalid product quantity.';
        END IF;

        v_product_id := (v_item->>'product_id')::uuid;
        v_quantity := (v_item->>'quantity')::integer;

        IF v_quantity < 1 OR v_quantity > 1000 THEN
            RAISE EXCEPTION 'Invalid product quantity.';
        END IF;

        SELECT *
        INTO v_product
        FROM public.fw_marketplace_products
        WHERE id = v_product_id
          AND status = 'active'
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'A product is unavailable.';
        END IF;

        IF v_product.seller_id = v_user_id THEN
            RAISE EXCEPTION 'You cannot buy your own product.';
        END IF;

        IF v_product.stock IS NULL
           OR v_product.stock < v_quantity THEN
            RAISE EXCEPTION 'Not enough stock for: %', v_product.name;
        END IF;

        IF v_product.price IS NULL OR v_product.price < 0 THEN
            RAISE EXCEPTION 'Invalid product price.';
        END IF;

        IF v_currency IS NULL THEN
            v_currency := COALESCE(v_product.currency, 'USD');
        ELSIF v_currency <> COALESCE(v_product.currency, 'USD') THEN
            RAISE EXCEPTION 'Products must use the same currency.';
        END IF;

        v_item_delivery := COALESCE(v_product.delivery_fee, 0);

        IF v_item_delivery < 0 THEN
            RAISE EXCEPTION 'Invalid delivery fee.';
        END IF;

        INSERT INTO public.fw_marketplace_order_items (
            order_id,
            product_id,
            seller_id,
            product_name,
            product_image,
            quantity,
            unit_price,
            currency,
            delivery_fee,
            line_total
        )
        VALUES (
            v_order_id,
            v_product.id,
            v_product.seller_id,
            v_product.name,
            v_product.image_url,
            v_quantity,
            v_product.price,
            COALESCE(v_product.currency, 'USD'),
            v_item_delivery * v_quantity,
            v_product.price * v_quantity
        );

        UPDATE public.fw_marketplace_products
        SET stock = stock - v_quantity
        WHERE id = v_product.id;

        v_subtotal := v_subtotal
            + (v_product.price * v_quantity);

        v_delivery_fee := v_delivery_fee
            + (v_item_delivery * v_quantity);
    END LOOP;

    v_total := v_subtotal + v_delivery_fee;

    UPDATE public.fw_marketplace_orders
    SET
        subtotal_amount = v_subtotal,
        delivery_fee = v_delivery_fee,
        total_amount = v_total,
        currency = COALESCE(v_currency, 'USD'),
        updated_at = NOW()
    WHERE id = v_order_id;

    RETURN v_order_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION
public.fw_place_marketplace_order(jsonb, jsonb)
TO authenticated;
