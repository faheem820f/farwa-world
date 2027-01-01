"use strict";

/* =========================================
FARWA WORLD — CHECKOUT ENGINE
Supabase Cart • Shipping • COD Orders
Server Checkout RPC • Order Confirmation
========================================= */

document.addEventListener("DOMContentLoaded", () => {
const $ = id => document.getElementById(id);

const loadingBox = $("loadingBox");
const loginBox = $("loginBox");
const emptyBox = $("emptyBox");
const mainContent = $("mainContent");
const confirmation = $("confirmation");

if (!loadingBox || !mainContent || !$("checkoutForm")) return;

let client = null;
let currentUser = null;
let cartRows = [];
let products = new Map();
let submitting = false;

const IDEMPOTENCY_KEY = "fw_checkout_idempotency_v2";

if ($("year")) {
    $("year").textContent = new Date().getFullYear();
}

function showOnly(element) {
    loadingBox.hidden = true;
    loginBox.hidden = true;
    emptyBox.hidden = true;
    mainContent.hidden = true;

    if (confirmation) {
        confirmation.style.display = "none";
    }

    element.hidden = false;
}

function showMessage(message, type = "error") {
    const box = $("message");

    if (!box) return;

    box.textContent = message;
    box.className = "message " + type;
    box.style.display = "block";

    box.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function hideMessage() {
    const box = $("message");

    if (!box) return;

    box.style.display = "none";
    box.textContent = "";
}

function formatMoney(value, currency) {
    const amount = Number(value || 0);
    const code = currency || "IQD";

    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: code,
            maximumFractionDigits: code === "IQD" ? 0 : 2
        }).format(amount);
    } catch {
        return amount.toLocaleString("en-US") + " " + code;
    }
}

function safeImage(url) {
    if (typeof url !== "string" || !url.trim()) {
        return "";
    }

    try {
        const parsed = new URL(url, window.location.href);

        if (
            parsed.protocol === "https:" ||
            parsed.protocol === "http:"
        ) {
            return parsed.href;
        }
    } catch {
        return "";
    }

    return "";
}

function getIdempotencyKey() {
    let key = sessionStorage.getItem(IDEMPOTENCY_KEY);

    if (!key) {
        if (
            window.crypto &&
            typeof window.crypto.randomUUID === "function"
        ) {
            key = window.crypto.randomUUID();
        } else {
            key = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
                /[xy]/g,
                char => {
                    const random = Math.random() * 16 | 0;

                    return (
                        char === "x"
                            ? random
                            : (random & 3 | 8)
                    ).toString(16);
                }
            );
        }

        sessionStorage.setItem(IDEMPOTENCY_KEY, key);
    }

    return key;
}

async function getClient() {
    if (
        !window.FARWA_DB ||
        typeof window.FARWA_DB.getClient !== "function"
    ) {
        throw new Error(
            "Supabase client دستیاب نہیں۔ supabase-client.js چیک کریں۔"
        );
    }

    return await window.FARWA_DB.getClient();
}

async function getUser() {
    if (
        window.FARWA_DB &&
        typeof window.FARWA_DB.getCurrentUser === "function"
    ) {
        return await window.FARWA_DB.getCurrentUser();
    }

    const result = await client.auth.getUser();

    if (result.error) throw result.error;

    return result.data.user;
}

