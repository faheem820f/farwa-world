/* =========================================
   FARWA WORLD - SEARCH ENGINE
   Global Website Search Foundation
========================================= */

(function () {
    "use strict";

    /* =====================================
       NORMALIZE SEARCH TEXT
    ===================================== */

    function normalize(value) {

        return String(value ?? "")
            .normalize("NFKC")
            .toLowerCase()
            .trim();

    }

    /* =====================================
       GET SEARCHABLE TEXT
    ===================================== */

    function getSearchText(item) {

        if (typeof item === "string") {
            return normalize(item);
        }

        if (!item || typeof item !== "object") {
            return "";
        }

        const searchableFields = [
            "name",
            "title",
            "label",
            "description",
            "category",
            "subcategory",
            "keywords",
            "tags",
            "id"
        ];

        const values = searchableFields.map(
            function (field) {

                const value = item[field];

                if (Array.isArray(value)) {
                    return value.join(" ");
                }

                if (
                    value !== null &&
                    typeof value === "object"
                ) {
                    return Object.values(value).join(" ");
                }

                return value ?? "";

            }
        );

        return normalize(values.join(" "));
    }

    /* =====================================
       SEARCH ITEMS
    ===================================== */

    function search(query, items) {

        const term = normalize(query);

        if (!term || !Array.isArray(items)) {
            return [];
        }

        return items.filter(function (item) {

            return getSearchText(item).includes(term);

        });

    }

    /* =====================================
       GET WEBSITE DATA
    ===================================== */

    function getData(method) {

        if (
            !window.FARWA_DATA ||
            typeof window.FARWA_DATA[method] !== "function"
        ) {
            return [];
        }

        const result = window.FARWA_DATA[method]();

        return Array.isArray(result) ? result : [];
    }

    /* =====================================
       SEARCH CATEGORIES
    ===================================== */

    function searchCategories(query) {

        return search(
            query,
            getData("getCategories")
        );

    }

    /* =====================================
       SEARCH LANGUAGES
    ===================================== */

    function searchLanguages(query) {

        return search(
            query,
            getData("getLanguages")
        );

    }

    /* =====================================
       SEARCH MODULES
    ===================================== */

    function searchModules(query) {

        if (
            !window.FARWA_MODULES ||
            typeof window.FARWA_MODULES.getAll !== "function"
        ) {
            return [];
        }

        return search(
            query,
            window.FARWA_MODULES.getAll()
        );

    }

    /* =====================================
       SEARCH STATUS
    ===================================== */

    function isReady() {

        return Boolean(
            window.FARWA_DATA &&
            typeof window.FARWA_DATA.isLoaded === "function" &&
            window.FARWA_DATA.isLoaded()
        );

    }

    /* =====================================
       PUBLIC SEARCH API
    ===================================== */

    window.FARWA_SEARCH = {

        search: search,

        categories: searchCategories,

        languages: searchLanguages,

        modules: searchModules,

        getSearchText: getSearchText,

        ready: isReady

    };

})();
