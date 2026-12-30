/* =========================================
   FARWA WORLD — GLOBAL BOOK SEARCH ENGINE
   Local Library + Open Library API
========================================= */

(function () {
    "use strict";

    const API_URL = "https://openlibrary.org/search.json";

    const SEARCH_LIMIT = 20;
    const CACHE_TIME = 5 * 60 * 1000;

    const cache = new Map();

    /* =====================================
       NORMALIZE TEXT
    ===================================== */

    function normalize(value) {
        return String(value ?? "")
            .normalize("NFKC")
            .toLowerCase()
            .trim()
            .replace(/\s+/g, " ");
    }

    /* =====================================
       SEARCHABLE TEXT
    ===================================== */

    function getSearchText(item) {

        if (typeof item === "string") {
            return normalize(item);
        }

        if (!item || typeof item !== "object") {
            return "";
        }

        const fields = [
            "name", "title", "label", "author",
            "description", "category", "subcategory",
            "keywords", "tags", "id", "language",
            "publisher", "isbn", "subject",
            "translatedTitle"
        ];

        return normalize(
            fields.map(function (field) {
                const value = item[field];

                if (Array.isArray(value)) {
                    return value.join(" ");
                }

                return value ?? "";
            }).join(" ")
        );
    }

    /* =====================================
       LOCAL SEARCH
    ===================================== */

    function getLocalBooks() {

        if (
            window.FARWA_DATA &&
            typeof window.FARWA_DATA.getBooks === "function"
        ) {
            const books = window.FARWA_DATA.getBooks();
            return Array.isArray(books) ? books : [];
        }

        return [];
    }

    function searchLocalBooks(query) {

        const term = normalize(query);

        if (!term) return getLocalBooks();

        return getLocalBooks().filter(function (book) {
            return getSearchText(book).includes(term);
        });
    }

    /* =====================================
       EXTERNAL BOOK RESULT NORMALIZER
    ===================================== */

    function normalizeExternalBook(book) {

        const coverId = book.cover_i || null;

        return {
            id: "openlibrary-" + book.key.replace(/\//g, "-"),

            externalId: book.key || "",

            source: "Open Library",

            title: book.title || "عنوان دستیاب نہیں",

            author: Array.isArray(book.author_name)
                ? book.author_name.join(", ")
                : "نامعلوم مصنف",

            firstPublishYear: book.first_publish_year || null,

            editionCount: book.edition_count || 0,

            languages: book.language || [],

            subjects: book.subject || [],

            isbn: book.isbn || [],

            publisher: book.publisher || [],

            coverId: coverId,

            cover: coverId
                ? "https://covers.openlibrary.org/b/id/" +
                  coverId + "-M.jpg"
                : null,

            pageCount: book.number_of_pages_median || null,

            openLibraryUrl: book.key
                ? "https://openlibrary.org" + book.key
                : null,

            ebookAvailable: book.ebook_access === "public" ||
                book.ebook_access === "borrowable",

            ebookAccess: book.ebook_access || "unknown"
        };
    }

    /* =====================================
       ONLINE BOOK SEARCH
    ===================================== */

    async function searchOnlineBooks(query, page) {

        const term = String(query || "").trim();

        const currentPage = Math.max(
            1,
            Number(page) || 1
        );

        if (term.length < 2) {
            return {
                success: false,
                results: [],
                total: 0,
                page: currentPage,
                message: "کم از کم دو حروف لکھیں۔"
            };
        }

        const cacheKey = normalize(term) + "|" + currentPage;

        const cached = cache.get(cacheKey);

        if (
            cached &&
            Date.now() - cached.time < CACHE_TIME
        ) {
            return cached.data;
        }

        const params = new URLSearchParams({
            q: term,
            page: String(currentPage),
            limit: String(SEARCH_LIMIT),
            fields: [
                "key",
                "title",
                "author_name",
                "first_publish_year",
                "edition_count",
                "language",
                "subject",
                "isbn",
                "publisher",
                "cover_i",
                "number_of_pages_median",
                "ebook_access"
            ].join(",")
        });

        try {

            const response = await fetch(
                API_URL + "?" + params.toString(),
                {
                    method: "GET",
                    headers: {
                        "Accept": "application/json"
                    }
                }
            );

            if (!response.ok) {
                throw new Error(
                    "Online search error: " + response.status
                );
            }

            const data = await response.json();

            const results = Array.isArray(data.docs)
                ? data.docs.map(normalizeExternalBook)
                : [];

            const result = {
                success: true,
                results: results,
                total: Number(data.numFound || 0),
                page: currentPage,
                limit: SEARCH_LIMIT,
                totalPages: Math.ceil(
                    Number(data.numFound || 0) / SEARCH_LIMIT
                ),
                source: "Open Library"
            };

            cache.set(cacheKey, {
                time: Date.now(),
                data: result
            });

            return result;

        } catch (error) {

            console.error(
                "Farwa World online book search:",
                error
            );

            return {
                success: false,
                results: [],
                total: 0,
                page: currentPage,
                message: "آن لائن کتابیں تلاش نہیں ہو سکیں۔ دوبارہ کوشش کریں۔"
            };
        }
    }

    /* =====================================
       COMBINED SEARCH
    ===================================== */

    async function searchAllBooks(query, page) {

        const localResults = searchLocalBooks(query);

        const onlineResults = await searchOnlineBooks(
            query,
            page || 1
        );

        const localIds = new Set(
            localResults.map(function (book) {
                return normalize(book.title);
            })
        );

        const externalResults = onlineResults.results.filter(
            function (book) {
                return !localIds.has(normalize(book.title));
            }
        );

        return {
            success: onlineResults.success,

            local: localResults,

            online: externalResults,

            localCount: localResults.length,

            onlineCount: onlineResults.total || 0,

            page: onlineResults.page || 1,

            totalPages: onlineResults.totalPages || 0,

            message: onlineResults.message || ""
        };
    }

    /* =====================================
       SEARCH CATEGORIES
    ===================================== */

    function searchData(query, method) {

        if (
            !window.FARWA_DATA ||
            typeof window.FARWA_DATA[method] !== "function"
        ) {
            return [];
        }

        const items = window.FARWA_DATA[method]();

        if (!Array.isArray(items)) return [];

        const term = normalize(query);

        if (!term) return items;

        return items.filter(function (item) {
            return getSearchText(item).includes(term);
        });
    }

    function searchCategories(query) {
        return searchData(query, "getCategories");
    }

    function searchLanguages(query) {
        return searchData(query, "getLanguages");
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

        const modules = window.FARWA_MODULES.getAll();

        if (!Array.isArray(modules)) return [];

        const term = normalize(query);

        if (!term) return modules;

        return modules.filter(function (item) {
            return getSearchText(item).includes(term);
        });
    }

    /* =====================================
       GET BOOK BY ID
    ===================================== */

    function getBookById(id) {

        return getLocalBooks().find(function (book) {
            return String(book.id) === String(id);
        }) || null;
    }

    /* =====================================
       BOOK PRICE
    ===================================== */

    function getBookPrice(book) {

        if (!book) return null;

        if (book.isFree === true) {
            return {
                free: true,
                price: 0,
                currency: "PKR",
                label: "مفت"
            };
        }

        return {
            free: false,
            price: Number(book.price || 0),
            currency: book.currency || "PKR",
            label: String(book.price || 0) +
                " " + (book.currency || "PKR")
        };
    }

    /* =====================================
       COPY PERMISSION
    ===================================== */

    function canCopyBook(book) {

        if (!book) return false;

        return (
            book.copyAllowed === true ||
            book.publicDomain === true ||
            book.license === "open" ||
            book.license === "original"
        );
    }

    async function copyBook(book) {

        if (!canCopyBook(book)) {
            return {
                success: false,
                message: "اس کتاب کو کاپی کرنے کی اجازت نہیں۔"
            };
        }

        const content = String(
            book.copyText || book.content || ""
        ).trim();

        if (!content) {
            return {
                success: false,
                message: "کاپی کرنے کے لیے متن موجود نہیں۔"
            };
        }

        try {

            await navigator.clipboard.writeText(content);

            return {
                success: true,
                message: "متن کاپی ہو گیا۔"
            };

        } catch (error) {

            return {
                success: false,
                message: "کاپی نہیں ہو سکا۔"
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
       CLEAR CACHE
    ===================================== */

    function clearCache() {
        cache.clear();
    }

    /* =====================================
       PUBLIC API
    ===================================== */

    window.FARWA_SEARCH = {

        search: function (query, items) {
            return searchData(query, "getCategories")
                .filter(function (item) {
                    return getSearchText(item).includes(
                        normalize(query)
                    );
                });
        },

        categories: searchCategories,

        languages: searchLanguages,

        modules: searchModules,

        books: searchLocalBooks,

        onlineBooks: searchOnlineBooks,

        allBooks: searchAllBooks,

        getBooks: getLocalBooks,

        getBookById: getBookById,

        getBookPrice: getBookPrice,

        canCopyBook: canCopyBook,

        copyBook: copyBook,

        getSearchText: getSearchText,

        ready: isReady,

        clearCache: clearCache

    };

    console.log(
        "Farwa World Global Book Search Ready."
    );

})();
