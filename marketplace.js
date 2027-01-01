"use strict";

/* =========================================
FARWA WORLD — MARKETPLACE ENGINE
Products • Search • Filters • Sorting
Supabase Cart • Compare • Product Details
========================================= */

document.addEventListener("DOMContentLoaded", () => {
const $ = id => document.getElementById(id);
const productGrid = $("productGrid");

if (!productGrid) return;

const state = {
    db: null,
    user: null,
    products: [],
    filteredProducts: [],
    activeFilter: "all"
};

const COMPARE_KEY = "farwa_world_compare_products";
const MAX_COMPARE = 4;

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
    const code = currency || "IQD";

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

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
    updateCompareButtons();

    alert("Product added to comparison!");
}

function updateCompareButtons() {
    const compare = getCompareProducts();

    document.querySelectorAll("[data-compare-id]").forEach(button => {
        const added = compare.some(
            item => String(item) === String(button.dataset.compareId)
        );

        button.textContent = added
            ? "✓ Added"
            : "⚖ Compare";
    });
}

function addProductStyles() {
    if ($("marketplaceDynamicStyles")) return;

    const style = document.createElement("style");
    style.id = "marketplaceDynamicStyles";

    style.textContent = `
        .product-card .product-stock{
            color:#6b8b75;
            font-size:10px;
        }
        .product-card .add-to-cart-btn{
            display:block;
            width:calc(100% - 20px);
            margin:8px 10px;
            padding:10px 5px;
            border:0;
            border-radius:9px;
            background:#6FA38A;
            color:white;
            font-size:11px;
            font-weight:bold;
        }
        .product-card .add-to-cart-btn:disabled{
            background:#aeb9b1;
            cursor:not-allowed;
        }
        .product-card .compare-button{
            display:block;
            width:calc(100% - 20px);
            margin:7px 10px 11px;
            padding:8px 5px;
            border:1px solid #dce8df;
            border-radius:9px;
            background:#f4f7f5;
            color:#477e66;
            font-size:10px;
            font-weight:bold;
        }
        .product-card .btn{
            margin-bottom:7px;
        }
        .product-card .product-meta{
            display:flex;
            justify-content:space-between;
            gap:5px;
            margin:7px 10px;
            color:#84938b;
            font-size:9px;
        }
    `;

    document.head.appendChild(style);
}

function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";

    const stock = Math.max(0, Number(product.stock || 0));
    const image = getProductImage(product);
    const currency = product.currency || "IQD";

    const imageElement = document.createElement("img");
    imageElement.src = image;
    imageElement.alt = product.name || "Product";
    imageElement.loading = "lazy";

    imageElement.onerror = () => {
        imageElement.onerror = null;
        imageElement.src = "assets/product-placeholder.png";
    };

    const badge = document.createElement("span");
    badge.className = "product-badge";
    badge.textContent = "FARWA WORLD";

    const title = document.createElement("h3");
    title.textContent = product.name || "Unnamed Product";

    const category = document.createElement("p");
    category.textContent = product.category || "General";

    const price = document.createElement("p");
    price.className = "product-price";
    price.textContent = formatPrice(product.price, currency);

    const meta = document.createElement("div");
    meta.className = "product-meta";

    const stockText = document.createElement("span");
    stockText.textContent = stock > 0 ? "✓ In Stock" : "Out of Stock";

    const deliveryText = document.createElement("span");
    deliveryText.textContent =
        Number(product.delivery_fee || 0) === 0
            ? "Delivery details"
            : "Delivery fee applies";

    meta.append(stockText, deliveryText);

    const details = document.createElement("a");
    details.className = "btn";
    details.textContent = "View Details";
    details.href =
        "product-details.html?id=" +
        encodeURIComponent(product.id);

    const cartButton = document.createElement("button");
    cartButton.type = "button";
    cartButton.className = "add-to-cart-btn";
    cartButton.textContent = stock > 0
        ? "🛒 Add to Cart"
        : "Out of Stock";
    cartButton.disabled = stock <= 0;

    cartButton.addEventListener("click", async () => {
        await addToCart(product, cartButton);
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
        badge,
        imageElement,
        title,
        category,
        price,
        meta,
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

function matchesFilter(product, filter) {
    const category = String(product.category || "").toLowerCase();
    const name = String(product.name || "").toLowerCase();
    const description = String(product.description || "").toLowerCase();

    switch (filter) {
        case "all":
            return true;

        case "deals":
            return Number(product.old_price || 0) > Number(product.price || 0);

        case "new":
            return true;

        case "free":
            return Number(product.delivery_fee || 0) === 0;

        case "fashion":
            return /fashion|clothing|clothes|shoes|bags|wear/.test(category);

        case "beauty":
            return /beauty|cosmetic|skin|care|makeup/.test(category);

        case "tech":
            return /tech|electronic|computer|mobile|phone|device/.test(category);

        default:
            return category === filter.toLowerCase() ||
                name.includes(filter.toLowerCase()) ||
                description.includes(filter.toLowerCase());
    }
}

function applyFilters() {
    const input = $("searchInput");
    const query = input ? input.value.trim().toLowerCase() : "";

    let results = state.products.filter(product => {
        const searchable = [
            product.name,
            product.category,
            product.description,
            product.brand,
            product.country
        ].join(" ").toLowerCase();

        const matchesSearch = !query || searchable.includes(query);
        const matchesCategory = matchesFilter(
            product,
            state.activeFilter
        );

        return matchesSearch && matchesCategory;
    });

    const sortSelect = $("sortProducts");

    if (sortSelect) {
        if (sortSelect.value === "price-low") {
            results.sort((a, b) =>
                Number(a.price) - Number(b.price)
            );
        } else if (sortSelect.value === "price-high") {
            results.sort((a, b) =>
                Number(b.price) - Number(a.price)
            );
        } else {
            results.sort((a, b) =>
                new Date(b.created_at || 0) -
                new Date(a.created_at || 0)
            );
        }
    }

    renderProducts(results);
}

function initializeSearch() {
    const form = $("globalSearch");
    const input = $("searchInput");

    if (!form || !input) return;

    form.addEventListener("submit", event => {
        event.preventDefault();
        applyFilters();
    });

    input.addEventListener("input", applyFilters);
}

function initializeCategoryFilters() {
    document.querySelectorAll("[data-category]").forEach(button => {
        button.addEventListener("click", () => {
            state.activeFilter = button.dataset.category || "all";

            document.querySelectorAll("[data-category]").forEach(item => {
                item.classList.toggle("active", item === button);
            });

            applyFilters();
        });
    });
}

function initializeSorting() {
    const sortSelect = $("sortProducts");

    if (sortSelect) {
        sortSelect.addEventListener("change", applyFilters);
    }
}

async function addToCart(product, button) {
    if (!state.db || !product || !product.id) return;

    if (!state.user) {
        const returnTo = encodeURIComponent(
            "product-details.html?id=" + product.id
        );

        window.location.href = "auth.html?return=" + returnTo;
        return;
    }

    if (Number(product.stock) <= 0) {
        alert("This product is currently out of stock.");
        return;
    }

    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Adding...";

    try {
        const { data: existing, error: findError } = await state.db
            .from("fw_marketplace_cart")
            .select("id, quantity")
            .eq("user_id", state.user.id)
            .eq("product_id", product.id)
            .maybeSingle();

        if (findError) throw findError;

        if (existing) {
            const nextQuantity = Number(existing.quantity || 0) + 1;

            if (nextQuantity > Number(product.stock)) {
                throw new Error("Not enough stock available.");
            }

            const { error } = await state.db
                .from("fw_marketplace_cart")
                .update({ quantity: nextQuantity })
                .eq("id", existing.id)
                .eq("user_id", state.user.id);

            if (error) throw error;

        } else {
            const { error } = await state.db
                .from("fw_marketplace_cart")
                .insert({
                    user_id: state.user.id,
                    product_id: product.id,
                    quantity: 1
                });

            if (error) throw error;
        }

        button.textContent = "✓ Added";

        window.dispatchEvent(new CustomEvent("farwa:cart-updated", {
            detail: { productId: product.id }
        }));

        alert("Product added to your cart!");

        setTimeout(() => {
            button.textContent = originalText;
            button.disabled = false;
        }, 1200);

    } catch (error) {
        console.error("Farwa World Cart:", error);
        alert(error.message || "Could not add this product to your cart.");

        button.textContent = originalText;
        button.disabled = false;
    }
}

async function loadProducts() {
    try {
        productGrid.innerHTML =
            '<div class="loading-message">🛍️ Loading products...</div>';

        if (!window.FARWA_DB ||
            typeof window.FARWA_DB.getClient !== "function") {
            throw new Error("Database client is unavailable.");
        }

        state.db = await window.FARWA_DB.getClient();

        const { data: sessionData, error: sessionError } =
            await state.db.auth.getSession();

        if (sessionError) throw sessionError;

        state.user = sessionData?.session?.user || null;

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

        applyFilters();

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

function initialize() {
    addProductStyles();
    initializeYear();
    initializeSearch();
    initializeCategoryFilters();
    initializeSorting();
    loadProducts();
}

initialize();

});
