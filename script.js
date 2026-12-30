"use strict";

/* =========================================
   FARWA WORLD
   Main JavaScript Engine
   Founder: Faheem Baloch
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const searchForm = document.getElementById("searchForm");
    const searchInput = document.getElementById("globalSearch");
    const loginButton = document.getElementById("loginButton");
    const languageButton = document.getElementById("languageButton");

    /* =====================================
       GLOBAL SEARCH
    ===================================== */

    function createSearchResults() {
        let results = document.getElementById("searchResults");

        if (!results) {
            results = document.createElement("section");
            results.id = "searchResults";
            results.className = "search-results";

            const hero = document.querySelector(".hero");

            if (hero) {
                hero.insertAdjacentElement("afterend", results);
            }
        }

        return results;
    }

    function performSearch(query) {
        const results = createSearchResults();

        const searchTerm = query.trim().toLowerCase();

        results.innerHTML = "";

        if (!searchTerm) {
            results.innerHTML = `
                <div class="search-message">
                    <h2>Enter Something to Search</h2>
                    <p>Please type a product, service or category.</p>
                </div>
            `;
            results.scrollIntoView({ behavior: "smooth" });
            return;
        }

        const searchableItems = [
            ...document.querySelectorAll(".category-card"),
            ...document.querySelectorAll(".feature-section")
        ];

        const matches = searchableItems.filter(item => {
            return item.textContent.toLowerCase().includes(searchTerm);
        });

        if (matches.length === 0) {
            results.innerHTML = `
                <div class="search-message">
                    <h2>No Matching Results Found</h2>
                    <p>
                        This search currently checks the categories
                        available on Farwa World.
                    </p>
                </div>
            `;
        } else {
            const heading = document.createElement("h2");
            heading.textContent = "Search Results";
            heading.className = "search-results-heading";

            const grid = document.createElement("div");
            grid.className = "search-results-grid";

            matches.forEach(item => {
                const clone = item.cloneNode(true);
                grid.appendChild(clone);
            });

            results.appendChild(heading);
            results.appendChild(grid);
        }

        results.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    if (searchForm && searchInput) {
        searchForm.addEventListener("submit", event => {
            event.preventDefault();
            performSearch(searchInput.value);
        });
    }

    /* =====================================
       LOGIN BUTTON
    ===================================== */

    if (loginButton) {
        loginButton.addEventListener("click", () => {
            alert(
                "Farwa World account registration and login " +
                "will be available after the secure account system is connected."
            );
        });
    }

    /* =====================================
       LANGUAGE BUTTON
    ===================================== */

    if (languageButton) {
        languageButton.addEventListener("click", () => {
            alert(
                "Multilingual support is planned for Farwa World. " +
                "The language system will be connected in a future module."
            );
        });
    }

    /* =====================================
       MOBILE NAVIGATION
    ===================================== */

    const navigationLinks = document.querySelectorAll(".main-nav a");

    navigationLinks.forEach(link => {
        link.addEventListener("click", () => {
            const target = link.getAttribute("href");

            if (target && target.startsWith("#")) {
                const section = document.querySelector(target);

                if (section) {
                    section.scrollIntoView({
                        behavior: "smooth"
                    });
                }
            }
        });
    });

    /* =====================================
       CURRENT YEAR
    ===================================== */

    const footer = document.querySelector(".main-footer");

    if (footer) {
        const copyright = footer.querySelector("p:last-child");

        if (copyright) {
            copyright.textContent =
                `© ${new Date().getFullYear()} Farwa World. All Rights Reserved.`;
        }
    }

    /* =====================================
       INITIALIZATION
    ===================================== */

    console.log("Farwa World JavaScript initialized successfully.");

});
