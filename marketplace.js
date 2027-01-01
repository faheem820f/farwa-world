/* ==========================================
FARWA WORLD - MARKETPLACE ENGINE
Version: 1.0.0
========================================== */

document.addEventListener("DOMContentLoaded", () => {
const productContainer =
document.querySelector("#productGrid") ||
document.querySelector(".product-grid") ||
document.querySelector("#productsGrid");

const searchInput =
    document.querySelector("#marketplaceSearch") ||
    document.querySelector("#productSearch");

const categoryFilter =
    document.querySelector("#categoryFilter");

const sortFilter =
    document.querySelector("#sortFilter");

if (!productContainer) {
    console.warn("Farwa World: Product container not found.");
    return;
}

let products = [];

async function loadProducts() {
    try {
        const response = await fetch("data/products.json");

        if (!response.ok) {
            throw new Error("Products data could not be loaded.");
        }

        const data = await response.json();
        products = Array.isArray(data.products) ? data.products : [];

        renderProducts(products);
    } catch (error) {
        console.error("Marketplace error:", error);

        productContainer.innerHTML =
            "<p>Products are temporarily unavailable.</p>";
    }
}

function renderProducts(items) {
    if (!items.length) {
        productContainer.innerHTML =
            "<p>No products found.</p>";
        return;
    }

    productContainer.innerHTML = items.map(product => {
        const name = escapeHTML(product.name || "Product");
        const category = escapeHTML(product.category || "General");
        const description = escapeHTML(product.description || "");
        const seller = escapeHTML(product.sellerName || "Seller");
        const price = product.price == null
            ? "Price not provided"
            : `${escapeHTML(product.currency || "USD")} ${Number(product.price).toLocaleString()}`;

        const image = product.image
            ? escapeHTML(product.image)
            : "";

        return `
            <article class="product-card">
                <a class="product-card-link"
                   href="product-details.html?id=${encodeURIComponent(product.id || "")}&name=${encodeURIComponent(product.name || "")}&category=${encodeURIComponent(product.category || "")}&image=${encodeURIComponent(product.image || "")}&price=${encodeURIComponent(product.price ?? "")}&seller=${encodeURIComponent(product.sellerName || "")}">

                    <div class="product-image">
                        ${image
                            ? `<img src="${image}" alt="${name}" loading="lazy">`
                            : `<div class="product-placeholder">🌍</div>`
                        }
                    </div>

                    <div class="product-info">
                        <h3>${name}</h3>
                        <p>${description}</p>
                        <span class="product-category">${category}</span>
                        <strong>${price}</strong>
                        <small>${seller}</small>
                    </div>
                </a>
            </article>
        `;
    }).join("");
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function filterProducts() {
    let filtered = [...products];

    const searchTerm = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    const category = categoryFilter
        ? categoryFilter.value
        : "";

    if (searchTerm) {
        filtered = filtered.filter(product =>
            `${product.name || ""} ${product.category || ""} ${product.description || ""}`
                .toLowerCase()
                .includes(searchTerm)
        );
    }

    if (category) {
        filtered = filtered.filter(product =>
            product.category === category
        );
    }

    const sort = sortFilter ? sortFilter.value : "";

    if (sort === "name-asc") {
        filtered.sort((a, b) =>
            (a.name || "").localeCompare(b.name || "")
        );
    }

    if (sort === "name-desc") {
        filtered.sort((a, b) =>
            (b.name || "").localeCompare(a.name || "")
        );
    }

    renderProducts(filtered);
}

if (searchInput) {
    searchInput.addEventListener("input", filterProducts);
}

if (categoryFilter) {
    categoryFilter.addEventListener("change", filterProducts);
}

if (sortFilter) {
    sortFilter.addEventListener("change", filterProducts);
}

loadProducts();

});
