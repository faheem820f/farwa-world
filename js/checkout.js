/* =========================================================
FARWA WORLD — SECURE CHECKOUT ENGINE
File: js/checkout.js
Version: 1.0.0
========================================================= */

(() => {
"use strict";

const CONFIG = {
    cartTable: "fw_marketplace_cart",
    productsTable: "fw_marketplace_products",
    orderFunction: "fw_create_marketplace_order",
    currencyFallback: "USD"
};

const state = {
    client: null,
    user: null,
    cart: [],
    submitting: false
};

const $ = (selector) => document.querySelector(selector);

const money = (amount, currency = CONFIG.currencyFallback) => {
    const value = Number(amount || 0);

    try {
        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency: currency
        }).format(value);
    } catch {
        return `${currency} ${value.toFixed(2)}`;
    }
};

const escapeHTML = (value) => {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
};

function notify(message, type = "info") {
    if (typeof window.toast === "function") {
        window.toast(message, type);
        return;
    }

    const box = document.createElement("div");

    box.textContent = message;
    box.setAttribute("role", "status");

    Object.assign(box.style, {
        position: "fixed",
        bottom: "22px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "99999",
        padding: "13px 20px",
        borderRadius: "12px",
        background: type === "error" ? "#991b1b" : "#10243a",
        color: "#fff",
        fontSize: "14px",
        maxWidth: "90%",
        textAlign: "center",
        boxShadow: "0 8px 25px rgba(0,0,0,.2)"
    });

    document.body.appendChild(box);

    setTimeout(() => box.remove(), 3500);
}

function getClient() {
    if (!window.FARWA_DB ||
        typeof window.FARWA_DB.getClient !== "function") {
        throw new Error("Supabase client is not available.");
    }

    return window.FARWA_DB.getClient();
}

async function initialize() {
    try {
        state.client = getClient();

        const { data, error } =
            await state.client.auth.getUser();

        if (error || !data?.user) {
            notify("Please sign in before checkout.", "error");

            setTimeout(() => {
                window.location.href = "auth.html?redirect=checkout.html";
            }, 1200);

            return;
        }

        state.user = data.user;

        await loadCart();
        renderCart();

        bindEvents();

    } catch (error) {
        console.error("Checkout initialization:", error);
        notify(error.message || "Checkout could not load.", "error");
    }
}

async function loadCart() {
    const { data, error } = await state.client
        .from(CONFIG.cartTable)
        .select("id, user_id, product_id, quantity")
        .eq("user_id", state.user.id);

    if (error) {
        throw new Error("Unable to load your shopping cart.");
    }

    if (!data || data.length === 0) {
        state.cart = [];
        renderCart();

        notify("Your shopping cart is empty.", "error");
        return;
    }

    const productIds = data.map(item => item.product_id);

    const { data: products, error: productError } =
        await state.client
            .from(CONFIG.productsTable)
            .select("id, name, price, currency, stock, status, image_url, delivery_fee")
            .in("id", productIds);

    if (productError) {
        throw new Error("Unable to load product information.");
    }

    state.cart = data.map(item => {
        const product = products.find(
            p => p.id === item.product_id
        );

        return {
            ...item,
            product: product || null
        };
    });
}

function getTotals() {
    let subtotal = 0;
    let delivery = 0;
    let currency = null;

    state.cart.forEach(item => {
        if (!item.product) return;

        const product = item.product;

        subtotal += Number(product.price) * Number(item.quantity);
        delivery += Number(product.delivery_fee || 0);

        currency = currency || product.currency;
    });

    return {
        subtotal,
        delivery,
        total: subtotal + delivery,
        currency: currency || CONFIG.currencyFallback
    };
}

function renderCart() {
    const container = $("#cartItems");

    if (!container) return;

    if (!state.cart.length) {
        container.innerHTML =
            '<p class="checkout-empty">Your cart is empty.</p>';
        updateSummary();
        return;
    }

    container.innerHTML = state.cart.map(item => {
        const product = item.product;

        if (!product) {
            return `
                <div class="checkout-item">
                    Product unavailable
                </div>
            `;
        }

        return `
            <div class="checkout-item">
                <div class="checkout-item-info">
                    <strong>${escapeHTML(product.name)}</strong>
                    <span>Quantity: ${Number(item.quantity)}</span>
                </div>

                <strong>
                    ${money(
                        Number(product.price) * Number(item.quantity),
                        product.currency
                    )}
                </strong>
            </div>
        `;
    }).join("");

    updateSummary();
}

