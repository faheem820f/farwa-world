"use strict";

/* =========================================
FARWA WORLD — MARKETPLACE ENGINE
Supabase Products + Search + Filters
Compare + Cart
========================================= */

document.addEventListener("DOMContentLoaded", () => {

const productGrid = document.getElementById("productGrid");

if (!productGrid) return;

const state = {
    db: null,
    products: [],
    filteredProducts: []
};

const COMPARE_KEY = "farwa_world_compare_products";
const CART_KEY = "farwa_world_cart";
const MAX_COMPARE = 4;

const $ = id => document.getElementById(id);

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatPrice(value, currency) {
    const amount = Number(value);
    const code = currency || "USD";

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

    try {
        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency: code,
            maximumFractionDigits: 2
        }).format(amount);
    } catch {
        return amount.toFixed(2) + " " + code;
    }
}

function getProductImage(product) {
    if (product.image_url) return product.image_url;

    if (Array.isArray(product.images) && product.images.length) {
        const first = product.images[0];

        if (typeof first === "string") return first;

        if (first && (first.url || first.image_url)) {
            return first.url || first.image_url;
        }
    }

    return "assets/product-placeholder.png";
}

function getCompareProducts() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(COMPARE_KEY) || "[]"
        );

        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function saveCompareProducts(products) {
    localStorage.setItem(COMPARE_KEY, JSON.stringify(products));
}

function addToCompare(productId) {
    const compare = getCompareProducts();
    const id = String(productId);

    if (compare.some(item => String(item) === id)) {
        alert("This product is already in your comparison list.");
        return;
    }

    if (compare.length >= MAX_COMPARE) {
        alert("You can compare up to 4 products at a time.");
        return;
    }

    compare.push(id);
    saveCompareProducts(compare);

    updateCompareButtons();

    alert("Product added to comparison!");
}

function updateCompareButtons() {
    const compare = getCompareProducts();

    document.querySelectorAll("[data-compare-id]").forEach(button => {
        const id = String(button.dataset.compareId);
        const added = compare.some(item => String(item) === id);

        button.textContent = added
            ? "✓ Added to Compare"
            : "⚖ Compare";

        button.classList.toggle("compare-added", added);
    });
}

function getCart() {
    try {
        const cart = JSON.parse(
            localStorage.getItem(CART_KEY) || "[]"
        );

        return Array.isArray(cart) ? cart : [];
    } catch {
        return [];
    }
}

function addToCart(product) {
    if (!product || !product.id) return;

    if (Number(product.stock) <= 0) {
        alert("This product is currently out of stock.");
        return;
    }

    const cart = getCart();
    const existing = cart.find(
        item => String(item.product_id) === String(product.id)
    );

    if (existing) {
        existing.quantity = Number(existing.quantity || 0) + 1;
    } else {
        cart.push({
            product_id: product.id,
            quantity: 1
        });
    }

    localStorage.setItem(CART_KEY, JSON.stringify(cart));

    alert("Product added to your cart!");

    window.dispatchEvent(new CustomEvent("farwa:cart-updated", {
        detail: { productId: product.id }
    }));
}

function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";

    const stock = Math.max(0, Number(product.stock || 0));
    const image = getProductImage(product);

    const imageElement = document.createElement("img");
    imageElement.src = image;
    imageElement.alt = product.name || "Product";
    imageElement.loading = "lazy";

    imageElement.onerror = () => {
        imageElement.onerror = null;
        imageElement.src = "assets/product-placeholder.png";
    };

    const title = document.createElement("h3");
    title.textContent = product.name || "Unnamed Product";

    const category = document.createElement("p");
    category.className = "product-category";
    category.textContent = product.category || "General";

    const price = document.createElement("p");
    price.className = "product-price";
    price.textContent = formatPrice(
        product.price,
        product.currency
    );

    const stockElement = document.createElement("p");
    stockElement.className = "product-stock";
    stockElement.textContent = stock > 0
        ? "In Stock"
        : "Out of Stock";

    const details = document.createElement("a");
    details.className = "btn";
    details.textContent = "View Details";
    details.href =
        "product-details.html?id=" +
        encodeURIComponent(product.id);

    const cartButton = document.createElement("button");
    cartButton.type = "button";
    cartButton.className = "add-to-cart-btn";
    cartButton.textContent = "Add to Cart";
    cartButton.disabled = stock <= 0;

    cartButton.addEventListener("click", () => {
        addToCart(product);
    });

    const compareButton = document.createElement("button");
    compareButton.type = "button";
    compareButton.className = "compare-button";
    compareButton.dataset.compareId = product.id;
    compareButton.textContent = "⚖ Compare";

    compareButton.addEventListener("click", () => {
        addToCompare(product.id);
    });

    card.append(
        imageElement,
        title,
        category,
        price,
        stockElement,
        details,
        cartButton,
        compareButton
    );

    return card;
}

