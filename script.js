"use strict";

/* =========================================
   FARWA WORLD
   Main Application Controller
   Founder: Faheem Baloch
========================================= */

document.addEventListener("DOMContentLoaded", function () {

    const searchForm = document.getElementById("searchForm");
    const searchInput = document.getElementById("globalSearch");
    const loginButton = document.getElementById("loginButton");
    const languageButton = document.getElementById("languageButton");

    /* =====================================
       INITIALIZE PLATFORM MODULES
    ===================================== */

    if (window.FARWA_UI) {
        window.FARWA_UI.initialize();
    }

    /* =====================================
       SEARCH RESULTS CONTAINER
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

    /* =====================================
       BUILD SEARCHABLE WEBSITE ITEMS
    ===================================== */

    function getSearchableItems() {

        const elements = document.querySelectorAll(
            ".category-card, .feature-section"
        );

        return Array.from(elements).map(function (element) {

            return {
                title: element.querySelector("h2, h3")
                    ?.textContent || "",

                description: element.textContent || "",

                keywords: element.textContent || "",

                id: element.id || "",

                element: element
            };

        });
    }

    /* =====================================
       GLOBAL SEARCH ENGINE
    ===================================== */

    function performSearch(query) {

        const results = createSearchResults();

        results.replaceChildren();

        const searchTerm = String(query || "").trim();

        if (!searchTerm) {

            const message = document.createElement("p");

            message.textContent =
                "Please enter a product, service or category.";

            results.appendChild(message);

            results.scrollIntoView({
                behavior: "smooth"
            });

            return;
        }

        const items = getSearchableItems();

        let matches = [];

        if (window.FARWA_SEARCH) {

            matches = window.FARWA_SEARCH.search(
                searchTerm,
                items
            );

        } else {

            const term = searchTerm.toLowerCase();

            matches = items.filter(function (item) {

                return (
                    item.title.toLowerCase().includes(term) ||
                    item.description.toLowerCase().includes(term)
                );

            });

        }

        const heading = document.createElement("h2");

        heading.textContent = matches.length
            ? "Search Results"
            : "No Matching Results Found";

        heading.className = "search-results-heading";

        results.appendChild(heading);

        if (matches.length === 0) {

            const message = document.createElement("p");

            message.textContent =
                "Try another search term or explore our categories.";

            results.appendChild(message);

        } else {

            const grid = document.createElement("div");

            grid.className = "search-results-grid";

            matches.forEach(function (item) {

                const original = item.element;

                if (!original) return;

                const card = original.cloneNode(true);

                grid.appendChild(card);

            });

            results.appendChild(grid);
        }

        results.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    if (searchForm && searchInput) {

        searchForm.addEventListener("submit", function (event) {

            event.preventDefault();

            performSearch(searchInput.value);

        });

    }

    /* =====================================
       LANGUAGE SELECTOR
    ===================================== */

    const languageNames = {

        en: "English",
        ur: "اردو",
        ar: "العربية",
        fa: "فارسی",
        hi: "हिन्दी",
        es: "Español",
        fr: "Français",
        de: "Deutsch",
        zh: "中文",
        ja: "日本語",
        tr: "Türkçe",
        ru: "Русский",
        pt: "Português",
        bn: "বাংলা",
        id: "Bahasa Indonesia"

    };

    function createLanguageSelector() {

        let selector = document.getElementById(
            "farwaLanguageSelector"
        );

        if (selector) return selector;

        selector = document.createElement("select");

        selector.id = "farwaLanguageSelector";

        selector.setAttribute(
            "aria-label",
            "Select language"
        );

        const supported =
            window.FARWA_CONFIG?.supportedLanguages || ["en"];

        supported.forEach(function (code) {

            const option = document.createElement("option");

            option.value = code;

            option.textContent =
                languageNames[code] || code;

            selector.appendChild(option);

        });

        selector.style.padding = "8px";
        selector.style.margin = "5px";

        if (languageButton) {

            languageButton.insertAdjacentElement(
                "afterend",
                selector
            );

        }

        selector.addEventListener("change", function () {

            if (window.FARWA_LANGUAGE) {

                const success =
                    window.FARWA_LANGUAGE.set(selector.value);

                if (success && window.FARWA_UI) {

                    window.FARWA_UI.success(
                        "Language preference updated."
                    );

                }

            }

        });

        return selector;
    }

    if (languageButton) {

        languageButton.addEventListener("click", function () {

            const selector = createLanguageSelector();

            selector.hidden = !selector.hidden;

            if (!selector.hidden) {
                selector.focus();
            }

        });

    }

    /* =====================================
       RESTORE SAVED LANGUAGE
    ===================================== */

    if (window.FARWA_LANGUAGE) {

        window.FARWA_LANGUAGE.initialize();

        const savedLanguage =
            window.FARWA_LANGUAGE.get();

        const selector = createLanguageSelector();

        selector.value = savedLanguage;

        selector.hidden = true;

    }

    /* =====================================
       LOGIN BUTTON
    ===================================== */

    if (loginButton) {

        loginButton.addEventListener("click", function () {

            if (window.FARWA_UI) {

                window.FARWA_UI.notify(
                    "Account registration and secure login are coming soon."
                );

            } else {

                alert(
                    "Account registration and login are coming soon."
                );

            }

        });

    }

    /* =====================================
       CURRENT YEAR
    ===================================== */

    const copyright = document.querySelector(
        ".main-footer p:last-child"
    );

    if (copyright) {

        copyright.textContent =
            "© " +
            new Date().getFullYear() +
            " Farwa World. All Rights Reserved.";

    }

    /* =====================================
       PLATFORM READY
    ===================================== */

    console.log(
        "Farwa World main application initialized."
    );

});
