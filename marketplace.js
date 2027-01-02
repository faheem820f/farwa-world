"use strict";

/* =====================================================
FARWA WORLD
PROFESSIONAL MARKETPLACE ENGINE
Products | Search | Filters | Sorting | Wishlist
===================================================== */

(function () {

const CONFIG = {
    table: "fw_marketplace_products",
    pageSize: 24,
    searchDelay: 300,
    currency: "USD",
    imagePlaceholder: "favicon.svg"
};

const state = {
    client: null,
    products: [],
    filtered: [],
    category: "all",
    search: "",
    sort: "newest",
    loading: false,
    wishlist: new Set(),
    page: 1,
    pageSize: CONFIG.pageSize,
    searchTimer: null
};

const $ = id => document.getElementById(id);

const elements = {
    grid: $("productGrid"),
    search: $("searchInput"),
    searchForm: $("globalSearch"),
    sort: $("sortProducts"),
    year: $("year"),
    categories: document.querySelectorAll("[data-category]"),
    tabs: document.querySelectorAll(".tab"),
    imageSearch: $("imageSearchButton"),
    voiceSearch: $("voiceSearchButton"),
    aiButton: $("aiAssistantButton")
};


/* ================================
   SAFE HTML HELPERS
================================= */

function escapeHTML(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );

}


function safeImageURL(value) {

    if (!value) return CONFIG.imagePlaceholder;

    try {

        const url = new URL(
            value,
            window.location.origin
        );

        if (
            url.protocol !== "https:" &&
            url.origin !== window.location.origin
        ) {
            return CONFIG.imagePlaceholder;
        }

        if (
            url.protocol !== "https:" &&
            url.protocol !== "http:" &&
            url.origin !== window.location.origin
        ) {
            return CONFIG.imagePlaceholder;
        }

        return url.href;

    } catch {
        return CONFIG.imagePlaceholder;
    }

}


function formatPrice(price, currency) {

    const amount = Number(price);

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

    const code = /^[A-Z]{3}$/.test(currency || "")
        ? currency
        : CONFIG.currency;

    try {

        return new Intl.NumberFormat(
            undefined,
            {
                style: "currency",
                currency: code,
                maximumFractionDigits: 2
            }
        ).format(amount);

    } catch {

        return code + " " + amount.toFixed(2);

    }

}


function showMessage(text, type = "info") {

    if (!elements.grid) return;

    const box = document.createElement("div");

    box.className =
        type === "error"
            ? "empty-message"
            : "loading-message";

    box.textContent = text;

    elements.grid.replaceChildren(box);

}


/* ================================
   SUPABASE CONNECTION
================================= */

async function initializeDatabase() {

    if (
        !window.FARWA_DB ||
        typeof window.FARWA_DB.getClient !== "function"
    ) {
        throw new Error(
            "Marketplace database connection is unavailable."
        );
    }

    state.client = await window.FARWA_DB.getClient();

    if (!state.client) {
        throw new Error(
            "Could not connect to the marketplace database."
        );
    }

    return state.client;

}


/* ================================
   LOAD PRODUCTS
================================= */

async function loadProducts() {

    if (state.loading) return;

    state.loading = true;

    showMessage("🛍️ Loading products...");

    try {

        const client =
            state.client || await initializeDatabase();

        const { data, error } = await client
            .from(CONFIG.table)
            .select(
                "id,seller_id,name,description,category,price,currency,old_price,stock,image_url,images,brand,country,status,views,created_at,delivery_fee"
            )
            .eq("status", "active")
            .order("created_at", {
                ascending: false
            })
            .limit(500);

        if (error) throw error;

        state.products = Array.isArray(data)
            ? data.filter(isValidProduct)
            : [];

        state.page = 1;

        applyFilters();

    } catch (error) {

        console.error(
            "Farwa World Marketplace:",
            error
        );

        showMessage(
            "Products could not be loaded. Please check your connection and try again.",
            "error"
        );

        addRetryButton();

    } finally {

        state.loading = false;

    }

}


function isValidProduct(product) {

    return (
        product &&
        product.id !== undefined &&
        typeof product.name === "string" &&
        Number.isFinite(Number(product.price)) &&
        Number(product.price) >= 0
    );

}


function addRetryButton() {

    if (!elements.grid) return;

    const button = document.createElement("button");

    button.type = "button";
    button.className = "filter-chip active";
    button.textContent = "Try Again";
    button.style.margin = "12px";

    button.addEventListener("click", loadProducts);

    elements.grid.appendChild(button);

}


/* ================================
   CATEGORY NORMALIZATION
================================= */

function normalizeCategory(value) {

    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9]+/g, "");

}