function updateSummary() {
    const totals = getTotals();

    const subtotal = $("#subtotal");
    const shipping = $("#shipping");
    const grandTotal = $("#grandTotal");

    if (subtotal) {
        subtotal.textContent = money(
            totals.subtotal,
            totals.currency
        );
    }

    if (shipping) {
        shipping.textContent = money(
            totals.delivery,
            totals.currency
        );
    }

    if (grandTotal) {
        grandTotal.textContent = money(
            totals.total,
            totals.currency
        );
    }
}

function getFieldValue(id) {
    return document.getElementById(id)?.value?.trim() || "";
}

function validateForm() {
    const firstName = getFieldValue("firstName");
    const lastName = getFieldValue("lastName");

    const fullName = `${firstName} ${lastName}`.trim();

    const phone = getFieldValue("phone");
    const country = getFieldValue("country");
    const city = getFieldValue("city");
    const address = getFieldValue("address");

    const terms = $("#terms");

    if (fullName.length < 2) {
        throw new Error("Please enter your full name.");
    }

    if (phone.length < 5 || phone.length > 25) {
        throw new Error("Please enter a valid phone number.");
    }

    if (!country || !city || address.length < 5) {
        throw new Error("Please complete your delivery address.");
    }

    if (!terms || !terms.checked) {
        throw new Error("Please accept the terms and conditions.");
    }

    return {
        fullName,
        phone,
        country,
        city,
        address,
        email: getFieldValue("email") || state.user.email || "",
        postal: getFieldValue("postal"),
        instructions: getFieldValue("instructions")
    };
}

async function createOrder(event) {
    event.preventDefault();

    if (state.submitting) return;

    try {
        if (!state.user) {
            throw new Error("Please sign in first.");
        }

        if (!state.cart.length) {
            throw new Error("Your shopping cart is empty.");
        }

        const customer = validateForm();

        state.submitting = true;
        setSubmitState(true);

        const { data, error } = await state.client.rpc(
            CONFIG.orderFunction,
            {
                p_customer_name: customer.fullName,
                p_customer_phone: customer.phone,
                p_customer_email: customer.email,

                p_country: customer.country,
                p_city: customer.city,
                p_postal_code: customer.postal || null,
                p_delivery_address: customer.address,
                p_delivery_notes: customer.instructions || null
            }
        );

        if (error) {
            throw new Error(
                error.message || "Order creation failed."
            );
        }

        if (!data || data.success !== true) {
            throw new Error("The order could not be confirmed.");
        }

        showSuccess(data);

    } catch (error) {
        console.error("Checkout error:", error);

        notify(
            error.message || "Something went wrong.",
            "error"
        );

    } finally {
        state.submitting = false;
        setSubmitState(false);
    }
}

function setSubmitState(disabled) {
    const button = $("#confirmBtn");

    if (!button) return;

    button.disabled = disabled;

    if (disabled) {
        button.dataset.originalText =
            button.textContent;

        button.textContent = "Creating secure order...";
    } else {
        button.textContent =
            button.dataset.originalText || "Place Order";
    }
}

function showSuccess(order) {
    const success = $("#success");

    if (success) {
        success.style.display = "block";
    }

    const orderId = $("#orderId");

    if (orderId) {
        orderId.textContent = order.order_number;
    }

    const details = $("#successDetails");

    if (details) {
        details.textContent =
            `Total: ${money(order.grand_total, order.currency)} | Payment: Pending`;
    }

    const form = $("#checkoutForm");

    if (form) {
        form.style.display = "none";
    }

    const container = $("#cartItems");

    if (container) {
        container.innerHTML = "";
    }

    notify("Your order has been created successfully.", "success");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

function bindEvents() {
    const form = $("#checkoutForm");

    if (!form) {
        console.error("Checkout form #checkoutForm was not found.");
        return;
    }

    form.addEventListener("submit", createOrder);
}

document.addEventListener("DOMContentLoaded", initialize);

window.FARWA_CHECKOUT = {
    reload: async () => {
        await loadCart();
        renderCart();
    }
};

})();