async function loadCheckout() {
    showOnly(loadingBox);
    loadingBox.textContent = "آپ کی ٹوکری لوڈ ہو رہی ہے...";

    try {
        client = await getClient();
        currentUser = await getUser();

        if (!currentUser) {
            if ($("loginLink")) {
                $("loginLink").href =
                    "auth.html?return=" +
                    encodeURIComponent("checkout.html");
            }

            showOnly(loginBox);
            return;
        }

        const cartResult = await client
            .from("fw_marketplace_cart")
            .select("id, product_id, quantity")
            .eq("user_id", currentUser.id);

        if (cartResult.error) throw cartResult.error;

        cartRows = cartResult.data || [];

        if (!cartRows.length) {
            showOnly(emptyBox);
            return;
        }

        const productIds = [
            ...new Set(cartRows.map(row => row.product_id))
        ];

        const productResult = await client
            .from("fw_marketplace_products")
            .select(`
                id,
                name,
                price,
                currency,
                stock,
                image_url,
                status,
                delivery_fee
            `)
            .in("id", productIds);

        if (productResult.error) throw productResult.error;

        products = new Map(
            (productResult.data || []).map(product => [
                String(product.id),
                product
            ])
        );

        if (products.size !== productIds.length) {
            throw new Error(
                "آپ کی ٹوکری کی ایک یا زیادہ مصنوعات دستیاب نہیں۔"
            );
        }

        const currencies = new Set();

        for (const row of cartRows) {
            const product = products.get(
                String(row.product_id)
            );

            if (!product || product.status !== "active") {
                throw new Error(
                    "ٹوکری میں ایک یا زیادہ مصنوعات اب دستیاب نہیں۔"
                );
            }

            const quantity = Number(row.quantity);
            const stock = Number(product.stock);

            if (
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                !Number.isFinite(stock) ||
                stock < quantity
            ) {
                throw new Error(
                    "کسی پروڈکٹ کا مطلوبہ اسٹاک دستیاب نہیں۔ ٹوکری میں مقدار چیک کریں۔"
                );
            }

            currencies.add(
                String(product.currency || "IQD").toUpperCase()
            );
        }

        if (currencies.size > 1) {
            throw new Error(
                "ایک آرڈر میں مختلف کرنسیوں کی مصنوعات شامل نہیں ہو سکتیں۔"
            );
        }

        renderSummary();
        showOnly(mainContent);

    } catch (error) {
        console.error("Farwa World Checkout:", error);

        showOnly(loadingBox);

        loadingBox.textContent =
            error.message ||
            "چیک آؤٹ لوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔";
    }
}

function renderSummary() {
    const container = $("orderItems");

    if (!container) return;

    container.replaceChildren();

    let itemCount = 0;
    let subtotal = 0;
    let delivery = 0;
    let currency = "IQD";

    cartRows.forEach(row => {
        const product = products.get(String(row.product_id));

        if (!product) return;

        const quantity = Number(row.quantity);
        const price = Number(product.price);

        currency = String(
            product.currency || "IQD"
        ).toUpperCase();

        itemCount += quantity;
        subtotal += price * quantity;

        // موجودہ Checkout SQL کے مطابق ہر کارٹ لائن کی فیس
        delivery += Number(product.delivery_fee || 0);

        const line = document.createElement("div");
        line.className = "product-line";

        const imageUrl = safeImage(product.image_url);

        if (imageUrl) {
            const image = document.createElement("img");

            image.className = "product-image";
            image.src = imageUrl;
            image.alt = product.name || "Product";

            image.onerror = function () {
                const placeholder =
                    document.createElement("div");

                placeholder.className = "product-placeholder";
                placeholder.textContent = "📦";

                this.replaceWith(placeholder);
            };

            line.appendChild(image);
        } else {
            const placeholder =
                document.createElement("div");

            placeholder.className = "product-placeholder";
            placeholder.textContent = "📦";

            line.appendChild(placeholder);
        }

        const info = document.createElement("div");
        info.className = "product-info";

        const name = document.createElement("strong");
        name.textContent = product.name || "Product";

        const qty = document.createElement("small");
        qty.textContent = "مقدار: " + quantity;

        info.append(name, qty);

        const amount = document.createElement("div");
        amount.className = "product-price";

        amount.textContent = formatMoney(
            price * quantity,
            currency
        );

        line.append(info, amount);
        container.appendChild(line);
    });

    if ($("itemCount")) {
        $("itemCount").textContent =
            itemCount + " مصنوعات";
    }

    const totals = $("currencyTotals");

    if (!totals) return;

    totals.replaceChildren();

    const totalRows = [
        ["مصنوعات کی رقم", subtotal],
        ["ڈیلیوری فیس (اندازاً)", delivery],
        ["اندازاً کل رقم", subtotal + delivery]
    ];

    totalRows.forEach((entry, index) => {
        const row = document.createElement("div");

        row.className = "summary-row" +
            (index === 2 ? " currency-total" : "");

        const label = document.createElement("span");
        label.textContent = entry[0];

        const value = document.createElement("strong");
        value.textContent = formatMoney(entry[1], currency);

        row.append(label, value);
        totals.appendChild(row);
    });
}

