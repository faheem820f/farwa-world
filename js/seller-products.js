/* =====================================================
   FARWA WORLD — SELLER PRODUCTS
   Seller's own product management
===================================================== */

(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);

    let client = null;
    let currentUser = null;
    let allProducts = [];

    const elements = {
        loading: $("loadingState"),
        login: $("loginState"),
        error: $("errorState"),
        errorText: $("errorText"),
        retry: $("retryButton"),
        section: $("productsSection"),
        empty: $("emptyState"),
        list: $("productsList"),
        search: $("productSearch"),
        filter: $("statusFilter"),
        total: $("totalProducts"),
        active: $("activeProducts"),
        draft: $("draftProducts")
    };

    function showOnly(element) {
        [
            elements.loading,
            elements.login,
            elements.error,
            elements.section,
            elements.empty
        ].forEach((item) => {
            if (item) item.classList.add("hidden");
        });

        if (element) element.classList.remove("hidden");
    }

    function showError(message) {
        if (elements.errorText) {
            elements.errorText.textContent = message;
        }

        showOnly(elements.error);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatPrice(price, currency) {
        const amount = Number(price || 0);

        try {
            return new Intl.NumberFormat(undefined, {
                style: "currency",
                currency: currency || "USD",
                maximumFractionDigits: 2
            }).format(amount);
        } catch {
            return `${amount.toFixed(2)} ${currency || "USD"}`;
        }
    }

    function getStatusLabel(status) {
        const labels = {
            active: "Active",
            draft: "Draft",
            pending: "Pending",
            rejected: "Rejected",
            inactive: "Inactive"
        };

        return labels[String(status || "").toLowerCase()] || "Unknown";
    }

    function updateSummary() {
        if (elements.total) {
            elements.total.textContent = allProducts.length;
        }

        if (elements.active) {
            elements.active.textContent = allProducts.filter(
                product => product.status === "active"
            ).length;
        }

        if (elements.draft) {
            elements.draft.textContent = allProducts.filter(
                product => product.status === "draft"
            ).length;
        }
    }

    function createProductCard(product) {
        const card = document.createElement("article");
        card.className = "product-card";

        const image = document.createElement("img");
        image.className = "product-image";
        image.alt = product.name || "Product image";
        image.loading = "lazy";

        image.src = product.image_url || "";
        image.onerror = function () {
            this.onerror = null;
            this.src = "favicon.svg";
        };

        const info = document.createElement("div");
        info.className = "product-info";

        const title = document.createElement("h3");
        title.textContent = product.name || "Unnamed Product";

        const category = document.createElement("p");
        category.textContent = `Category: ${product.category || "Not specified"}`;

        const stock = document.createElement("p");
        stock.textContent = `Stock: ${Number(product.stock || 0)}`;

        const price = document.createElement("p");
        price.className = "product-price";
        price.textContent = formatPrice(product.price, product.currency);

        const status = document.createElement("span");
        status.className = "status";

        const normalizedStatus = String(product.status || "").toLowerCase();

        if (normalizedStatus === "active") {
            status.classList.add("active");
        } else if (normalizedStatus === "rejected") {
            status.classList.add("rejected");
        }

        status.textContent = getStatusLabel(product.status);

        info.append(title, category, stock, price, status);

        const actions = document.createElement("div");
        actions.className = "product-actions";

        const viewButton = document.createElement("button");
        viewButton.type = "button";
        viewButton.className = "action-button";
        viewButton.textContent = "View Details";

        viewButton.addEventListener("click", () => {
            showProductDetails(product);
        });

        actions.appendChild(viewButton);

        card.append(image, info, actions);

        return card;
    }

    function showProductDetails(product) {
        const details = [
            `Product: ${product.name || "Unnamed"}`,
            `Category: ${product.category || "Not specified"}`,
            `Price: ${formatPrice(product.price, product.currency)}`,
            `Stock: ${Number(product.stock || 0)}`,
            `Status: ${getStatusLabel(product.status)}`,
            `Description: ${product.description || "No description"}`
        ];

        alert(details.join("\n\n"));
    }

    function renderProducts() {
        if (!elements.list) return;

        const searchText = (elements.search?.value || "")
            .trim()
            .toLowerCase();

        const selectedStatus = elements.filter?.value || "all";

        const filteredProducts = allProducts.filter((product) => {
            const matchesSearch =
                String(product.name || "").toLowerCase().includes(searchText) ||
                String(product.category || "").toLowerCase().includes(searchText) ||
                String(product.brand || "").toLowerCase().includes(searchText);

            const matchesStatus =
                selectedStatus === "all" ||
                String(product.status || "").toLowerCase() === selectedStatus;

            return matchesSearch && matchesStatus;
        });

        elements.list.replaceChildren();

        if (filteredProducts.length === 0) {
            const message = document.createElement("div");
            message.className = "empty-state";

            const heading = document.createElement("h2");
            heading.textContent = allProducts.length
                ? "No Matching Products"
                : "No Products Yet";

            const paragraph = document.createElement("p");
            paragraph.textContent = allProducts.length
                ? "Try changing your search or status filter."
                : "Add your first product to your store.";

            message.append(heading, paragraph);

            if (allProducts.length === 0) {
                const link = document.createElement("a");
                link.href = "add-product.html";
                link.textContent = "Add Your First Product";
                message.appendChild(link);
            }

            elements.list.appendChild(message);
            return;
        }

        filteredProducts.forEach((product) => {
            elements.list.appendChild(createProductCard(product));
        });
    }

    async function loadProducts() {
        showOnly(elements.loading);

        try {
            if (!window.FARWA_DB ||
                typeof window.FARWA_DB.getClient !== "function") {
                throw new Error("Supabase client is not configured correctly.");
            }

            client = window.FARWA_DB.getClient();

            const { data: authData, error: authError } =
                await client.auth.getUser();

            if (authError) throw authError;

            currentUser = authData?.user;

            if (!currentUser) {
                showOnly(elements.login);
                return;
            }

            const { data, error } = await client
                .from("fw_marketplace_products")
                .select("*")
                .eq("seller_id", currentUser.id)
                .order("created_at", { ascending: false });

            if (error) throw error;

            allProducts = Array.isArray(data) ? data : [];

            updateSummary();

            if (allProducts.length === 0) {
                showOnly(elements.empty);
                return;
            }

            showOnly(elements.section);
            renderProducts();

        } catch (error) {
            console.error("Farwa World Seller Products Error:", error);

            showError(
                error.message ||
                "Could not load your products. Please try again."
            );
        }
    }

    function initialize() {
        elements.search?.addEventListener("input", renderProducts);
        elements.filter?.addEventListener("change", renderProducts);
        elements.retry?.addEventListener("click", loadProducts);

        loadProducts();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }

})();
