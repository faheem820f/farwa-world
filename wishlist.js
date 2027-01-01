"use strict";

(function () {
const wishlistContainer = document.getElementById("wishlistItems");
const wishlistCount = document.getElementById("wishlistCount");
const yearElement = document.getElementById("year");

if (yearElement) {
    yearElement.textContent = new Date().getFullYear();
}

if (!wishlistContainer) {
    console.error("Wishlist container was not found.");
    return;
}

let currentUser = null;
let busy = false;

function showMessage(message, isError = false) {
    wishlistContainer.innerHTML = "";

    const box = document.createElement("div");
    box.className = "empty-message";
    box.textContent = message;

    if (isError) {
        box.style.color = "#c0392b";
    }

    wishlistContainer.appendChild(box);
    updateCount(0);
}

function updateCount(count) {
    if (wishlistCount) {
        wishlistCount.textContent = String(count);
    }
}

function safeImage(value) {
    if (typeof value !== "string" || !value.trim()) {
        return "";
    }

    try {
        const url = new URL(value, window.location.href);

        if (url.protocol !== "https:" && url.protocol !== "http:") {
            return "";
        }

        return url.href;
    } catch {
        return "";
    }
}

function formatPrice(price, currency) {
    const amount = Number(price);

    if (!Number.isFinite(amount) || amount < 0) {
        return "Price unavailable";
    }

    const code =
        typeof currency === "string" && currency.trim()
            ? currency.trim().toUpperCase()
            : "USD";

    return code + " " + amount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

async function getClient() {
    if (
        !window.FARWA_DB ||
        typeof window.FARWA_DB.getClient !== "function"
    ) {
        throw new Error(
            "Supabase client is unavailable. Check configuration."
        );
    }

    return window.FARWA_DB.getClient();
}

async function getCurrentUser(client) {
    const result = await client.auth.getUser();

    if (result.error) {
        throw result.error;
    }

    return result.data.user || null;
}

async function loadWishlist() {
    if (busy) return;

    busy = true;
    showMessage("Loading your wishlist...");

    try {
        const client = await getClient();

        currentUser = await getCurrentUser(client);

        if (!currentUser) {
            showMessage("Please sign in to view your wishlist.");

            const loginLink = createElement(
                "a",
                "",
                "Sign In / Create Account"
            );

            loginLink.href = "auth.html";
            loginLink.style.display = "inline-block";
            loginLink.style.marginTop = "12px";
            loginLink.style.color = "#176b87";

            wishlistContainer.firstChild.appendChild(loginLink);
            return;
        }

        const wishlistResult = await client
            .from("fw_marketplace_wishlist")
            .select("id, product_id, created_at")
            .eq("user_id", currentUser.id)
            .order("created_at", { ascending: false });

        if (wishlistResult.error) {
            throw wishlistResult.error;
        }

        const rows = wishlistResult.data || [];

        if (rows.length === 0) {
            showMessage("Your wishlist is empty.");

            const exploreLink = createElement(
                "a",
                "",
                "Explore Marketplace"
            );

            exploreLink.href = "marketplace.html";
            exploreLink.style.display = "inline-block";
            exploreLink.style.marginTop = "12px";
            exploreLink.style.color = "#176b87";

            wishlistContainer.firstChild.appendChild(exploreLink);
            return;
        }

        const productIds = [
            ...new Set(rows.map(row => row.product_id))
        ];

        const productResult = await client
            .from("fw_marketplace_products")
            .select("id, name, price, currency, image_url, category, status")
            .in("id", productIds);

        if (productResult.error) {
            throw productResult.error;
        }

        const productMap = new Map(
            (productResult.data || []).map(product => [
                product.id,
                product
            ])
        );

        renderWishlist(rows, productMap);

    } catch (error) {
        console.error("Wishlist error:", error);

        showMessage(
            error.message || "Unable to load your wishlist. Please try again.",
            true
        );

        const retryButton = createElement(
            "button",
            "",
            "Try Again"
        );

        retryButton.type = "button";
        retryButton.style.marginTop = "12px";
        retryButton.style.padding = "10px 18px";
        retryButton.style.border = "0";
        retryButton.style.borderRadius = "7px";
        retryButton.style.background = "#176b87";
        retryButton.style.color = "#fff";
        retryButton.style.cursor = "pointer";

        retryButton.addEventListener("click", loadWishlist);

        wishlistContainer.firstChild.appendChild(retryButton);

    } finally {
        busy = false;
    }
}

function renderWishlist(rows, productMap) {
    wishlistContainer.innerHTML = "";

    const availableRows = rows.filter(row =>
        productMap.has(row.product_id)
    );

    updateCount(availableRows.length);

    if (availableRows.length === 0) {
        showMessage("No available saved products were found.");
        return;
    }

    availableRows.forEach(row => {
        const product = productMap.get(row.product_id);

        const card = createElement("article", "wishlist-item");

        const image = createElement("img");
        image.alt = product.name || "Product image";
        image.loading = "lazy";

        const imageUrl = safeImage(product.image_url);

        if (imageUrl) {
            image.src = imageUrl;
        }

        const title = createElement(
            "h3",
            "",
            product.name || "Unnamed product"
        );

        const price = createElement(
            "p",
            "product-price",
            formatPrice(product.price, product.currency)
        );

        card.append(image, title, price);

        if (product.category) {
            card.appendChild(
                createElement("p", "", product.category)
            );
        }

        if (product.status !== "active") {
            card.appendChild(
                createElement(
                    "p",
                    "",
                    "Currently unavailable"
                )
            );
        }

        const viewButton = createElement(
            "a",
            "btn",
            "View Product"
        );

        viewButton.href =
            "product-details.html?id=" +
            encodeURIComponent(product.id);

        const removeButton = createElement(
            "button",
            "",
            "Remove from Wishlist"
        );

        removeButton.type = "button";

        removeButton.addEventListener("click", () => {
            removeWishlistItem(row, removeButton);
        });

        card.append(viewButton, removeButton);
        wishlistContainer.appendChild(card);
    });
}

async function removeWishlistItem(row, button) {
    if (busy || !currentUser) return;

    busy = true;
    button.disabled = true;
    button.textContent = "Removing...";

    try {
        const client = await getClient();

        const result = await client
            .from("fw_marketplace_wishlist")
            .delete()
            .eq("id", row.id)
            .eq("user_id", currentUser.id)
            .select("id");

        if (result.error) {
            throw result.error;
        }

        if (!result.data || result.data.length === 0) {
            throw new Error("Product could not be removed.");
        }

        await loadWishlist();

    } catch (error) {
        console.error("Wishlist removal error:", error);

        button.disabled = false;
        button.textContent = "Remove from Wishlist";

        const message = createElement(
            "p",
            "",
            error.message || "Could not remove this product."
        );

        message.style.color = "#c0392b";
        wishlistContainer.prepend(message);

    } finally {
        busy = false;
    }
}

loadWishlist();

})();