function matchesCategory(product, category) {

    if (category === "all") return true;

    const productCategory =
        normalizeCategory(product.category);

    const name =
        String(product.name || "").toLowerCase();

    switch (category) {

        case "deals":
            return (
                Number(product.old_price) > Number(product.price) &&
                Number(product.old_price) > 0
            );

        case "new":
            return isNewProduct(product);

        case "free":
            return Number(product.delivery_fee || 0) === 0;

        case "fashion":
            return /fashion|clothing|apparel|shoes|fashionaccessories/
                .test(productCategory);

        case "beauty":
            return /beauty|cosmetic|skincare|personalcare/
                .test(productCategory);

        case "tech":
            return /tech|electronic|device|computer|mobile|phone/
                .test(productCategory);

        default:
            return (
                productCategory === normalizeCategory(category) ||
                name.includes(category)
            );

    }

}


function isNewProduct(product) {

    if (!product.created_at) return false;

    const created = new Date(product.created_at);

    if (Number.isNaN(created.getTime())) return false;

    const days =
        (Date.now() - created.getTime()) /
        (1000 * 60 * 60 * 24);

    return days >= 0 && days <= 14;

}


function isDeal(product) {

    const oldPrice = Number(product.old_price);
    const price = Number(product.price);

    return (
        oldPrice > price &&
        oldPrice > 0 &&
        price >= 0
    );

}


/* ================================
   SEARCH ENGINE
================================= */

function matchesSearch(product, query) {

    if (!query) return true;

    const searchable = [
        product.name,
        product.description,
        product.category,
        product.brand,
        product.country
    ]
        .join(" ")
        .toLowerCase();

    return searchable.includes(query);

}


function applyFilters() {

    const query = state.search.trim().toLowerCase();

    state.filtered = state.products.filter(product => {

        return (
            matchesCategory(product, state.category) &&
            matchesSearch(product, query)
        );

    });

    applySorting();

    state.page = 1;

    renderProducts();

}


/* ================================
   SORTING ENGINE
================================= */

function applySorting() {

    const list = state.filtered;

    switch (state.sort) {

        case "price-low":

            list.sort((a, b) =>
                Number(a.price) - Number(b.price)
            );

            break;

        case "price-high":

            list.sort((a, b) =>
                Number(b.price) - Number(a.price)
            );

            break;

        case "popular":

            list.sort((a, b) =>
                Number(b.views || 0) -
                Number(a.views || 0)
            );

            break;

        case "discount":

            list.sort((a, b) =>
                discountPercent(b) -
                discountPercent(a)
            );

            break;

        default:

            list.sort((a, b) =>
                new Date(b.created_at || 0) -
                new Date(a.created_at || 0)
            );

    }

}


function discountPercent(product) {

    const oldPrice = Number(product.old_price);
    const price = Number(product.price);

    if (oldPrice <= price || oldPrice <= 0) {
        return 0;
    }

    return Math.round(
        ((oldPrice - price) / oldPrice) * 100
    );

}


/* ================================
   PRODUCT CARD
================================= */

