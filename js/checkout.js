/* =========================================================
FARWA WORLD — SECURE MARKETPLACE CHECKOUT
File: js/checkout.js
Version: 2.0.0

Database RPC:
fw_create_marketplace_order(
p_customer_name,
p_customer_phone,
p_customer_email,
p_country,
p_city,
p_postal_code,
p_delivery_address,
p_delivery_notes
)
========================================================= */

(() => {
"use strict";

const CART_TABLE = "fw_marketplace_cart";
const PRODUCT_TABLE = "fw_marketplace_products";

const $ = selector => document.querySelector(selector);

let db = null;
let cartItems = [];
let submitting = false;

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
try {
return new Intl.NumberFormat(undefined, {
style: "currency",
currency: currency || "USD",
maximumFractionDigits: 2
}).format(Number(value || 0));
} catch {
return "${currency} ${Number(value || 0).toFixed(2)}";
}
}

function setText(selector, value) {
const element = $(selector);
if (element) element.textContent = value ?? "";
}

function showMessage(message, type = "error") {
let box = $("#checkoutMessage");

if (!box) {
  box = document.createElement("div");
  box.id = "checkoutMessage";
  box.setAttribute("role", "alert");

  const form = $("#checkoutForm");
  if (form) form.prepend(box);
  else document.body.prepend(box);
}

box.textContent = message;
box.style.cssText = `
  display:block;
  padding:13px 15px;
  margin:12px 0;
  border-radius:10px;
  font-size:14px;
  background:${type === "success" ? "#e8f7ef" : "#fff0f0"};
  color:${type === "success" ? "#21865b" : "#c43d3d"};
`;

box.scrollIntoView({ behavior: "smooth", block: "center" });

}

function hideMessage() {
const box = $("#checkoutMessage");
if (box) box.style.display = "none";
}

function fieldValue(id) {
return $("#${id}")?.value?.trim() || "";
}

function calculateTotals() {
const products = cartItems.filter(row =>
row.product && row.product.status === "active"
);

const subtotal = products.reduce((sum, row) =>
  sum + Number(row.product.price || 0) * Number(row.quantity || 0), 0
);

const delivery = products.reduce((sum, row) =>
  sum + Number(row.product.delivery_fee || 0), 0
);

const currencies = [
  ...new Set(products.map(row => row.product.currency || "USD"))
];

return {
  products,
  subtotal,
  delivery,
  total: subtotal + delivery,
  currency: currencies[0] || "USD",
  mixedCurrencies: currencies.length > 1
};

}

async function loadCheckout() {
const loading = $("#cartItems");

if (loading) loading.textContent = "Loading your order...";

try {
  db = await getClient();

  const { data: authData, error: authError } =
    await db.auth.getUser();

  if (authError) throw authError;

  const user = authData?.user;

  if (!user) {
    showMessage("Checkout کے لیے پہلے اپنے اکاؤنٹ میں لاگ اِن کریں۔");
    setTimeout(() => {
      window.location.href =
        "auth.html?redirect=" + encodeURIComponent("checkout.html");
    }, 1200);
    return;
  }

  if ($("#email") && !$("#email").value) {
    $("#email").value = user.email || "";
  }

  const { data: rows, error: cartError } = await db
    .from(CART_TABLE)
    .select("id,product_id,quantity,user_id")
    .eq("user_id", user.id);

  if (cartError) throw cartError;

  if (!rows || rows.length === 0) {
    cartItems = [];
    renderEmptyCart();
    return;
  }

  const productIds = [...new Set(rows.map(row => row.product_id))];

  const { data: products, error: productError } = await db
    .from(PRODUCT_TABLE)
    .select("id,name,price,currency,image_url,stock,status,delivery_fee")
    .in("id", productIds);

  if (productError) throw productError;

  const productMap = new Map(
    (products || []).map(product => [product.id, product])
  );

  cartItems = rows.map(row => ({
    ...row,
    product: productMap.get(row.product_id) || null
  }));

  renderOrderSummary();

} catch (error) {
  console.error("Checkout load error:", error);
  showMessage(error.message || "Checkout لوڈ نہیں ہو سکا۔");
  if (loading) loading.textContent = "Order information unavailable.";
}

}

function renderEmptyCart() {
const container = $("#cartItems");

if (container) {
  container.innerHTML = `
    <div class="checkout-empty">
      <h3>Your cart is empty</h3>
      <p>Checkout کے لیے پہلے Marketplace سے پروڈکٹس منتخب کریں۔</p>
      <a href="marketplace.html">Explore Marketplace</a>
    </div>
  `;
}

const button = $("#confirmBtn");
if (button) button.disabled = true;

const form = $("#checkoutForm");
if (form) {
  form.querySelectorAll("input, select, textarea, button")
    .forEach(element => {
      if (element.id !== "confirmBtn") element.disabled = true;
    });
}

}

function renderOrderSummary() {
const container = $("#cartItems");
if (!container) return;

const totals = calculateTotals();

container.innerHTML = cartItems.map(row => {
  const product = row.product;

  if (!product || product.status !== "active") {
    return `
      <div class="checkout-item">
        <strong>Unavailable product</strong>
        <p>This product is no longer available.</p>
      </div>
    `;
  }

  const quantity = Number(row.quantity || 1);

  return `
    <div class="checkout-item">
      <div class="checkout-item-info">
        <strong>${escapeHTML(product.name)}</strong>
        <span>Quantity: ${quantity}</span>
      </div>
      <strong>
        ${escapeHTML(money(
          Number(product.price) * quantity,
          product.currency
        ))}
      </strong>
    </div>
  `;
}).join("");

setText("#subtotal", money(totals.subtotal, totals.currency));
setText("#shipping", money(totals.delivery, totals.currency));
setText("#grandTotal", money(totals.total, totals.currency));

const invalidProduct = cartItems.some(row =>
  !row.product ||
  row.product.status !== "active" ||
  Number(row.product.stock || 0) < Number(row.quantity || 0)
);

const button = $("#confirmBtn");

if (button) {
  button.disabled =
    cartItems.length === 0 ||
    invalidProduct ||
    totals.mixedCurrencies;
}

if (totals.mixedCurrencies) {
  showMessage("مختلف کرنسی والی اشیاء ایک آرڈر میں شامل نہیں ہو سکتیں۔");
} else if (invalidProduct) {
  showMessage("کسی پروڈکٹ کا اسٹاک یا دستیابی تبدیل ہو چکی ہے۔ کارٹ دوبارہ چیک کریں۔");
}

}

function validateForm() {
const firstName = fieldValue("firstName");
const lastName = fieldValue("lastName");
const phone = fieldValue("phone");
const country = fieldValue("country");
const city = fieldValue("city");
const address = fieldValue("address");
const email = fieldValue("email");
const terms = $("#terms");

if (!firstName || !lastName) {
  throw new Error("براہِ کرم اپنا پورا نام درج کریں۔");
}

if (!phone || phone.replace(/\D/g, "").length < 7) {
  throw new Error("درست فون نمبر درج کریں۔");
}

if (!country) {
  throw new Error("ملک منتخب کریں۔");
}

if (!city) {
  throw new Error("شہر درج کریں۔");
}

if (!address || address.length < 5) {
  throw new Error("مکمل ڈیلیوری ایڈریس درج کریں۔");
}

if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("درست ای میل ایڈریس درج کریں۔");
}

if (terms && !terms.checked) {
  throw new Error("آگے بڑھنے کے لیے شرائط قبول کریں۔");
}

const totals = calculateTotals();

if (!cartItems.length || !totals.products.length) {
  throw new Error("آپ کا کارٹ خالی ہے یا پروڈکٹس دستیاب نہیں۔");
}

if (totals.mixedCurrencies) {
  throw new Error("ایک آرڈر میں مختلف کرنسیاں شامل نہیں ہو سکتیں۔");
}

const invalidStock = totals.products.some(row =>
  Number(row.quantity) > Number(row.product.stock || 0)
);

if (invalidStock) {
  throw new Error("کسی پروڈکٹ کی مطلوبہ مقدار دستیاب نہیں۔");
}

return {
  customerName: `${firstName} ${lastName}`.trim(),
  phone,
  email,
  country,
  city,
  postal: fieldValue("postal"),
  address,
  notes: fieldValue("instructions")
};

}

