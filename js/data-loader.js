/* =========================================
   FARWA WORLD - ADVANCED DATA LOADER
   Categories + Languages + Books
========================================= */

(function () {
    "use strict";

    const config = window.FARWA_CONFIG;

    const dataStore = {
        categories: [],
        languages: [],
        books: [],
        loaded: false,
        errors: []
    };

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
                throw new Error("HTTP error: " + response.status);
            }

            return {
                success: true,
                data: await response.json(),
                error: null
            };

        } catch (error) {

            console.error(
                "Farwa World loading error:",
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

            loadJSON(config.paths.languages),

            loadJSON(
                config.paths.books || "data/books.json"
            )

        ]);

        const categoriesResult = results[0];
        const languagesResult = results[1];
        const booksResult = results[2];

        dataStore.categories = normalizeData(
            categoriesResult.data,
            ["categories", "items", "data"]
        );

        dataStore.languages = normalizeData(
            languagesResult.data,
            ["languages", "items", "data"]
        );

        dataStore.books = normalizeData(
            booksResult.data,
            ["books", "items", "data"]
        );

        dataStore.errors = [];

        if (!categoriesResult.success) {
            dataStore.errors.push(
                "Categories: " + categoriesResult.error
            );
        }

        if (!languagesResult.success) {
            dataStore.errors.push(
                "Languages: " + languagesResult.error
            );
        }

        if (!booksResult.success) {
            dataStore.errors.push(
                "Books: " + booksResult.error
            );
        }

        dataStore.loaded = true;

        window.dispatchEvent(
            new CustomEvent("farwa:data-loaded", {
                detail: {
                    categories: dataStore.categories,
                    languages: dataStore.languages,
                    books: dataStore.books,
                    errors: dataStore.errors
                }
            })
        );

        console.log(
            "Farwa World Data Loaded:",
            {
                categories: dataStore.categories.length,
                languages: dataStore.languages.length,
                books: dataStore.books.length
            }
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

        getBooks: function () {
            return dataStore.books;
        },

        getBookById: function (id) {

            return dataStore.books.find(function (book) {
                return String(book.id) === String(id);
            }) || null;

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