function createProductCard(product) {

    const card = document.createElement("article");

    card.className = "product-card";

    const image = safeImageURL(product.image_url);

    const price = formatPrice(
        product.price,
        product.currency
    );

    const oldPrice = Number(product.old_price);

    const discount = discountPercent(product);

    const stock = Number(product.stock);

    const hasStock =
        Number.isFinite(stock) && stock > 0;

    const wishlistActive =
        state.wishlist.has(String(product.id));

    card.innerHTML = `

        ${
            discount > 0
                ? `<span class="product-badge">${discount}% OFF</span>`
                : ""
        }

        <button
            type="button"
            class="wishlist-button"
            data-wishlist="${escapeHTML(product.id)}"
            aria-label="Add to wishlist"
            aria-pressed="${wishlistActive}"
            style="
                position:absolute;
                top:8px;
                right:8px;
                z-index:2;
                border:0;
                border-radius:50%;
                width:32px;
                height:32px;
                background:white;
                font-size:17px;
            "
        >${wishlistActive ? "❤️" : "♡"}</button>

        <a
            href="product-details.html?id=${encodeURIComponent(product.id)}"
            class="product-link"
            aria-label="View ${escapeHTML(product.name)}"
        >

            <img
                src="${escapeHTML(image)}"
                alt="${escapeHTML(product.name)}"
                loading="lazy"
                decoding="async"
            >

            <h3>${escapeHTML(product.name)}</h3>

            ${
                product.brand
                    ? `<p>Brand: ${escapeHTML(product.brand)}</p>`
                    : ""
            }

            <p class="product-price">
                ${escapeHTML(price)}
            </p>

            ${
                discount > 0
                    ? `<p style="text-decoration:line-through;color:#9aa39d">
                        ${escapeHTML(formatPrice(oldPrice, product.currency))}
                    </p>`
                    : ""
            }

            <p>
                ${
                    hasStock
                        ? "✓ In Stock"
                        : "Currently Unavailable"
                }
            </p>

            ${
                Number(product.delivery_fee || 0) === 0
                    ? "<p>🚚 Free Shipping</p>"
                    : ""
            }

        </a>

        <button
            type="button"
            class="btn"
            data-view-product="${escapeHTML(product.id)}"
            ${!hasStock ? "disabled" : ""}
        >
            ${hasStock ? "View Product" : "Out of Stock"}
        </button>

    `;

    const img = card.querySelector("img");

    img.addEventListener("error", function () {
        this.src = CONFIG.imagePlaceholder;
    }, { once: true });

    return card;

}


/* ================================
   RENDER PRODUCTS
================================= */

function renderProducts() {

    if (!elements.grid) return;

    elements.grid.replaceChildren();

    const total = state.filtered.length;

    if (total === 0) {

        showMessage(
            state.search
                ? "No products match your search. Try another keyword."
                : "No products are available in this category right now."
        );

        updateProductCount(0);

        return;

    }

    const start =
        (state.page - 1) * state.pageSize;

    const visible =
        state.filtered.slice(
            start,
            start + state.pageSize
        );

    const fragment =
        document.createDocumentFragment();

    visible.forEach(product => {

        fragment.appendChild(
            createProductCard(product)
        );

    });

    elements.grid.appendChild(fragment);

    updateProductCount(total);

    renderPagination(total);

}


function updateProductCount(total) {

    const toolbar =
        document.querySelector(".product-toolbar p");

    if (toolbar) {

        toolbar.textContent =
            total + (
                total === 1
                    ? " product found"
                    : " products found"
            );

    }

}


/* ================================
   PAGINATION
================================= */

