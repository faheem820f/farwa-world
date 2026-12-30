"use strict";

/* =========================================
FARWA WORLD — URDU BOOKS ENGINE
========================================= */

(function () {

const STORAGE_KEY = "farwa_world_language";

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
    if (!canCopyBook(book)) {
        return false;
    }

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
    copyPage: copyBook
};

})();
