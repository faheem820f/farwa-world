/* =====================================================
   FARWA WORLD — SELLER REGISTRATION
   Creates a seller profile for the authenticated user.
===================================================== */

(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);

    let client = null;
    let currentUser = null;

    const loadingState = $("loadingState");
    const loginState = $("loginState");
    const existingSellerState = $("existingSellerState");
    const formSection = $("formSection");
    const successState = $("successState");

    const form = $("sellerRegisterForm");
    const submitButton = $("submitButton");
    const message = $("message");

    function showState(state) {
        [
            loadingState,
            loginState,
            existingSellerState,
            formSection,
            successState
        ].forEach((element) => {
            if (element) element.classList.add("hidden");
        });

        if (state) state.classList.remove("hidden");
    }

    function showMessage(text, type) {
        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;
    }

    function hideMessage() {
        if (!message) return;

        message.textContent = "";
        message.className = "message";
    }

    function getFormValue(id) {
        return ($(id)?.value || "").trim();
    }

    async function initialize() {
        showState(loadingState);

        try {
            if (
                !window.FARWA_DB ||
                typeof window.FARWA_DB.getClient !== "function"
            ) {
                throw new Error(
                    "Database connection is not configured correctly."
                );
            }

            client = window.FARWA_DB.getClient();

            const { data: authData, error: authError } =
                await client.auth.getUser();

            if (authError) throw authError;

            currentUser = authData?.user;

            if (!currentUser) {
                showState(loginState);
                return;
            }

            const { data: seller, error: sellerError } = await client
                .from("fw_marketplace_sellers")
                .select("id, store_name")
                .eq("id", currentUser.id)
                .maybeSingle();

            if (sellerError) throw sellerError;

            if (seller) {
                showState(existingSellerState);
                return;
            }

            showState(formSection);

            // Pre-fill the display name if available.
            const displayName = $("displayName");

            if (displayName) {
                displayName.value =
                    currentUser.user_metadata?.full_name ||
                    currentUser.user_metadata?.name ||
                    "";
            }

        } catch (error) {
            console.error(
                "Farwa World Seller Registration Error:",
                error
            );

            showState(formSection);

            showMessage(
                error.message ||
                "Unable to check your seller account. Please refresh the page.",
                "error"
            );
        }
    }

    async function registerSeller(event) {
        event.preventDefault();

        hideMessage();

        if (!currentUser || !client) {
            showMessage(
                "Please sign in before registering your store.",
                "error"
            );
            return;
        }

        const storeName = getFormValue("storeName");
        const displayName = getFormValue("displayName");
        const country = getFormValue("country");
        const phone = getFormValue("phone");
        const description = getFormValue("description");
        const avatarUrl = getFormValue("avatarUrl");

        if (storeName.length < 2) {
            showMessage(
                "Please enter a valid store name.",
                "error"
            );
            return;
        }

        if (!country) {
            showMessage(
                "Please enter your country.",
                "error"
            );
            return;
        }

        if (!$("terms")?.checked) {
            showMessage(
                "Please accept the seller policies before continuing.",
                "error"
            );
            return;
        }

        if (avatarUrl) {
            try {
                const parsedUrl = new URL(avatarUrl);

                if (!["http:", "https:"].includes(parsedUrl.protocol)) {
                    throw new Error("Invalid image URL");
                }
            } catch {
                showMessage(
                    "Please enter a valid store logo URL.",
                    "error"
                );
                return;
            }
        }

        submitButton.disabled = true;
        submitButton.textContent = "Registering Store...";

        try {
            const sellerData = {
                id: currentUser.id,
                store_name: storeName,
                display_name: displayName || null,
                description: description || null,
                avatar_url: avatarUrl || null,
                country: country,
                phone: phone || null,
                updated_at: new Date().toISOString()
            };

            const { error } = await client
                .from("fw_marketplace_sellers")
                .insert(sellerData);

            if (error) {
                // Another registration may already have created this profile.
                if (error.code === "23505") {
                    showState(existingSellerState);
                    return;
                }

                throw error;
            }

            showState(successState);

        } catch (error) {
            console.error(
                "Farwa World Seller Registration Submit Error:",
                error
            );

            showMessage(
                error.message ||
                "Your store could not be registered. Please try again.",
                "error"
            );

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Register My Store";
        }
    }

    function start() {
        if (form) {
            form.addEventListener("submit", registerSeller);
        }

        initialize();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }

})();
