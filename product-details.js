"use strict";

/* ==========================================================
FARWA WORLD — PRODUCT DETAILS ENGINE
Database | Gallery | Cart | Wishlist | Compare
Seller | Similar Products | Reviews | Questions | Sharing
========================================================== */

(function () {
const CONFIG = {
productTable: "fw_marketplace_products",
sellerTable: "fw_marketplace_sellers",
reviewTable: "fw_marketplace_reviews",
questionTable: "fw_marketplace_questions",

    cartKey: "farwa_world_cart",
    wishlistKey: "farwa_world_wishlist",
    compareKey: "farwa_world_compare_products",
    recentKey: "farwa_world_recently_viewed",

    maxCompare: 4,
    maxRecent: 20,
    maxQuantity: 99,
    similarLimit: 8
};

const state = {
    db: null,
    product: null,
    seller: null,
    images: [],
    selectedImage: 0,
    loading: false,
    user: null
};

const $ = id => document.getElementById(id);

/* ======================================================
   GENERAL HELPERS
====================================================== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function safeText(value, fallback = "Not specified") {
    const text = String(value ?? "").trim();
    return text || fallback;
}

function validId(value) {
    return typeof value === "string" ||
        typeof value === "number";
}

function getProductId() {
    return new URLSearchParams(
        window.location.search
    ).get("id");
}

function safeImageURL(value) {
    if (!value) return "";

    try {
        const url = new URL(
            String(value),
            window.location.origin
        );

        if (
            url.protocol !== "https:" &&
            url.origin !== window.location.origin
        ) {
            return "";
        }

        if (
            url.protocol !== "https:" &&
            url.origin === window.location.origin &&
            url.protocol !== window.location.protocol
        ) {
            return "";
        }

        return url.href;
    } catch {
        return "";
    }
}

function money(value, currency = "USD") {
    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

    const code = /^[A-Z]{3}$/.test(currency)
        ? currency
        : "USD";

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
        return `${code} ${amount.toFixed(2)}`;
    }
}

function toast(message) {
    const box = $("toast");
    if (!box) return;

    box.textContent = message;
    box.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
        box.classList.remove("show");
    }, 3500);
}

function setButtonLoading(button, loading, label) {
    if (!button) return;

    button.disabled = loading;

    if (loading) {
        button.dataset.originalText = button.textContent;
        button.textContent = label || "Please wait...";
    } else if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
        delete button.dataset.originalText;
    }
}

function readStorage(key, fallback = []) {
    try {
        const value = JSON.parse(
            localStorage.getItem(key) || "null"
        );

        return Array.isArray(value) ? value : fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(
            key,
            JSON.stringify(value)
        );
        return true;
    } catch (error) {
        console.warn("Local storage unavailable:", error);
        return false;
    }
}

/* ======================================================
   DATABASE
====================================================== */

async function initializeDatabase() {
    if (
        !window.FARWA_DB ||
        typeof window.FARWA_DB.getClient !== "function"
    ) {
        throw new Error(
            "Farwa World database client is unavailable."
        );
    }

    state.db = await window.FARWA_DB.getClient();

    if (!state.db) {
        throw new Error(
            "Database connection could not be established."
        );
    }

    try {
        const { data } = await state.db.auth.getUser();
        state.user = data?.user || null;
    } catch {
        state.user = null;
    }

    return state.db;
}

/* ======================================================
   PAGE STATES
====================================================== */

function showState(message, allowRetry = false) {
    const box = $("productState");
    if (!box) return;

    box.replaceChildren();

    const text = document.createElement("p");
    text.textContent = message;
    box.appendChild(text);

    if (allowRetry) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "btn teal";
        button.textContent = "Try Again";

        button.addEventListener("click", loadProduct);

        box.appendChild(button);
    }

    box.hidden = false;
    $("productContent").hidden = true;
    $("similarSection").hidden = true;
}

function showProductContent() {
    $("productState").hidden = true;
    $("productContent").hidden = false;
}

/* ======================================================
   LOAD PRODUCT
====================================================== */

async function loadProduct() {
    if (state.loading) return;

    const id = getProductId();

    if (!id || id.length > 150) {
        showState("Invalid product link.");
        return;
    }

    state.loading = true;
    showState("Loading product details...");

    try {
        if (!state.db) {
            await initializeDatabase();
        }

        const { data, error } = await state.db
            .from(CONFIG.productTable)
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
                status,
                views,
                created_at,
                delivery_fee
            `)
            .eq("id", id)
            .eq("status", "active")
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            showState(
                "This product is unavailable, has been removed, or is not currently published."
            );
            return;
        }

        if (
            !data.name ||
            !Number.isFinite(Number(data.price)) ||
            Number(data.price) < 0
        ) {
            showState("This product has invalid information.");
            return;
        }

        state.product = data;

        renderProduct(data);

        saveRecentlyViewed(data.id);

        await Promise.allSettled([
            loadSeller(data.seller_id),
            loadSimilarProducts(data),
            loadReviews(data.id),
            loadQuestions(data.id)
        ]);

        showProductContent();

        updateWishlistButton();
        updateCompareButton();

        updatePageMetadata(data);

    } catch (error) {
        console.error("Product loading error:", error);

        showState(
            "Could not load this product. Please check your internet connection and try again.",
            true
        );
    } finally {
        state.loading = false;
    }
}

/* ======================================================
   PRODUCT DETAILS
====================================================== */

function renderProduct(item) {
    $("productCategory").textContent =
        safeText(item.category, "Other");

    $("productName").textContent =
        safeText(item.name, "Product");

    $("productPrice").textContent =
        money(item.price, item.currency);

    $("productId").textContent =
        String(item.id);

    $("productBrand").textContent =
        safeText(item.brand);

    $("productCountry").textContent =
        safeText(item.country);

    $("sellerId").textContent =
        safeText(item.seller_id);

    $("productDescription").textContent =
        safeText(
            item.description,
            "No description provided by the seller."
        );

    const price = Number(item.price);
    const oldPrice = Number(item.old_price);
    const stock = Math.max(0, Number(item.stock) || 0);
    const delivery = Math.max(
        0,
        Number(item.delivery_fee) || 0
    );

    const stockBox = $("stockStatus");

    stockBox.replaceChildren();

    const stockLabel = document.createElement("span");

    stockLabel.className =
        stock > 0 ? "stock" : "stock out";

    stockLabel.textContent =
        stock > 0
            ? `In Stock · ${stock} available`
            : "Currently unavailable";

    stockBox.appendChild(stockLabel);

    const discountBox = $("discountInfo");
    discountBox.replaceChildren();

    if (oldPrice > price && oldPrice > 0) {
        const percentage = Math.round(
            ((oldPrice - price) / oldPrice) * 100
        );

        const old = document.createElement("span");
        old.className = "old-price";
        old.textContent = money(oldPrice, item.currency);

        const discount = document.createElement("span");
        discount.className = "discount";
        discount.textContent = `${percentage}% OFF`;

        discountBox.append(old, discount);
    }

    $("deliveryProductPrice").textContent =
        money(price, item.currency);

    $("deliveryFee").textContent =
        delivery === 0
            ? "Free"
            : money(delivery, item.currency);

    $("estimatedTotal").textContent =
        money(price + delivery, item.currency);

    const quantity = $("quantity");

    quantity.min = "1";
    quantity.max = String(
        Math.min(stock, CONFIG.maxQuantity)
    );
    quantity.value = "1";

    $("addCart").disabled = stock < 1;

    renderImages(item);
}

function updatePageMetadata(item) {
    document.title =
        `${item.name} | Farwa World`;

    const description = String(
        item.description || item.name
    ).slice(0, 155);

    const meta = document.querySelector(
        'meta[name="description"]'
    );

    if (meta) {
        meta.setAttribute("content", description);
    }
}

/* ======================================================
   PRODUCT GALLERY
====================================================== */

function getProductImages(item) {
    const urls = [];

    const primary = safeImageURL(item.image_url);

    if (primary) urls.push(primary);

    if (Array.isArray(item.images)) {
        item.images.forEach(image => {
            if (typeof image === "string") {
                const url = safeImageURL(image);
                if (url) urls.push(url);
            }
        });
    }

    return [...new Set(urls)].slice(0, 20);
}

function renderImages(item) {
    state.images = getProductImages(item);
    state.selectedImage = 0;

    const main = $("mainImage");
    const thumbnails = $("thumbnails");

    main.replaceChildren();
    thumbnails.replaceChildren();

    if (!state.images.length) {
        const placeholder = document.createElement("span");
        placeholder.className = "placeholder";
        placeholder.textContent = "📦";

        main.appendChild(placeholder);
        return;
    }

    state.images.forEach((url, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "thumbnail";
        button.setAttribute(
            "aria-label",
            `View image ${index + 1}`
        );

        const image = document.createElement("img");

        image.src = url;
        image.alt = "";
        image.loading = "lazy";

        image.addEventListener("error", () => {
            button.remove();
        }, { once: true });

        button.appendChild(image);

        button.addEventListener("click", () => {
            selectImage(index);
        });

        thumbnails.appendChild(button);
    });

    selectImage(0);
}

function selectImage(index) {
    if (!state.images[index]) return;

    state.selectedImage = index;

    const main = $("mainImage");
    main.replaceChildren();

    const image = document.createElement("img");

    image.src = state.images[index];
    image.alt = state.product?.name || "Product image";

    image.addEventListener("error", () => {
        image.remove();

        const placeholder = document.createElement("span");
        placeholder.className = "placeholder";
        placeholder.textContent = "📦";

        main.appendChild(placeholder);
    }, { once: true });

    main.appendChild(image);

    document.querySelectorAll(".thumbnail").forEach(
        (button, i) => {
            button.classList.toggle(
                "active",
                i === index
            );
        }
    );
}

/* ======================================================
   IMAGE ZOOM
====================================================== */

function openImageModal() {
    const url = state.images[state.selectedImage];

    if (!url) return;

    $("zoomImage").src = url;
    $("imageModal").classList.add("open");

    document.body.style.overflow = "hidden";
    $("closeImageModal").focus();
}

function closeImageModal() {
    $("imageModal").classList.remove("open");
    $("zoomImage").src = "";
    document.body.style.overflow = "";
}

function initializeImageModal() {
    $("mainImage").addEventListener(
        "click",
        openImageModal
    );

    $("closeImageModal").addEventListener(
        "click",
        closeImageModal
    );

    $("imageModal").addEventListener("click", event => {
        if (event.target === $("imageModal")) {
            closeImageModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeImageModal();
        }
    });
}

/* ======================================================
   SELLER INFORMATION
====================================================== */

async function loadSeller(sellerId) {
    if (!sellerId) return;

    try {
        const { data, error } = await state.db
            .from(CONFIG.sellerTable)
            .select(`
                id,
                store_name,
                display_name,
                description,
                avatar_url,
                country
            `)
            .eq("id", sellerId)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            $("sellerName").textContent =
                "Seller information unavailable";

            $("sellerCountry").textContent =
                "Store details could not be found.";

            return;
        }

        state.seller = data;

        const name =
            data.store_name ||
            data.display_name ||
            "Farwa World Seller";

        $("sellerName").textContent = name;

        $("sellerCountry").textContent =
            safeText(data.country, "Country not specified");

        $("sellerAvatar").textContent =
            name.charAt(0).toUpperCase();

        const avatarURL = safeImageURL(data.avatar_url);

        if (avatarURL) {
            $("sellerAvatar").textContent = "";

            const image = document.createElement("img");

            image.src = avatarURL;
            image.alt = "Seller profile";
            image.style.cssText =
                "width:100%;height:100%;object-fit:cover;border-radius:50%";

            image.addEventListener("error", () => {
                image.remove();
                $("sellerAvatar").textContent = "🏪";
            }, { once: true });

            $("sellerAvatar").appendChild(image);
        }

        $("sellerStoreLink").href =
            `seller-store.html?id=${encodeURIComponent(sellerId)}`;

    } catch (error) {
        console.warn("Seller information unavailable:", error);

        $("sellerName").textContent =
            "Seller information unavailable";

        $("sellerCountry").textContent =
            "Please try again later.";
    }
}

/* ======================================================
   QUANTITY
====================================================== */

function getQuantity() {
    const input = $("quantity");

    const maximum = Math.min(
        Number(state.product?.stock) || 0,
        CONFIG.maxQuantity
    );

    let quantity = Number.parseInt(input.value, 10);

    if (!Number.isFinite(quantity)) quantity = 1;

    quantity = Math.max(
        1,
        Math.min(quantity, maximum)
    );

    input.value = String(quantity);

    return quantity;
}

function initializeQuantity() {
    $("quantity").addEventListener("change", () => {
        getQuantity();
    });
}

/* ======================================================
   SHOPPING CART
====================================================== */

function addToCart() {
    const item = state.product;

    if (!item) return;

    const quantity = getQuantity();
    const stock = Number(item.stock) || 0;

    if (stock < 1 || quantity > stock) {
        toast("This product is currently unavailable.");
        return;
    }

    const cart = readStorage(CONFIG.cartKey);

    const existing = cart.find(entry =>
        String(entry.id) === String(item.id)
    );

    if (existing) {
        const updatedQuantity =
            Number(existing.quantity || 0) + quantity;

        if (updatedQuantity > stock) {
            toast("Requested quantity exceeds available stock.");
            return;
        }

        existing.quantity = updatedQuantity;
    } else {
        cart.push({
            id: item.id,
            seller_id: item.seller_id,
            name: item.name,
            price: Number(item.price),
            currency: item.currency || "USD",
            image_url: item.image_url || "",
            delivery_fee: Number(item.delivery_fee) || 0,
            quantity,
            added_at: new Date().toISOString()
        });
    }

    if (!writeStorage(CONFIG.cartKey, cart)) {
        toast("Could not save your cart on this device.");
        return;
    }

    toast("Product added to your cart successfully.");
}

/* ======================================================
   WISHLIST
====================================================== */

function getWishlist() {
    return readStorage(CONFIG.wishlistKey).map(String);
}

function updateWishlistButton() {
    if (!state.product) return;

    const exists = getWishlist().includes(
        String(state.product.id)
    );

    $("addWishlist").textContent = exists
        ? "❤️ Added to Wishlist"
        : "♡ Add to Wishlist";
}

function toggleWishlist() {
    if (!state.product) return;

    let list = getWishlist();

    const id = String(state.product.id);

    if (list.includes(id)) {
        list = list.filter(item => item !== id);
        toast("Removed from wishlist.");
    } else {
        list.push(id);
        toast("Added to wishlist.");
    }

    list = [...new Set(list)].slice(0, 500);

    if (!writeStorage(CONFIG.wishlistKey, list)) {
        toast("Wishlist could not be saved.");
        return;
    }

    updateWishlistButton();
}

/* ======================================================
   PRODUCT COMPARISON
====================================================== */

function getCompareList() {
    return readStorage(CONFIG.compareKey);
}

function updateCompareButton() {
    if (!state.product) return;

    const exists = getCompareList().some(
        id => String(id) === String(state.pr