function validateForm() {
    const firstName = $("firstName").value.trim();
    const lastName = $("lastName").value.trim();
    const phone = $("phone").value.trim();
    const country = $("country").value.trim();
    const city = $("city").value.trim();
    const address = $("address").value.trim();

    if (
        !firstName ||
        !phone ||
        !country ||
        !city ||
        !address
    ) {
        showMessage(
            "براہ کرم تمام ضروری معلومات درج کریں۔"
        );

        return null;
    }

    if (phone.replace(/\D/g, "").length < 7) {
        showMessage("درست فون نمبر درج کریں۔");
        return null;
    }

    if (!$("terms").checked) {
        showMessage(
            "آگے بڑھنے کے لیے شرائط کی تصدیق کریں۔"
        );

        return null;
    }

    if (
        firstName.length > 60 ||
        lastName.length > 60 ||
        phone.length > 25 ||
        country.length > 80 ||
        city.length > 80 ||
        address.length > 500 ||
        $("postal").value.length > 20 ||
        $("instructions").value.length > 500
    ) {
        showMessage(
            "درج کی گئی معلومات مقررہ حد سے زیادہ ہیں۔"
        );

        return null;
    }

    return {
        recipient_name: (firstName + " " + lastName).trim(),
        phone,
        country,
        city,
        address,
        postal_code: $("postal").value.trim(),
        address_type: $("addressType").value.trim(),
        delivery_instructions: $("instructions").value.trim()
    };
}

function setSubmitting(value) {
    submitting = value;

    const button = $("submitButton");

    if (!button) return;

    button.disabled = value;

    button.textContent = value
        ? "آرڈر محفوظ ہو رہا ہے..."
        : "آرڈر کی درخواست جمع کریں →";
}

function extractOrderData(data) {
    let result = data;

    if (Array.isArray(result)) {
        result = result[0];
    }

    if (typeof result === "string") {
        try {
            result = JSON.parse(result);
        } catch {
            return {
                order_id: result,
                order_number: result
            };
        }
    }

    if (result && result.order) {
        result = result.order;
    }

    if (!result || typeof result !== "object") {
        return {};
    }

    return {
        order_id:
            result.order_id ||
            result.id ||
            result.orderId ||
            "",
        order_number:
            result.order_number ||
            result.orderNumber ||
            result.order_id ||
            result.id ||
            ""
    };
}

async function submitOrder(event) {
    event.preventDefault();

    if (submitting) return;

    hideMessage();

    const shippingDetails = validateForm();

    if (!shippingDetails) return;

    if (!client || !currentUser) {
        showMessage(
            "آپ کا سائن اِن سیشن دستیاب نہیں۔ دوبارہ سائن اِن کریں۔"
        );

        return;
    }

    setSubmitting(true);

    try {
        const idempotencyKey = getIdempotencyKey();

        const result = await client.rpc(
            "fw_create_checkout",
            {
                p_shipping_details: shippingDetails,
                p_idempotency_key: idempotencyKey
            }
        );

        if (result.error) throw result.error;

        const order = extractOrderData(result.data);

        if (!order.order_id && !order.order_number) {
            throw new Error(
                "سرور نے آرڈر نمبر واپس نہیں کیا۔ دوبارہ آرڈر جمع کرنے سے پہلے My Orders میں چیک کریں۔"
            );
        }

        const reference =
            order.order_number || order.order_id;

        $("orderNumber").textContent = reference;

        $("confirmationDetails").textContent =
            "آپ کی آرڈر درخواست محفوظ ہو گئی ہے۔ یہ COD آرڈر ہے؛ ادائیگی ابھی وصول نہیں ہوئی۔ COD کی دستیابی کی تصدیق ضروری ہے۔";

        const queryValue = encodeURIComponent(
            order.order_id || order.order_number
        );

        $("receiptLink").href =
            "my-orders.html?order=" + queryValue;

        $("ordersLink").href = "my-orders.html";

        sessionStorage.removeItem(IDEMPOTENCY_KEY);

        mainContent.hidden = true;
        confirmation.hidden = false;
        confirmation.style.display = "block";

        confirmation.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (error) {
        console.error(
            "Farwa World Order Submission:",
            error
        );

        showMessage(
            error.message ||
            "آرڈر محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔"
        );

    } finally {
        setSubmitting(false);
    }
}

$("checkoutForm").addEventListener(
    "submit",
    submitOrder
);

loadCheckout();

});