function getOrderReference(result) {
if (!result) return "Created";

if (typeof result === "string") return result;

return (
  result.order_number ||
  result.order_id ||
  result.id ||
  result.order?.order_number ||
  result.order?.id ||
  "Created"
);

}

function showSuccess(result) {
const orderReference = getOrderReference(result);

const form = $("#checkoutForm");
const success = $("#success");

if (form) form.hidden = true;
if (success) success.hidden = false;

setText("#orderId", orderReference);
setText(
  "#successDetails",
  "آپ کا آرڈر کامیابی سے موصول ہو گیا ہے۔ آرڈر کی تصدیق اور ادائیگی کی تفصیلات دستیاب ہونے پر آپ کو آگاہ کیا جائے گا۔"
);

window.scrollTo({ top: 0, behavior: "smooth" });

}

async function submitOrder(event) {
event.preventDefault();

if (submitting) return;

hideMessage();

const button = $("#confirmBtn");

try {
  const customer = validateForm();

  submitting = true;

  if (button) {
    button.disabled = true;
    button.textContent = "Placing Order...";
  }

  const { data: authData, error: authError } =
    await db.auth.getUser();

  if (authError) throw authError;

  if (!authData?.user) {
    throw new Error("آپ کا سیشن ختم ہو چکا ہے۔ دوبارہ لاگ اِن کریں۔");
  }

  /*
   * The database function validates the cart, product prices,
   * stock, currency and order totals on the server.
   * Never trust frontend totals as the final order amount.
   */

  const { data: result, error: orderError } = await db.rpc(
    "fw_create_marketplace_order",
    {
      p_customer_name: customer.customerName,
      p_customer_phone: customer.phone,
      p_customer_email: customer.email || null,
      p_country: customer.country,
      p_city: customer.city,
      p_postal_code: customer.postal || null,
      p_delivery_address: customer.address,
      p_delivery_notes: customer.notes || null
    }
  );

  if (orderError) throw orderError;

  if (!result) {
    throw new Error("آرڈر کی تصدیق نہیں ہو سکی۔");
  }

  showSuccess(result);

} catch (error) {
  console.error("Order submission error:", error);

  showMessage(
    error.message || "آرڈر مکمل نہیں ہو سکا۔ دوبارہ کوشش کریں۔"
  );

  if (button) {
    button.disabled = false;
    button.textContent = "Confirm Order";
  }

} finally {
  submitting = false;
}

}

function bindEvents() {
const form = $("#checkoutForm");

if (form) {
  form.addEventListener("submit", submitOrder);
}

const button = $("#confirmBtn");

if (button && !form) {
  button.addEventListener("click", submitOrder);
}

}

async function start() {
bindEvents();
await loadCheckout();
}

if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", start);
} else {
start();
}

})();
