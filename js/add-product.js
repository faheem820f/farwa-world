/* =========================================
   FARWA WORLD
   ADD PRODUCT ENGINE
   Supabase Marketplace Integration
========================================= */

"use strict";

(function () {

    const $ = id => document.getElementById(id);

    let client = null;
    let currentUser = null;
    let sellerProfile = null;
    let submitting = false;

    const loadingState = $("loadingState");
    const loginState = $("loginState");
    const errorState = $("errorState");
    const sellerState = $("sellerState");
    const formSection = $("formSection");
    const successState = $("successState");

    const form = $("productForm");
    const message = $("message");
    const submitButton = $("submitButton");

    function showOnly(target) {
        [
            loadingState,
            loginState,
            errorState,
            sellerState,
            formSection,
            successState
        ].forEach(section => {
            if (section) section.hidden = true;
        });

        if (target) target.hidden = false;
    }

    function showMessage(text, type) {
        message.textContent = text;
        message.className = "message " + type;
    }

    async function getClient() {

        if (
            !window.FARWA_DB ||
            typeof window.FARWA_DB.getClient !== "function"
        ) {
            throw new Error(
                "Supabase connection is unavailable."
            );
        }

        return await window.FARWA_DB.getClient();
    }

    async function checkAccount() {

        showOnly(loadingState);

        try {

            client = await getClient();

            const authResult = await client.auth.getUser();

            if (authResult.error) {
                throw authResult.error;
            }

            currentUser = authResult.data.user;

            if (!currentUser) {
                showOnly(loginState);
                return;
            }

            const sellerResult = await client
                .from("fw_marketplace_sellers")
                .select("id, store_name")
                .eq("id", currentUser.id)
                .maybeSingle();

            if (sellerResult.error) {
                throw sellerResult.error;
            }

            if (!sellerResult.data) {
                showOnly(sellerState);
                return;
            }

            sellerProfile = sellerResult.data;

            $("storeName").value =
                sellerProfile.store_name || "My Store";

            showOnly(formSection);

        } catch (error) {

            console.error("Seller verification:", error);

            $("errorText").textContent =
                error.message ||
                "Unable to verify your seller account.";

            showOnly(errorState);
        }
    }

    // Retry account verification
    $("retryButton").addEventListener(
        "click",
        checkAccount
    );

    // Price preview
    function updatePricePreview() {

        const price = Number($("price").value || 0);
        const oldPrice = Number($("oldPrice").value || 0);
        const currency = $("currency").value;

        $("pricePreview").textContent =
            currency + " " +
            price.toLocaleString(undefined, {
                maximumFractionDigits: 2
            });

        if (oldPrice > price && price > 0) {

            const discount = Math.round(
                ((oldPrice - price) / oldPrice) * 100
            );

            $("discountPreview").textContent =
                discount + "% discount compared with the old price.";

        } else {

            $("discountPreview").textContent = "";
        }
    }

    ["price", "oldPrice", "currency"].forEach(id => {

        $(id).addEventListener(
            "input",
            updatePricePreview
        );

        $(id).addEventListener(
            "change",
            updatePricePreview
        );
    });

    // Validate image URL
    function validImageUrl(value) {

        try {

            const url = new URL(value);

            return (
                url.protocol === "https:" ||
                url.protocol === "http:"
            );

        } catch (_) {

            return false;
        }
    }

    // Main image preview
    $("imageUrl").addEventListener("input", function () {

        const url = this.value.trim();
        const preview = $("imagePreview");

        preview.style.display = "none";
        preview.removeAttribute("src");

        if (!url || !validImageUrl(url)) return;

        preview.onload = function () {
            preview.style.display = "block";
        };

        preview.onerror = function () {
            preview.style.display = "none";
        };

        preview.src = url;
    });

    // Collect additional image URLs
    function getAdditionalImages() {

        const lines = $("extraImages")
            .value
            .split(/\r?\n/)
            .map(value => value.trim())
            .filter(Boolean);

        if (lines.length > 10) {
            throw new Error(
                "You can add a maximum of 10 additional images."
            );
        }

        for (const url of lines) {

            if (!validImageUrl(url)) {
                throw new Error(
                    "One of the additional image URLs is invalid."
                );
            }
        }

        return lines;
    }

    // Validate and prepare product
    function prepareProduct() {

        const name = $("productName").value.trim();
        const category = $("category").value.trim();
        const description = $("description").value.trim();

        const brand = $("brand").value.trim();
        const price = Number($("price").value);
        const oldPriceValue = $("oldPrice").value.trim();

        const oldPrice = oldPriceValue
            ? Number(oldPriceValue)
            : null;

        const currency = $("currency").value;
        const stock = Number($("stock").value);
        const deliveryFee = Number(
            $("deliveryFee").value || 0
        );

        const country = $("country").value.trim();

        const imageUrl = $("imageUrl").value.trim();

        if (!name || !category || !description) {
            throw new Error(
                "Please complete all required product information."
            );
        }

        if (
            !Number.isFinite(price) ||
            price <= 0
        ) {
            throw new Error(
                "Enter a valid selling price."
            );
        }

        if (
            oldPrice !== null &&
            (
                !Number.isFinite(oldPrice) ||
                oldPrice < 0 ||
                oldPrice <= price
            )
        ) {
            throw new Error(
                "Old price must be greater than selling price."
            );
        }

        if (
            !Number.isInteger(stock) ||
            stock < 0
        ) {
            throw new Error(
                "Enter a valid whole-number stock quantity."
            );
        }

        if (
            !Number.isFinite(deliveryFee) ||
            deliveryFee < 0
        ) {
            throw new Error(
                "Enter a valid delivery fee."
            );
        }

        if (
            imageUrl &&
            !validImageUrl(imageUrl)
        ) {
            throw new Error(
                "Main product image URL is invalid."
            );
        }

        const additionalImages = getAdditionalImages();

        const images = [
            ...(imageUrl ? [imageUrl] : []),
            ...additionalImages
        ];

        return {

            seller_id: currentUser.id,

            name: name,

            description: description,

            category: category,

            price: price,

            currency: currency,

            old_price: oldPrice,

            stock: stock,

            image_url: imageUrl || null,

            images: images,

            brand: brand || null,

            country: country || null,

            delivery_fee: deliveryFee,

            // New products remain drafts.
            status: "draft"
        };
    }

    // Save product to Supabase
    form.addEventListener("submit", async function (event) {

        event.preventDefault();

        if (submitting) return;

        if (!form.reportValidity()) return;

        if (!currentUser || !sellerProfile) {

            showMessage(
                "Seller account verification is required.",
                "error"
            );

            return;
        }

        submitting = true;

        submitButton.disabled = true;
        submitButton.textContent = "Saving Product...";

        try {

            const product = prepareProduct();

            const result = await client
                .from("fw_marketplace_products")
                .insert(product)
                .select("id, name, status")
                .single();

            if (result.error) {
                throw result.error;
            }

            console.log(
                "Farwa World product draft saved:",
                result.data.id
            );

            showOnly(successState);

        } catch (error) {

            console.error(
                "Farwa World Add Product Error:",
                error
            );

            showMessage(
                error.message ||
                "Product could not be saved. Please try again.",
                "error"
            );

        } finally {

            submitting = false;

            submitButton.disabled = false;

            submitButton.textContent =
                "Save Product Draft";
        }
    });

    // Reset form
    form.addEventListener("reset", function () {

        setTimeout(function () {

            $("imagePreview").style.display = "none";

            $("imagePreview").removeAttribute("src");

            updatePricePreview();

            message.textContent = "";
            message.className = "message";

        }, 0);
    });

    // Initialize
    updatePricePreview();

    checkAccount();

})();
