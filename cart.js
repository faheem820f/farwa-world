"use strict";

/* =========================================
FARWA WORLD — CART ENGINE
Supabase Shopping Cart
========================================= */

document.addEventListener("DOMContentLoaded", async function(){

const $ = id => document.getElementById(id);

const cartContainer = $("cartItems");
const subtotalElement = $("subtotal");
const deliveryElement = $("deliveryTotal");
const totalElement = $("grandTotal");
const countElement = $("itemCount");
const checkoutButton = $("checkoutButton");

if(!cartContainer) return;

let db = null;
let currentUser = null;
let cartItems = [];
let busy = false;

const productMap = new Map();

function formatPrice(value,currency){
    const amount = Number(value || 0);
    const code = String(currency || "IQD").toUpperCase();

    try{
        return new Intl.NumberFormat("en-US",{
            style:"currency",
            currency:code,
            maximumFractionDigits:code === "IQD" ? 0 : 2
        }).format(amount);
    }catch(error){
        return amount.toLocaleString("en-US") + " " + code;
    }
}

function createElement(tag,className,text){
    const element = document.createElement(tag);
    if(className) element.className = className;
    if(text !== undefined) element.textContent = text;
    return element;
}

function showStatus(message,isError){
    const status = $("statusMessage");
    if(!status) return;

    status.textContent = message;
    status.className =
        "status-message" + (isError ? " error" : "");
    status.style.display = "block";
}

function hideStatus(){
    const status = $("statusMessage");
    if(status) status.style.display = "none";
}

function showOnly(element){
    [
        $("loadingMessage"),
        $("loginMessage"),
        $("emptyMessage"),
        $("cartLayout")
    ].forEach(item => {
        if(item) item.hidden = true;
    });

    if(element) element.hidden = false;
}

async function getClient(){
    if(!window.FARWA_DB ||
       typeof window.FARWA_DB.getClient !== "function"){
        throw new Error("Database connection is unavailable.");
    }
    return await window.FARWA_DB.getClient();
}

async function getAuthenticatedUser(){
    const result = await db.auth.getSession();
    if(result.error) throw result.error;

    currentUser = result.data?.session?.user || null;
    return currentUser;
}

function safeImage(url){
    if(typeof url !== "string" || !url.trim()) return "";

    try{
        const parsed = new URL(url,window.location.href);
        if(!["http:","https:"].includes(parsed.protocol)) return "";
        return parsed.href;
    }catch(error){
        return "";
    }
}

async function loadCart(){
    if(busy) return;

    busy = true;
    hideStatus();
    showOnly($("loadingMessage"));

    try{
        db = await getClient();

        const user = await getAuthenticatedUser();

        if(!user){
            const loginLink = $("loginLink");
            if(loginLink){
                loginLink.href =
                    "auth.html?return=" +
                    encodeURIComponent("cart.html");
            }
            showOnly($("loginMessage"));
            return;
        }

        const cartResult = await db
            .from("fw_marketplace_cart")
            .select("id,user_id,product_id,quantity,created_at")
            .eq("user_id",user.id)
            .order("created_at",{ascending:false});

        if(cartResult.error) throw cartResult.error;

        cartItems = cartResult.data || [];
        productMap.clear();

        if(cartItems.length === 0){
            showOnly($("emptyMessage"));
            updateTotals();
            return;
        }

        const productIds = [
            ...new Set(cartItems.map(item => item.product_id))
        ];

        const productResult = await db
            .from("fw_marketplace_products")
            .select(`
                id,
                name,
                description,
                price,
                currency,
                stock,
                image_url,
                images,
                delivery_fee,
                category,
                status
            `)
            .in("id",productIds);

        if(productResult.error) throw productResult.error;

        (productResult.data || []).forEach(product => {
            productMap.set(String(product.id),product);
        });

        renderCart();
        showOnly($("cartLayout"));

    }catch(error){
        console.error("Farwa World Cart:",error);
        showOnly($("loadingMessage"));
        showStatus(
            error.message || "Your cart could not be loaded.",
            true
        );
    }finally{
        busy = false;
    }
}

function getProduct(item){
    return productMap.get(String(item.product_id)) || null;
}

function renderCart(){
    cartContainer.innerHTML = "";

    if(!cartItems.length){
        showOnly($("emptyMessage"));
        updateTotals();
        return;
    }

    cartItems.forEach(item => {
        const product = getProduct(item);
        const quantity = Math.max(1,Number(item.quantity || 1));

        const row = createElement("article","cart-item");
        row.dataset.cartId = item.id;

        const image = createElement("img","product-image");
        image.alt = product?.name || "Product image";

        const imageUrl = safeImage(product?.image_url);
        if(imageUrl) image.src = imageUrl;

        image.onerror = function(){
            this.style.visibility = "hidden";
        };

        const details = createElement("div","product-info");

        details.appendChild(createElement(
            "h3","",product?.name || "Unavailable Product"
        ));

        if(product){
            details.appendChild(createElement(
                "p","product-price",
                formatPrice(product.price,product.currency)
            ));

            if(product.category){
                details.appendChild(createElement(
                    "p","product-meta",
                    "Category: " + product.category
                ));
            }

            const stock = Number(product.stock || 0);
            const available =
                product.status === "active" &&
                stock >= quantity &&
                Number(product.price) > 0;

            details.appendChild(createElement(
                "p",
                available ? "product-meta" : "unavailable",
                available
                    ? "Available stock: " + stock
                    : "Unavailable or insufficient stock"
            ));
        }else{
            details.appendChild(createElement(
                "p","unavailable",
                "This product is no longer available."
            ));
        }

        const controls = createElement("div","quantity-controls");

        const decrease = createElement("button","","−");
        decrease.type = "button";
        decrease.disabled = quantity <= 1 || !product;
        decrease.setAttribute("aria-label","Decrease quantity");
        decrease.addEventListener("click",()=>{
            updateQuantity(item,quantity - 1);
        });

        const quantityValue = createElement(
            "span","quantity-value",String(quantity)
        );

        const increase = createElement("button","","+");
        increase.type = "button";
        increase.disabled =
            !product ||
            product.status !== "active" ||
            Number(product.stock || 0) <= quantity;
        increase.setAttribute("aria-label","Increase quantity");
        increase.addEventListener("click",()=>{
            updateQuantity(item,quantity + 1);
        });

        controls.append(decrease,quantityValue,increase);
        details.appendChild(controls);

        const actions = createElement("div","item-actions");

        actions.appendChild(createElement(
            "div","line-total",
            product
                ? formatPrice(
                    Number(product.price || 0) * quantity,
                    product.currency
                )
                : "Unavailable"
        ));

        const remove = createElement(
            "button","remove-button","Remove"
        );
        remove.type = "button";
        remove.addEventListener("click",()=>{
            removeItem(item);
        });

        actions.appendChild(remove);
        row.append(image,details,actions);
        cartContainer.appendChild(row);
    });

    updateTotals();
}

function updateTotals(){
    let subtotal = 0;
    let delivery = 0;
    let quantityCount = 0;
    const currencies = new Set();

    cartItems.forEach(item => {
        const product = getProduct(item);
        if(!product) return;

        const quantity = Number(item.quantity || 1);
        subtotal += Number(product.price || 0) * quantity;
        delivery += Number(product.delivery_fee || 0);
        quantityCount += quantity;

        currencies.add(
            String(product.currency || "IQD").toUpperCase()
        );
    });

    const multipleCurrencies = currencies.size > 1;
    const currency = currencies.size === 1
        ? [...currencies][0]
        : "IQD";

    if(countElement){
        countElement.textContent = String(quantityCount);
    }

    if(multipleCurrencies){
        subtotalElement.textContent = "Multiple currencies";
        deliveryElement.textContent = "Multiple currencies";
        totalElement.textContent = "Multiple currencies";
    }else{
        subtotalElement.textContent =
            formatPrice(subtotal,currency);
        deliveryElement.textContent =
            formatPrice(delivery,currency);
        totalElement.textContent =
            formatPrice(subtotal + delivery,currency);
    }

    const unavailable = cartItems.some(item => {
        const product = getProduct(item);
        return !product ||
            product.status !== "active" ||
            Number(product.stock || 0) <
                Number(item.quantity || 1) ||
            Number(product.price || 0) <= 0;
    });

    const disabled =
        cartItems.length === 0 ||
        unavailable ||
        multipleCurrencies;

    if(checkoutButton){
        checkoutButton.classList.toggle("disabled",disabled);
        checkoutButton.setAttribute(
            "aria-disabled",String(disabled)
        );

        if(disabled){
            checkoutButton.title =
                "Resolve unavailable products or currency differences before checkout.";
        }else{
            checkoutButton.removeAttribute("title");
        }
    }
}

async function updateQuantity(item,newQuantity){
    if(busy) return;

    const quantity = Number(newQuantity);
    const product = getProduct(item);

    if(!product){
        showStatus("This product is unavailable.",true);
        return;
    }

    if(!Number.isInteger(quantity) || quantity < 1){
        showStatus("Please enter a valid quantity.",true);
        return;
    }

    if(quantity > Number(product.stock || 0)){
        showStatus(
            "Requested quantity exceeds available stock.",
            true
        );
        return;
    }

    busy = true;
    hideStatus();

    try{
        const result = await db
            .from("fw_marketplace_cart")
            .update({quantity:quantity})
            .eq("id",item.id)
            .eq("user_id",currentUser.id)
            .select("id");

        if(result.error) throw result.error;

        if(!result.data || result.data.length === 0){
            throw new Error("Cart item could not be updated.");
        }

        item.quantity = quantity;
        renderCart();

        window.dispatchEvent(
            new CustomEvent("farwa:cart-updated")
        );

    }catch(error){
        console.error(error);
        showStatus(
            error.message || "Quantity could not be updated.",
            true
        );
    }finally{
        busy = false;
    }
}

async function removeItem(item){
    if(busy) return;

    if(!window.confirm(
        "Are you sure you want to remove this product from your cart?"
    )) return;

    busy = true;
    hideStatus();

    try{
        const result = await db
            .from("fw_marketplace_cart")
            .delete()
            .eq("id",item.id)
            .eq("user_id",currentUser.id)
            .select("id");

        if(result.error) throw result.error;

        if(!result.data || result.data.length === 0){
            throw new Error("Cart item could not be removed.");
        }

        cartItems = cartItems.filter(
            row => String(row.id) !== String(item.id)
        );

        renderCart();

        if(cartItems.length === 0){
            showOnly($("emptyMessage"));
        }

        window.dispatchEvent(
            new CustomEvent("farwa:cart-updated")
        );

    }catch(error){
        console.error(error);
        showStatus(
            error.message || "Product could not be removed.",
            true
        );
    }finally{
        busy = false;
    }
}

if(checkoutButton){
    checkoutButton.addEventListener("click",function(event){
        if(
            checkoutButton.getAttribute("aria-disabled") === "true"
        ){
            event.preventDefault();
            showStatus(
                "Please resolve unavailable products before checkout.",
                true
            );
        }
    });
}

window.addEventListener("pageshow",function(){
    if(!busy && db) loadCart();
});

if(!window.FARWA_DB){
    showOnly($("loadingMessage"));
    showStatus(
        "Database connection is unavailable. Check Supabase configuration.",
        true
    );
    return;
}

await loadCart();

});
