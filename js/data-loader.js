/* =========================================
   FARWA WORLD - DATA LOADER
   Loads and Manages Website JSON Data
========================================= */

(function () {
    "use strict";

    /* =====================================
       CONFIGURATION
    ===================================== */

    const config = window.FARWA_CONFIG;

    const dataStore = {
        categories: [],
        languages: [],
        loaded: false,
        errors: []
    };

    if (!config || !config.paths) {
        console.error(
            "Farwa World: Configuration or data paths not found."
        );
    }

    /* =====================================
       NORMALIZE JSON DATA
    ===================================== */

    function normalizeData(data, possibleKeys) {

        if (Array.isArray(data)) {
            return data;
        }

        if (!data || typeof data !== "object") {
            return [];
        }

        for (const key of possibleKeys) {

            if (Array.isArray(data[key])) {
                return data[key];
            }

        }

        return [];
    }

    /* =====================================
       LOAD JSON FILE
    ===================================== */

    async function loadJSON(path) {

        if (!path) {
            return {
                success: false,
                data: null,
                error: "Data file path is missing."
            };
        }

        try {

            const response = await fetch(path, {
                method: "GET",
                cache: "no-cache"
            });

            if (!response.ok) {

                throw new Error(
                    "HTTP error: " + response.status
                );

            }

            const data = await response.json();

            return {
                success: true,
                data: data,
                error: null
            };

        } catch (error) {

            console.error(
                "Farwa World data loading error:",
                path,
                error
            );

            return {
                success: false,
                data: null,
                error: error.message
            };

        }
    }

    /* =====================================
       LOAD ALL WEBSITE DATA
    ===================================== */

    async function loadAllData() {

        if (!config || !config.paths) {

            dataStore.loaded = true;

            dataStore.errors = [
                "Configuration or data paths are missing."
            ];

            return dataStore;
        }

        const results = await Promise.all([

            loadJSON(config.paths.categories),

            loadJSON(config.paths.languages)

        ]);

        const categoriesResult = results[0];
        const languagesResult = results[1];

        dataStore.categories = normalizeData(
            categoriesResult.data,
            ["categories", "items", "data"]
        );

        dataStore.languages = normalizeData(
            languagesResult.data,
            ["languages", "items", "data"]
        );

        dataStore.errors = [];

        if (!categoriesResult.success) {
            dataStore.errors.push(
                categoriesResult.error
            );
        }

        if (!languagesResult.success) {
            dataStore.errors.push(
                languagesResult.error
            );
        }

        dataStore.loaded = true;

        /* Notify Website */

        window.dispatchEvent(
            new CustomEvent(
                "farwa:data-loaded",
                {
                    detail: {
                        categories: dataStore.categories,
                        languages: dataStore.languages,
                        errors: dataStore.errors
                    }
                }
            )
        );

        return dataStore;
    }

    /* =====================================
       PUBLIC DATA API
    ===================================== */

    window.FARWA_DATA = {

        getAll: function () {
            return dataStore;
        },

        getCategories: function () {
            return dataStore.categories;
        },

        getLanguages: function () {
            return dataStore.languages;
        },

        isLoaded: function () {
            return dataStore.loaded;
        },

        getErrors: function () {
            return dataStore.errors;
        },

        reload: loadAllData

    };

    /* =====================================
       START DATA LOADING
    ===================================== */

    window.FARWA_DATA_READY = loadAllData();

})();