function renderProducts(products) {
    productGrid.innerHTML = "";

    state.filteredProducts = products;

    if (!products.length) {
        const empty = document.createElement("div");
        empty.className = "empty-message";
        empty.textContent =
            "No matching products found. Try another search.";

        productGrid.appendChild(empty);
        return;
    }

    const fragment = document.createDocumentFragment();

    products.forEach(product => {
        fragment.appendChild(createProductCard(product));
    });

    productGrid.appendChild(fragment);

    updateCompareButtons();
}

function performSearch() {
    const input = $("searchInput");
    if (!input) return;

    const query = input.value.trim().toLowerCase();

    const results = !query
        ? state.products
        : state.products.filter(product => {
            const searchable = [
                product.name,
                product.category,
                product.description,
                product.brand,
                product.country
            ].join(" ").toLowerCase();

            return searchable.includes(query);
        });

    renderProducts(results);
}

function initializeSearch() {
    const form = $("globalSearch");
    const input = $("searchInput");

    if (!form || !input) return;

    form.addEventListener("submit", event => {
        event.preventDefault();
        performSearch();
    });

    input.addEventListener("input", performSearch);
}

function initializeCategoryFilters() {
    document.querySelectorAll("[data-category]").forEach(button => {
        button.addEventListener("click", () => {
            const category = button.dataset.category;

            const results = category === "all"
                ? state.products
                : state.products.filter(product =>
                    String(product.category || "").toLowerCase() ===
                    String(category).toLowerCase()
                );

            renderProducts(results);
        });
    });
}

function initializeSorting() {
    const sortSelect = $("sortProducts");

    if (!sortSelect) return;

    sortSelect.addEventListener("change", () => {
        const products = [...state.filteredProducts];

        switch (sortSelect.value) {
            case "price-low":
                products.sort((a, b) =>
                    Number(a.price) - Number(b.price)
                );
                break;

            case "price-high":
                products.sort((a, b) =>
                    Number(b.price) - Number(a.price)
                );
                break;

            case "newest":
                products.sort((a, b) =>
                    new Date(b.created_at) - new Date(a.created_at)
                );
                break;

            default:
                products.sort((a, b) =>
                    new Date(b.created_at) - new Date(a.created_at)
                );
        }

        renderProducts(products);
    });
}

async function loadProducts() {
    try {
        productGrid.innerHTML =
            '<div class="loading-message">Loading marketplace products...</div>';

        if (!window.FARWA_DB ||
            typeof window.FARWA_DB.getClient !== "function") {
            throw new Error("Database client is unavailable.");
        }

        state.db = await window.FARWA_DB.getClient();

        const { data, error } = await state.db
            .from("fw_marketplace_products")
            .select(`
                id,
                seller_id,
                name,
                description,
                category,
                price,
                currency,
                old_price,
                stock,
                image_url,
                images,
                brand,
                country,
                delivery_fee,
                status,
                created_at
            `)
            .eq("status", "active")
            .order("created_at", { ascending: false })
            .limit(100);

        if (error) throw error;

        state.products = Array.isArray(data) ? data : [];

        renderProducts(state.products);

    } catch (error) {
        console.error("Farwa World Marketplace:", error);

        productGrid.innerHTML = `
            <div class="empty-message">
                <strong>Products could not be loaded.</strong>
                <p>${escapeHTML(
                    error.message || "Please try again later."
                )}</p>
                <button type="button" id="retryProducts">
                    Try Again
                </button>
            </div>
        `;

        $("retryProducts")?.addEventListener("click", loadProducts);
    }
}

function initializeYear() {
    const year = $("year");

    if (year) {
        year.textContent = new Date().getFullYear();
    }
}

initializeYear();
initializeSearch();
initializeCategoryFilters();
initializeSorting();
loadProducts();

});
