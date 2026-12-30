/* =========================================
   FARWA WORLD - ADVANCED SEARCH ENGINE
   Global Search + Books Search Foundation
   15 Languages Ready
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
            .trim()
            .replace(/\s+/g, " ");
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
            "author",
            "description",
            "category",
            "subcategory",
            "keywords",
            "tags",
            "id",
            "language",
            "publisher",
            "isbn",
            "subject",
            "translatedTitle"
        ];

        const values = searchableFields.map(function (field) {

            const value = item[field];

            if (Array.isArray(value)) {
                return value.join(" ");
            }

            if (value !== null && typeof value === "object") {
                return Object.values(value).join(" ");
            }

            return value ?? "";

        });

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
       GET BOOKS DATABASE
    ===================================== */

    function getBooks() {

        if (
            window.FARWA_BOOKS &&
            typeof window.FARWA_BOOKS.getAll === "function"
        ) {
            const books = window.FARWA_BOOKS.getAll();

            return Array.isArray(books) ? books : [];
        }

        return getData("getBooks");

    }

    /* =====================================
       SEARCH BOOKS
    ===================================== */

    function searchBooks(query) {

        return search(query, getBooks());

    }

    /* =====================================
       GET BOOK BY ID
    ===================================== */

    function getBookById(id) {

        const bookId = String(id ?? "").trim();

        if (!bookId) {
            return null;
        }

        return getBooks().find(function (book) {
            return String(book.id) === bookId;
        }) || null;

    }

    /* =====================================
       BOOK PRICE
    ===================================== */

    function getBookPrice(book) {

        if (!book || typeof book !== "object") {
            return null;
        }

        if (book.isFree === true) {
            return {
                free: true,
                price: 0,
                label: "Free"
            };
        }

        if (typeof book.price === "number") {
            return {
                free: false,
                price: book.price,
                currency: book.currency || "USD",
                label: book.price + " " + (book.currency || "USD")
            };
        }

        return {
            free: false,
            price: null,
            label: "Price unavailable"
        };

    }

    /* =====================================
       CHECK COPY PERMISSION
    ===================================== */

    function canCopyBook(book) {

        if (!book || typeof book !== "object") {
            return false;
        }

        return (
            book.copyAllowed === true ||
            book.publicDomain === true ||
            book.license === "open"
        );

    }

    /* =====================================
       COPY PERMITTED BOOK TEXT
    ===================================== */

    async function copyBook(book) {

        if (!book || typeof book !== "object") {
            return {
                success: false,
                message: "Book not found."
            };
        }

        if (!canCopyBook(book)) {
            return {
                success: false,
                message: "Copying is not permitted for this book."
            };
        }

        const text = String(
            book.copyText || book.content || ""
        ).trim();

        if (!text) {
            return {
                success: false,
                message: "No copyable text is available."
            };
        }

        try {

            if (!navigator.clipboard) {
                throw new Error("Clipboard unavailable");
            }

            await navigator.clipboard.writeText(text);

            return {
                success: true,
                message: "Book text copied successfully."
            };

        } catch (error) {

            return {
                success: false,
                message: "Unable to copy. Please try again."
            };

        }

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

        books: searchBooks,

        getBooks: getBooks,

        getBookById: getBookById,

        getBookPrice: getBookPrice,

        canCopyBook: canCopyBook,

        copyBook: copyBook,

        getSearchText: getSearchText,

        ready: isReady

    };

    console.log("Farwa World Advanced Search Ready.");

})();