function renderPagination(total) {

    const pages = Math.ceil(
        total / state.pageSize
    );

    if (pages <= 1) return;

    const container = document.createElement("div");

    container.style.cssText =
        "grid-column:1/-1;display:flex;justify-content:center;gap:8px;margin:16px 0;";

    function makeButton(label, page, disabled) {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "filter-chip";
        button.textContent = label;
        button.disabled = disabled;

        if (page === state.page) {
            button.classList.add("active");
        }

        button.addEventListener("click", () => {

            state.page = page;

            renderProducts();

            document.getElementById("products")
                ?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

        });

        return button;

    }

    container.appendChild(
        makeButton(
            "Previous",
            Math.max(1, state.page - 1),
            state.page === 1
        )
    );

    container.appendChild(
        makeButton(
            `${state.page} / ${pages}`,
            state.page,
            true
        )
    );

    container.appendChild(
        makeButton(
            "Next",
            Math.min(pages, state.page + 1),
            state.page === pages
        )
    );

    elements.grid.appendChild(container);

}


/* ================================
   CATEGORY FILTERS
================================= */

function initializeCategoryFilters() {

    elements.categories.forEach(button => {

        button.addEventListener("click", () => {

            elements.categories.forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");

            state.category =
                button.dataset.category || "all";

            applyFilters();

        });

    });

}


/* ================================
   SEARCH
================================= */

function initializeSearch() {

    if (!elements.search) return;

    elements.search.addEventListener("input", () => {

        clearTimeout(state.searchTimer);

        state.searchTimer = setTimeout(() => {

            state.search =
                elements.search.value.trim();

            applyFilters();

        }, CONFIG.searchDelay);

    });

    if (elements.searchForm) {

        elements.searchForm.addEventListener(
            "submit",
            event => {

                event.preventDefault();

                clearTimeout(state.searchTimer);

                state.search =
                    elements.search.value.trim();

                applyFilters();

            }
        );

    }

}


/* ================================
   SORT CONTROL
================================= */

function initializeSorting() {

    if (!elements.sort) return;

    elements.sort.addEventListener("change", () => {

        state.sort = elements.sort.value;

        applyFilters();

    });

}


/* ================================
   WISHLIST
================================= */

function initializeWishlist() {

    try {

        const saved =
            JSON.parse(
                localStorage.getItem(
                    "farwa_world_wishlist"
                ) || "[]"
            );

        if (Array.isArray(saved)) {

            state.wishlist = new Set(
                saved.map(String).slice(0, 500)
            );

        }

    } catch {

        state.wishlist = new Set();

    }

    elements.grid.addEventListener("click", event => {

        const button =
            event.target.closest("[data-wishlist]");

        if (!button) return;

        event.preventDefault();
        event.stopPropagation();

        const id = String(button.dataset.wishlist);

        if (state.wishlist.has(id)) {

            state.wishlist.delete(id);

        } else {

            state.wishlist.add(id);

        }

        try {

            localStorage.setItem(
                "farwa_world_wishlist",
                JSON.stringify(
                    Array.from(state.wishlist)
                )
            );

        } catch (error) {

            console.warn(
                "Wishlist could not be saved:",
                error
            );

        }

        button.textContent =
            state.wishlist.has(id)
                ? "❤️"
                : "♡";

        button.setAttribute(
            "aria-pressed",
            String(state.wishlist.has(id))
        );

    });

}


/* ================================
   PRODUCT NAVIGATION
================================= */

function initializeProductNavigation() {

    elements.grid.addEventListener("click", event => {

        const button =
            event.target.closest("[data-view-product]");

        if (!button) return;

        const id = button.dataset.viewProduct;

        if (!id) return;

        window.location.href =
            "product-details.html?id=" +
            encodeURIComponent(id);

    });

}


/* ================================
   VOICE SEARCH
================================= */

function initializeVoiceSearch() {

    if (!elements.voiceSearch) return;

    elements.voiceSearch.addEventListener("click", () => {

        const Recognition =
            window.SpeechRecognition ||
            window.webkitSpeechRecognition;

        if (!Recognition) {

            alert(
                "Voice search is not supported by this browser."
            );

            return;

        }

        const recognition = new Recognition();

        recognition.lang =
            document.documentElement.lang === "ur"
                ? "ur-PK"
                : "en-US";

        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = event => {

            const transcript =
                event.results[0][0].transcript;

            elements.search.value = transcript;

           
