/* =========================================
FARWA WORLD — MARKETPLACE ENGINE
Supabase Products + Search + Compare
========================================= */

document.addEventListener("DOMContentLoaded", () => {
"use strict";

const productGrid = document.getElementById("productGrid");
if (!productGrid) return;

const state = {
    db: null,
    products: [],
    filteredProducts: []
};

const COMPARE_KEY = "farwa_world_compare_products";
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

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

    const code = currency || "USD";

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
    localStorage.setItem(
        COMPARE_KEY,
        JSON.stringify(products)
    );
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

    alert("Product added to comparison!");

    updateCompareButtons();
}

function updateCompareButtons() {
    const compare = getCompareProducts();

    document.querySelectorAll("[data-compare-id]").forEach(button => {
        const id = String(button.dataset.compareId);

        if (compare.some(item => String(item) === id)) {
            button.textContent = "✓ Added to Compare";
            button.classList.add("compare-added");
        } else {
            button.textContent = "⚖ Compare";
            button.classList.remove("compare-added");
        }
    });
}

function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";

    const image = getProductImage(product);
    const name = product.name || "Unnamed Product";
    const category = product.category || "General";
    const price = formatPrice(product.price, product.currency);
    const stock = Math.max(0, Number(product.stock || 0));

    const imageElement = document.createElement("img");
    imageElement.src = image;
    imageElement.alt = name;
    imageElement.loading = "lazy";

    imageElement.onerror = () => {
        imageElement.style.display = "none";
    };

    const title = document.createElement("h3");
    title.textContent = name;

    const categoryElement = document.createElement("p");
    categoryElement.textContent = category;

    const priceElement = document.createElement("p");
    priceElement.className = "product-price";
    priceElement.textContent = price;

    const stockElement = document.createElement("p");
    stockElement.textContent = stock > 0
        ? "In Stock"
        : "Out of Stock";

    const detailsLink = document.createElement("a");
    detailsLink.className = "btn";
    detailsLink.textContent = "View Details";
    detailsLink.href =
        "product-details.html?id=" +
        encodeURIComponent(product.id);

    const compareButton = document.createElement("button");
    compareButton.type = "button";
    compareButton.dataset.compareId = product.id;
    compareButton.textContent = "⚖ Compare";

    compareButton.style.cssText = `
        display:block;
        width:calc(100% - 26px);
        margin:0 13px 13px;
        padding:10px;
        border:1px solid #e5eaf0;
        border-radius:7px;
        background:white;
        color:#10243a;
        font-weight:bold;
        cursor:pointer;
        font-size:12px;
    `;

    compareButton.addEventListener("click", () => {
        addToCompare(product.id);
    });

    card.append(
        imageElement,
        title,
        categoryElement,
        priceElement,
        stockElement,
        detailsLink,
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

async function loadProducts() {
    try {
        productGrid.innerHTML =
            '<div class="loading-message">Loading marketplace products...</div>';

        if (
            !window.FARWA_DB ||
            typeof window.FARWA_DB.getClient !== "function"
        ) {
            throw new Error(
                "Farwa World database client is unavailable."
            );
        }

        state.db = window.FARWA_DB.getClient();

        if (!state.db) {
            throw new Error("Supabase connection is unavailable.");
        }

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
            </div>
        `;
    }
}

function performSearch() {
    const input = $("searchInput");
    if (!input) return;

    const query = input.value.trim().toLowerCase();

    if (!query) {
        renderProducts(state.products);
        return;
    }

    const results = state.products.filter(product => {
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

    $("marketplace")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function initializeSearch() {
    const searchForm = $("globalSearch");
    const searchInput = $("searchInput");

    if (!searchForm || !searchInput) return;

    searchForm.addEventListener("submit", event => {
        event.preventDefault();
        performSearch();
    });

    searchInput.addEventListener("input", () => {
        if (!searchInput.value.trim()) {
            renderProducts(state.products);
        }
    });
}

function initializeYear() {
    const year = $("year");

    if (year) {
        year.textContent = new Date().getFullYear();
    }
}

initializeYear();
initializeSearch();
loadProducts();

});
