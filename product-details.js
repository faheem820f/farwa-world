/* =========================================================
FARWA WORLD — PRODUCT DETAILS ENGINE
File: product-details.js
Version: 2.0.0
Database: Supabase
========================================================= */

(() => {
"use strict";

const TABLES = {
products: "fw_marketplace_products",
sellers: "fw_marketplace_sellers",
cart: "fw_marketplace_cart"
};

const $ = (selector, root = document) => root.querySelector(selector);

const state = {
db: null,
product: null,
quantity: 1,
images: [],
activeImage: 0,
busy: false
};

const params = new URLSearchParams(window.location.search);
const productId = params.get("id");

function getClient() {
if (!window.FARWA_DB ||
typeof window.FARWA_DB.getClient !== "function") {
throw new Error("Supabase client دستیاب نہیں۔");
}

return window.FARWA_DB.getClient();

}

function escapeHTML(value) {
return String(value ?? "").replace(/[&<>"']/g, char => ({
"&": "&",
"<": "<",
">": ">",
'"': """,
"'": "'"
})[char]);
}

function money(value, currency = "USD") {
const amount = Number(value || 0);

try {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 2
  }).format(amount);
} catch {
  return `${currency || "USD"} ${amount.toFixed(2)}`;
}

}

function notify(message, type = "info") {
if (typeof window.showToast === "function") {
window.showToast(message, type);
return;
}

let box = $("#fwProductToast");

if (!box) {
  box = document.createElement("div");
  box.id = "fwProductToast";
  box.setAttribute("role", "status");
  box.style.cssText = `
    position:fixed;
    left:50%;
    bottom:24px;
    transform:translateX(-50%);
    z-index:99999;
    max-width:90%;
    padding:13px 20px;
    border-radius:12px;
    background:#10243a;
    color:#fff;
    font-size:14px;
    box-shadow:0 8px 30px #0003;
    display:none;
    text-align:center;
  `;
  document.body.appendChild(box);
}

box.textContent = message;
box.style.display = "block";
box.style.border = type === "error"
  ? "1px solid #e05252"
  : "1px solid #e5ad45";

clearTimeout(box.timer);
box.timer = setTimeout(() => {
  box.style.display = "none";
}, 3000);

}

function getProductImages(product) {
const images = [];

if (product.image_url) images.push(product.image_url);

if (Array.isArray(product.images)) {
  product.images.forEach(item => {
    const url = typeof item === "string" ? item : item?.url;
    if (url && !images.includes(url)) images.push(url);
  });
}

return images;

}

function setText(selector, value) {
const element = $(selector);
if (element) element.textContent = value ?? "";
}

function setHTML(selector, value) {
const element = $(selector);
if (element) element.innerHTML = value;
}

function setImage(selector, url, alt = "Product image") {
const element = $(selector);
if (!element) return;

element.src = url || "";
element.alt = alt;

}

function renderProduct(product) {
state.product = product;
state.images = getProductImages(product);
state.activeImage = 0;

const image = state.images[0] || "";

document.title = `${product.name} | Farwa World`;

setText("#productName", product.name);
setText("#productTitle", product.name);
setText("#productPrice", money(product.price, product.currency));
setText("#productOldPrice",
  product.old_price ? money(product.old_price, product.currency) : "");
setText("#productDescription", product.description || "تفصیلات دستیاب نہیں۔");
setText("#productCategory", product.category || "General");
setText("#productBrand", product.brand || "—");
setText("#productStock", Number(product.stock) > 0
  ? `${product.stock} دستیاب`
  : "اس وقت دستیاب نہیں");
setText("#productDelivery", money(product.delivery_fee, product.currency));

setImage("#mainProductImage", image, product.name);
setImage("#productImage", image, product.name);

const stock = Number(product.stock || 0);
const addButton = $("#addToCartBtn");

if (addButton) {
  addButton.disabled = stock <= 0;
  addButton.textContent = stock > 0 ? "Add to Cart" : "Out of Stock";
}

const gallery = $("#productGallery");

if (gallery) {
  gallery.innerHTML = state.images.map((url, index) => `
    <button type="button"
      class="fw-gallery-thumb ${index === 0 ? "active" : ""}"
      data-gallery-index="${index}"
      aria-label="Product image ${index + 1}">
      <img src="${escapeHTML(url)}"
           alt="${escapeHTML(product.name)}"
           loading="lazy">
    </button>
  `).join("");
}

const description = $("#productDescription");
if (description && !product.description) {
  description.textContent = "اس پروڈکٹ کی تفصیلات ابھی شامل نہیں کی گئیں۔";
}

loadSeller(product.seller_id);
loadRelatedProducts(product.category, product.id);

}

async function loadProduct() {
if (!productId) {
showError("Product ID نہیں ملی۔");
return;
}

try {
  state.db = await getClient();

  const { data, error } = await state.db
    .from(TABLES.products)
    .select("*")
    .eq("id", productId)
    .eq("status", "active")
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    showError("یہ پروڈکٹ دستیاب نہیں یا اسے شائع نہیں کیا گیا۔");
    return;
  }

  renderProduct(data);
  saveRecentlyViewed(data.id);

} catch (error) {
  console.error("Farwa World product load:", error);
  showError(error.message || "پروڈکٹ لوڈ نہیں ہو سکی۔");
}

}

async function loadSeller(sellerId) {
if (!sellerId || !state.db) return;

try {
  const { data, error } = await state.db
    .from(TABLES.sellers)
    .select("id,store_name,display_name,country,avatar_url")
    .eq("id", sellerId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return;

  setText("#sellerName",
    data.store_name || data.display_name || "Farwa World Seller");
  setText("#sellerCountry", data.country || "");

  const avatar = $("#sellerAvatar");
  if (avatar && data.avatar_url) avatar.src = data.avatar_url;

  const sellerLink = $("#sellerLink");
  if (sellerLink) {
    sellerLink.href = `seller-store.html?id=${encodeURIComponent(data.id)}`;
  }
} catch (error) {
  console.warn("Seller information unavailable:", error);
}

}

async function addToCart() {
if (state.busy) return;

if (!state.product) {
  notify("پروڈکٹ ابھی لوڈ نہیں ہوئی۔", "error");
  return;
}

if (Number(state.product.stock) <= 0) {
  notify("یہ پروڈکٹ فی الحال دستیاب نہیں۔", "error");
  return;
}

try {
  state.busy = true;

  const db = state.db || await getClient();

  const { data: authData, error: authError } =
    await db.auth.getUser();

  if (authError) throw authError;

  const user = authData?.user;

  if (!user) {
    notify("کارٹ میں شامل کرنے کے لیے پہلے لاگ اِن کریں۔", "error");

    const returnUrl = encodeURIComponent(
      window.location.pathname + window.location.search
    );

    window.location.href = `auth.html?redirect=${returnUrl}`;
    return;
  }

  const quantity = Math.max(1, Math.floor(state.quantity));

  if (quantity > Number(state.product.stock)) {
    notify("منتخب مقدار دستیاب اسٹاک سے زیادہ ہے۔", "error");
    return;
  }

  const { data: existing, error: findError } = await db
    .from(TABLES.cart)
    .select("id,quantity")
    .eq("user_id", user.id)
    .eq("product_id", state.product.id)
    .maybeSingle();

  if (findError) throw findError;

  if (existing) {
    const newQuantity = Number(existing.quantity) + quantity;

    if (newQuantity > Number(state.product.stock)) {
      notify("کارٹ میں اتنی مقدار دستیاب نہیں۔", "error");
      return;
    }

    const { error } = await db
      .from(TABLES.cart)
      .update({
        quantity: newQuantity,
        updated_at: new Date().toISOString()
      })
      .eq("id", existing.id)
      .eq("user_id", user.id);

    if (error) throw error;

  } else {
    const { error } = await db
      .from(TABLES.cart)
      .insert({
        user_id: user.id,
        product_id: state.product.id,
        quantity
      });

    if (error) throw error;
  }

  notify("پروڈکٹ کامیابی سے کارٹ میں شامل ہو گئی۔", "success");

  document.dispatchEvent(new CustomEvent("farwa:cart-updated", {
    detail: { productId: state.product.id }
  }));

  const cartCount = $("#cartCount");
  if (cartCount) {
    const { count } = await db
      .from(TABLES.cart)
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    if (count !== null) cartCount.textContent = String(count);
  }

} catch (error) {
  console.error("Add to cart error:", error);
  notify(error.message || "کارٹ میں شامل نہیں ہو سکی۔", "error");
} finally {
  state.busy = false;
}

}

function updateQuantity(change) {
if (!state.product) return;

const maximum = Math.max(1, Number(state.product.stock || 1));

state.quantity = Math.min(
  maximum,
  Math.max(1, state.quantity + change)
);

const input = $("#productQuantity");
if (input) input.value = String(state.quantity);

setText("#quantityValue", state.quantity);

}

function handleQuantityInput(event) {
const value = Math.floor(Number(event.target.value));

const maximum = Math.max(1, Number(state.product?.stock || 1));

state.quantity = Math.min(
  maximum,
  Math.max(1, Number.isFinite(value) ? value : 1)
);

event.target.value = String(state.quantity);

}

function changeGallery(index) {
if (!state.images[index]) return;

state.activeImage = index;

setImage(
  "#mainProductImage",
  state.images[index],
  state.product?.name || "Product image"
);

setImage(
  "#productImage",
  state.images[index],
  state.product?.name || "Product image"
);

document.querySelectorAll("[data-gallery-index]").forEach(button => {
  button.classList.toggle(
    "active",
    Number(button.dataset.galleryIndex) === index
  );
});

}

function saveRecentlyViewed(id) {
try {
const key = "farwa_world_recently_viewed";
const old = JSON.parse(localStorage.getItem(key) || "[]");
const updated = [id, ...old.filter(item => item !== id)].slice(0, 20);
localStorage.setItem(key, JSON.stringify(updated));
} catch (error) {
console.warn("Recently viewed could not be saved:", error);
}
}

async function loadRelatedProducts(category, currentId) {
if (!category || !state.db) return;

try {
  const { data, error } = await state.db
    .from(TABLES.products)
    .select("id,name,price,currency,image_url")
    .eq("status", "active")
    .eq("category", category)
    .neq("id", currentId)
    .limit(8);

  if (error) throw error;

  const container = $("#relatedProducts");
  if (!container) return;

  container.innerHTML = (data || []).map(item => `
    <a class="fw-related-card"
       href="product-details.html?id=${encodeURIComponent(item.id)}">
      <img src="${escapeHTML(item.image_url || "")}"
           alt="${escapeHTML(item.name)}"
           loading="lazy">
      <strong>${escapeHTML(item.name)}</strong>
      <span>${escapeHTML(money(item.price, item.currency))}</span>
    </a>
  `).join("");

} catch (error) {
  console.warn("Related products unavailable:", error);
}

}

async function toggleWishlist() {
if (!state.product) return;

try {
  const db = state.db || await getClient();
  const { data, error } = await db.auth.getUser();

  if (error) throw error;

  if (!data?.user) {
    notify("Wishlist کے لیے پہلے لاگ اِن کریں۔", "error");
    window.location.href = "auth.html";
    return;
  }

  const key = "farwa_world_wishlist";
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  const id = state.product.id;
  const exists = list.includes(id);

  const updated = exists
    ? list.filter(item => item !== id)
    : [...list, id];

  localStorage.setItem(key, JSON.stringify(updated));

  notify(
    exists ? "Wishlist سے ہٹا دیا گیا۔" : "Wishlist میں شامل ہو گیا۔",
    "success"
  );

  const button = $("#wishlistBtn");
  if (button) {
    button.classList.toggle("active", !exists);
    button.setAttribute("aria-pressed", String(!exists));
  }

} catch (error) {
  console.error("Wishlist error:", error);
  notify("Wishlist اپ ڈیٹ نہیں ہو سکی۔", "error");
}

}

async function shareProduct() {
if (!state.product) return;

const shareData = {
  title: state.product.name,
  text: `Check out ${state.product.name} on Farwa World`,
  url: window.location.href
};

try {
  if (navigator.share) {
    await navigator.share(shareData);
  } else if (navigator.clipboard) {
    await navigator.clipboard.writeText(shareData.url);
    notify("پروڈکٹ لنک کاپی ہو گیا۔", "success");
  } else {
    window.prompt("پروڈکٹ لنک کاپی کریں:", shareData.url);
  }
} catch (error) {
  if (error.name !== "AbortError") {
    notify("لنک شیئر نہیں ہو سکا۔", "error");
  }
}

}

function showError(message) {
const container = $("#productDetails") ||
$("#productContainer") ||
$("#productContent");

if (container) {
  container.innerHTML = `
    <div class="fw-product-error" role="alert">
      <h2>پروڈکٹ دستیاب نہیں</h2>
      <p>${escapeHTML(message)}</p>
      <a href="marketplace.html">Marketplace واپس جائیں</a>
    </div>
  `;
} else {
  notify(message, "error");
}

}

function bindEvents() {
$("#addToCartBtn")?.addEventListener("click", addToCart);

$("#quantityPlus")?.addEventListener("click", () => updateQuantity(1));
$("#quantityMinus")?.addEventListener("click", () => updateQuantity(-1));

$("#productQuantity")?.addEventListener("change", handleQuantityInput);

$("#wishlistBtn")?.addEventListener("click", toggleWishlist);
$("#shareProductBtn")?.addEventListener("click", shareProduct);

$("#productGallery")?.addEventListener("click", event => {
  const button = event.target.closest("[data-gallery-index]");
  if (button) {
    changeGallery(Number(button.dataset.galleryIndex));
  }
});

$("#mainProductImage")?.addEventListener("click", () => {
  if (!state.images.length) return;

  const image = state.images[state.activeImage];
  window.open(image, "_blank", "noopener,noreferrer");
});

}

function start() {
bindEvents();
loadProduct();
}

if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", start);
} else {
start();
}

})();
