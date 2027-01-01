/* =========================================
FARWA WORLD — MARKETPLACE ENGINE
========================================= */

document.addEventListener("DOMContentLoaded", () => {
const productGrid = document.getElementById("productGrid");

if (!productGrid) return;

let allProducts = [];

async function loadProducts() {
    try {
        productGrid.innerHTML = "<p>Loading products...</p>";

        const response = await fetch("data/products.json");

        if (!response.ok) {
            throw new Error("Products file could not be loaded.");
        }

        const products = await response.json();

        allProducts = Array.isArray(products)
            ? products
            : products.products || [];

        renderProducts(allProducts);

    } catch (error) {
        console.error("Marketplace error:", error);

        productGrid.innerHTML =
            "<p>Products are currently unavailable. Please try again later.</p>";
    }
}

function renderProducts(products) {
    productGrid.innerHTML = "";

    if (!products.length) {
        productGrid.innerHTML = "<p>No products available yet.</p>";
        return;
    }

    products.forEach(product => {
        const card = document.createElement("article");
        card.className = "product-card";

        const image = document.createElement("img");
        image.src = product.image || "assets/product-placeholder.png";
        image.alt = product.name || "Farwa World product";
        image.loading = "lazy";

        image.onerror = () => {
            image.style.display = "none";
        };

        const title = document.createElement("h3");
        title.textContent = product.name || "Unnamed Product";

        const category = document.createElement("p");
        category.textContent = product.category || "General";

        const price = document.createElement("p");
        price.className = "product-price";
        price.textContent = product.price
            ? product.currency
                ? `${product.currency} ${product.price}`
                : `${product.price}`
            : "Contact Seller";

        const button = document.createElement("a");
        button.className = "btn";
        button.textContent = "View Details";

        const params = new URLSearchParams({
            name: product.name || "",
            category: product.category || "",
            image: product.image || "",
            price: product.price || "",
            seller: product.seller || ""
        });

        button.href = `product-details.html?${params.toString()}`;

        card.append(image, title, category, price, button);
        productGrid.appendChild(card);
    });
}

const searchForm = document.getElementById("globalSearch");
const searchInput = document.getElementById("searchInput");

if (searchForm && searchInput) {
    searchForm.addEventListener("submit", event => {
        event.preventDefault();

        const query = searchInput.value.trim().toLowerCase();

        const filtered = allProducts.filter(product => {
            const name = (product.name || "").toLowerCase();
            const category = (product.category || "").toLowerCase();

            return name.includes(query) || category.includes(query);
        });

        renderProducts(filtered);

        document.getElementById("marketplace")
            ?.scrollIntoView({ behavior: "smooth" });
    });
}

loadProducts();

});
