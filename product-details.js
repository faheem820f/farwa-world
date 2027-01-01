"use strict";

/* =========================================
FARWA WORLD — PRODUCT DETAILS ENGINE
Supabase Product Details + Cart + Wishlist
========================================= */

document.addEventListener("DOMContentLoaded", async () => {

const $ = id => document.getElementById(id);

const params = new URLSearchParams(window.location.search);
const productId = params.get("id");

let db = null;
let product = null;
let quantity = 1;

const selectors = {
    name: ["productName", "detailProductName"],
    price: ["productPrice", "detailProductPrice"],
    oldPrice: ["oldPrice", "productOldPrice"],
    description: ["productDescription", "detailDescription"],
    category: ["productCategory", "detailCategory"],
    brand: ["productBrand", "detailBrand"],
    country: ["productCountry", "detailCountry"],
    stock: ["productStock", "stockStatus"],
    image: ["productImage", "mainProductImage"],
    seller: ["sellerName", "productSeller"],
    quantity: ["productQuantity", "quantity"],
    addCart: ["addToCart", "addToCartBtn"],
    wishlist: ["addToWishlist", "wishlistBtn"]
};

function findElement(names) {
    for (const id of names) {
        const element = $(id);
        if (element) return element;
    }
    return null;
}

function setText(names, value) {
    const element = findElement(names);
    if (element) element.textContent = value ?? "";
}

function formatPrice(value, currency = "USD") {
    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return "Price unavailable";
    }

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

function getImage(productData) {
    if (productData.image_url) {
        return productData.image_url;
    }

    if (Array.isArray(productData.images) &&
        productData.images.length) {

        const first = productData.images[0];

        if (typeof first === "string") return first;

        if (first && (first.url || first.image_url)) {
            return first.url || first.image_url;
        }
    }

    return "assets/product-placeholder.png";
}

function showMessage(message) {
    const container =
        $("productDetails") ||
        $("productDetailsContainer") ||
        $("productContent");

    if (container) {
        container.textContent = message;
    } else {
        document.body.textContent = message;
    }
}

async function loadProduct() {
    if (!productId) {
        showMessage("Product ID is missing.");
        return;
    }

    try {
        if (!window.FARWA_DB) {
            throw new Error("Database connection is unavailable.");
        }

        db = await window.FARWA_DB.getClient();

        const { data, error } = await db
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
            .eq("id", productId)
            .eq("status", "active")
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            showMessage("This product is unavailable.");
            return;
        }

        product = data;

        renderProduct();
        initializeButtons();

    } catch (error) {
        console.error("Farwa World Product Details:", error);
        showMessage(
            error.message || "Could not load product details."
        );
    }
}

function renderProduct() {
    setText(selectors.name, product.name);
    setText(selectors.price,
        formatPrice(product.price, product.currency));

    setText(selectors.oldPrice,
        product.old_price
            ? formatPrice(product.old_price, product.currency)
            : "");

    setText(selectors.description, product.description);
    setText(selectors.category, product.category);
    setText(selectors.brand, product.brand);
    setText(selectors.country, product.country);

    const stock = Math.max(0, Number(product.stock) || 0);

    setText(
        selectors.stock,
        stock > 0 ? "In Stock" : "Out of Stock"
    );

    const imageElement = findElement(selectors.image);

    if (imageElement) {
        imageElement.src = getImage(product);
        imageElement.alt = product.name || "Product";

        imageElement.onerror = () => {
            imageElement.onerror = null;
            imageElement.src = "assets/product-placeholder.png";
        };
    }

    const quantityInput = findElement(selectors.quantity);

    if (quantityInput) {
        quantityInput.value = "1";
        quantityInput.min = "1";
        quantityInput.max = String(Math.max(1, stock));
    }

    const cartButton = findElement(selectors.addCart);

    if (cartButton) {
        cartButton.disabled = stock <= 0;
        cartButton.textContent =
            stock > 0 ? "Add to Cart" : "Out of Stock";
    }

    const title = product.name || "Product Details";
    document.title = title + " | Farwa World";

    renderGallery();
}

function renderGallery() {
    const gallery =
        $("productGallery") ||
        $("productThumbnails");

    if (!gallery || !Array.isArray(product.images)) return;

    product.images.forEach(item => {
        const imageUrl = typeof item === "string"
            ? item
            : item?.url || item?.image_url;

        if (!imageUrl) return;

        const thumbnail = document.createElement("img");
        thumbnail.src = imageUrl;
        thumbnail.alt = product.name || "Product image";
        thumbnail.loading = "lazy";
        thumbnail.className = "product-thumbnail";

        thumbnail.addEventListener("click", () => {
            const mainImage = findElement(selectors.image);
            if (mainImage) mainImage.src = imageUrl;
        });

        gallery.appendChild(thumbnail);
    });
}

function getQuantity() {
    const input = findElement(selectors.quantity);

    if (!input) return quantity;

    const value = Number(input.value);

    if (!Number.isInteger(value) || value < 1) {
        return 1;
    }

    return Math.min(value, Number(product.stock));
}

async function addToCart() {
    try {
        if (!product || !db) return;

        const { data: userData, error: userError } =
            await db.auth.getUser();

        if (userError) throw userError;

        const user = userData.user;

        if (!user) {
            window.location.href = "auth.html";
            return;
        }

        const selectedQuantity = getQuantity();

        if (selectedQuantity > Number(product.stock)) {
            alert("Requested quantity exceeds available stock.");
            return;
        }

        const { data: existing, error: findError } = await db
            .from("fw_marketplace_cart")
            .select("id, quantity")
            .eq("user_id", user.id)
            .eq("product_id", product.id)
            .maybeSingle();

        if (findError) throw findError;

        if (existing) {
            const newQuantity =
                Number(existing.quantity || 0) + selectedQuantity;

            if (newQuantity > Number(product.stock)) {
                alert("Requested quantity exceeds available stock.");
                return;
            }

            const { error } = await db
                .from("fw_marketplace_cart")
                .update({ quantity: newQuantity })
                .eq("id", existing.id);

            if (error) throw error;

        } else {
            const { error } = await db
                .from("fw_marketplace_cart")
                .insert({
                    user_id: user.id,
                    product_id: product.id,
                    quantity: selectedQuantity
                });

            if (error) throw error;
        }

        alert("Product added to your cart!");

        window.dispatchEvent(
            new CustomEvent("farwa:cart-updated", {
                detail: { productId: product.id }
            })
        );

    } catch (error) {
        console.error("Add to Cart:", error);
        alert(error.message || "Could not add product to cart.");
    }
}

async function addToWishlist() {
    try {
        if (!product || !db) return;

        const { data: userData, error: userError } =
            await db.auth.getUser();

        if (userError) throw userError;

        const user = userData.user;

        if (!user) {
            window.location.href = "auth.html";
            return;
        }

        const { error } = await db
            .from("fw_marketplace_wishlist")
            .upsert(
                {
                    user_id: user.id,
                    product_id: product.id
                },
                {
                    onConflict: "user_id,product_id",
                    ignoreDuplicates: true
                }
            );

        if (error) throw error;

        alert("Product saved to your wishlist!");

    } catch (error) {
        console.error("Add to Wishlist:", error);
        alert(error.message || "Could not save this product.");
    }
}

function initializeButtons() {
    const cartButton = findElement(selectors.addCart);
    const wishlistButton = findElement(selectors.wishlist);

    if (cartButton) {
        cartButton.addEventListener("click", addToCart);
    }

    if (wishlistButton) {
        wishlistButton.addEventListener("click", addToWishlist);
    }
}

await loadProduct();

});
