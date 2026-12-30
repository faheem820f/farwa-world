/* =========================================
   FARWA WORLD - SEARCH ENGINE
   Global website search foundation
========================================= */

(function () {
    "use strict";

    function normalize(value) {
        return String(value || "")
            .toLowerCase()
            .normalize("NFKC")
            .trim();
    }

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
            "tags"
        ];

        return searchableFields
            .map(function (field) {
                const value = item[field];

                if (Array.isArray(value)) {
                    return value.join(" ");
                }

                return value || "";
            })
            .join(" ")
            .toLowerCase();
    }

    function search(query, items) {
        const term = normalize(query);

        if (!term || !Array.isArray(items)) {
            return [];
        }

        return items.filter(function (item) {
            return getSearchText(item).includes(term);
        });
    }

    function searchCategories(query) {
        if (!window.FARWA_DATA) {
            return [];
        }

        const categories =
            window.FARWA_DATA.getCategories();

        return search(query, categories);
    }

    function searchLanguages(query) {
        if (!window.FARWA_DATA) {
            return [];
        }

        const languages =
            window.FARWA_DATA.getLanguages();

        return search(query, languages);
    }

    window.FARWA_SEARCH = {
        search: search,
        categories: searchCategories,
        languages: searchLanguages,

        ready: function () {
            return Boolean(
                window.FARWA_DATA &&
                window.FARWA_DATA.isLoaded()
            );
        }
    };

})();
