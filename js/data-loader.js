/* =========================================
   FARWA WORLD - DATA LOADER
   Loads website JSON data
========================================= */

(function () {
    "use strict";

    const config = window.FARWA_CONFIG;

    if (!config) {
        console.error("Farwa World: Configuration not found.");
        return;
    }

    const dataStore = {
        categories: [],
        languages: [],
        loaded: false
    };

    async function loadJSON(path) {
        try {
            const response = await fetch(path, {
                method: "GET",
                cache: "no-cache"
            });

            if (!response.ok) {
                throw new Error(
                    `Failed to load ${path}: ${response.status}`
                );
            }

            return await response.json();

        } catch (error) {
            console.error("Farwa World data error:", error);
            return null;
        }
    }

    async function loadAllData() {
        const [categories, languages] = await Promise.all([
            loadJSON(config.paths.categories),
            loadJSON(config.paths.languages)
        ]);

        dataStore.categories = categories || [];
        dataStore.languages = languages || [];
        dataStore.loaded = true;

        window.dispatchEvent(
            new CustomEvent("farwa:data-loaded", {
                detail: dataStore
            })
        );

        return dataStore;
    }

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

        reload: loadAllData
    };

    window.FARWA_DATA_READY = loadAllData();

})();
