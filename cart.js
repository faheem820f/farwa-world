"use strict";

/* =========================================
FARWA WORLD — CART ENGINE
Supabase Shopping Cart
========================================= */

document.addEventListener("DOMContentLoaded", async () => {

const cartContainer =
    document.getElementById("cartItems") ||
    document.getElementById("cartContainer");

if (!cartContainer) return;

const subtotalElement = document.getElementById("cartSubtotal");
const deliveryElement = document.getElementById("cartDelivery");
const totalElement = document.getElementById("cartTotal");
const countElement = document.getElementById("cartCount");
const checkoutButton = document.getElementById("checkoutButton");

let db = null;
let cartItems = [];

function formatPrice(value, currency = "USD") {
    const amount = Number(value) || 0;

    try {
        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency,
            maximumFractionDigits: 2
        }).format(amount);
    } catch {
        return amount.toFixed(2) + " " + currency;
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function showMessage(message) {
    cartContainer.innerHTML = "";

    const element = document.createElement("p");
    element.className = "empty-message";
    element.textContent = message;

    cartContainer.appendChild(element);
}

async function getAuthenticatedUser() {
    const { data, error } = await db.auth.getUser();

    if (error) throw error;

    if (!data.user) {
        window.location.href = "auth.html";
        return null;
    }

    return data.user;
}

async function loadCart() {
    try {
        cartContainer.textContent = "Loading your cart...";

        db = await window.FARWA_DB.getClient();

        const user = await getAuthenticatedUser();
        if (!user) return;

        const { data, error } = await db
            .from("fw_marketplace_cart")
            .select(`
                id,
                user_id,
                product_id,
                quantity,
                product:fw_marketplace_products (
                    id,
                    name,
                    price,
                    currency,
                    stock,
                    image_url,
                    images,
                    delivery_fee,
                    status
                )
            `)
            .eq("user_id", user.id);

        if (error) throw error;

        cartItems = (data || []).filter(item =>
            item.product &&
            item.product.status === "active"
        );

        renderCart();

    } catch (error) {
        console.error("Farwa World Cart:", error);

        showMessage(
            error.message || "Your cart could not be loaded."
        );
    }
}

function getImage(product) {
    if (product.image_url) return product.image_url;

    if (Array.isArray(product.images) && product.images.length) {
        const first = product.images[0];

        if (typeof first === "string") return first;

        return first.url || first.image_url ||
            "assets/product-placeholder.png";
    }

    return "assets/product-placeholder.png";
}

function calculateTotals() {
    let subtotal = 0;
    let delivery = 0;
    let currency = "USD";

    cartItems.forEach(item => {
        const product = item.product;
        const quantity = Math.max(1, Number(item.quantity) || 1);

        currency = product.currency || currency;

        subtotal += Number(product.price) * quantity;
        delivery += Number(product.delivery_fee || 0);
    });

    return {
        subtotal,
        delivery,
        total: subtotal + delivery,
        currency
    };
}

function renderCart() {
    cartContainer.innerHTML = "";

    if (!cartItems.length) {
        showMessage("Your shopping cart is empty.");
        updateTotals();
        return;
    }

    const fragment = document.createDocumentFragment();

    cartItems.forEach(item => {
        const product = item.product;
        const row = document.createElement("article");

        row.className = "cart-item";
        row.dataset.cartId = item.id;

        const image = document.createElement("img");
        image.src = getImage(product);
        image.alt = product.name || "Product";
        image.loading = "lazy";

        image.onerror = () => {
            image.onerror = null;
            image.src = "assets/product-placeholder.png";
        };

        const details = document.createElement("div");
        details.className = "cart-item-details";

        const name = document.createElement("h3");
        name.textContent = product.name || "Product";

        const price = document.createElement("p");
        price.textContent = formatPrice(
            product.price,
            product.currency
        );

        const quantity = document.createElement("input");
        quantity.type = "number";
        quantity.min = "1";
        quantity.max = String(Math.max(1, Number(product.stock) || 1));
        quantity.value = String(item.quantity);
        quantity.className = "cart-quantity";
        quantity.setAttribute("aria-label", "Quantity");

        quantity.addEventListener("change", async () => {
            await updateQuantity(
                item.id,
                quantity.value,
                product.stock
            );
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-cart-item";
        remove.textContent = "Remove";

        remove.addEventListener("click", async () => {
            await removeItem(item.id);
        });

        details.append(name, price, quantity, remove);
        row.append(image, details);

        fragment.appendChild(row);
    });

    cartContainer.appendChild(fragment);

    updateTotals();
}

function updateTotals() {
    const totals = calculateTotals();

    if (subtotalElement) {
        subtotalElement.textContent =
            formatPrice(totals.subtotal, totals.currency);
    }

    if (deliveryElement) {
        deliveryElement.textContent =
            formatPrice(totals.delivery, totals.currency);
    }

    if (totalElement) {
        totalElement.textContent =
            formatPrice(totals.total, totals.currency);
    }

    if (countElement) {
        countElement.textContent = String(
            cartItems.reduce(
                (sum, item) => sum + Number(item.quantity || 0),
                0
            )
        );
    }

    if (checkoutButton) {
        checkoutButton.disabled = cartItems.length === 0;
    }
}

async function updateQuantity(cartId, value, availableStock) {
    const quantity = Number(value);

    if (!Number.isInteger(quantity) || quantity < 1) {
        alert("Please enter a valid quantity.");
        renderCart();
        return;
    }

    if (quantity > Number(availableStock)) {
        alert("Requested quantity exceeds available stock.");
        renderCart();
        return;
    }

    const { error } = await db
        .from("fw_marketplace_cart")
        .update({ quantity })
        .eq("id", cartId);

    if (error) {
        alert("Quantity could not be updated.");
        console.error(error);
        return;
    }

    await loadCart();
}

async function removeItem(cartId) {
    if (!confirm("Remove this product from your cart?")) return;

    const { error } = await db
        .from("fw_marketplace_cart")
        .delete()
        .eq("id", cartId);

    if (error) {
        alert("Product could not be removed.");
        console.error(error);
        return;
    }

    await loadCart();

    window.dispatchEvent(
        new CustomEvent("farwa:cart-updated")
    );
}

if (checkoutButton) {
    checkoutButton.addEventListener("click", () => {
        if (cartItems.length) {
            window.location.href = "checkout.html";
        }
    });
}

if (!window.FARWA_DB) {
    showMessage("Database connection is unavailable.");
    return;
}

await loadCart();

});
