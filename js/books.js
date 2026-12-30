"use strict";

/* =========================================
   FARWA WORLD — ADVANCED BOOKS ENGINE
   Universal Book Access & Pricing System
========================================= */

(function () {

    const STORAGE_KEY = "farwa_world_language";

    const PRICING = [
        { start: 1, end: 50, price: 0 },
        { start: 51, end: 100, price: 10 },
        { start: 101, end: 150, price: 20 },
        { start: 151, end: 200, price: 30 }
    ];

    function getBooks() {
        if (window.FARWA_DATA &&
            typeof window.FARWA_DATA.getBooks === "function") {
            return window.FARWA_DATA.getBooks();
        }
        return [];
    }

    function getBookById(id) {
        return getBooks().find(function (book) {
            return String(book.id) === String(id);
        }) || null;
    }

    function searchBooks(query) {
        const text = String(query || "").trim().toLowerCase();

        if (!text) return getBooks();

        return getBooks().filter(function (book) {
            return [
                book.title,
                book.author,
                book.description,
                book.category
            ].join(" ").toLowerCase().includes(text);
        });
    }

    function getCurrentLanguage() {
        return localStorage.getItem(STORAGE_KEY) || "ur";
    }

    function getBookPage(book, pageNumber) {
        if (!book || !Array.isArray(book.pages)) return null;

        return book.pages.find(function (page) {
            return Number(page.page) === Number(pageNumber);
        }) || null;
    }

    function getPagePrice(pageNumber) {
        const page = Number(pageNumber);

        const tier = PRICING.find(function (item) {
            return page >= item.start && page <= item.end;
        });

        return tier ? tier.price : null;
    }

    function getPageAccess(book, pageNumber) {
        if (!book || !Array.isArray(book.pages)) {
            return { allowed: false, price: null };
        }

        const page = Number(pageNumber);
        const exists = getBookPage(book, page);

        if (!exists) {
            return { allowed: false, price: null };
        }

        if (page <= 50) {
            return { allowed: true, price: 0 };
        }

        return {
            allowed: false,
            price: getPagePrice(page),
            message: "اس حصے کو پڑھنے کے لیے خریداری ضروری ہے۔"
        };
    }

    function getPricing() {
        return PRICING.slice();
    }

    function canCopyBook(book) {
        return Boolean(
            book &&
            (
                book.copyAllowed === true ||
                book.license === "original" ||
                book.license === "open"
            )
        );
    }

    async function copyBook(book, pageNumber) {
        if (!canCopyBook(book)) return false;

        const access = getPageAccess(book, pageNumber);
        if (!access.allowed) return false;

        const page = getBookPage(book, pageNumber);
        if (!page) return false;

        try {
            await navigator.clipboard.writeText(page.content || "");
            return true;
        } catch (error) {
            console.error("Copy failed:", error);
            return false;
        }
    }

    window.FARWA_BOOKS = {
        getAll: getBooks,
        getById: getBookById,
        search: searchBooks,
        getPage: getBookPage,
        getLanguage: getCurrentLanguage,
        canCopy: canCopyBook,
        copyPage: copyBook,
        getPagePrice: getPagePrice,
        getPageAccess: getPageAccess,
        getPricing: getPricing
    };

})();
