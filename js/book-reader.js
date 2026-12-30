"use strict";

/* =========================================
   FARWA WORLD — BOOK READER ENGINE
========================================= */

(function () {

    let currentBook = null;
    let currentPageIndex = 0;

    function element(id) {
        return document.getElementById(id);
    }

    function getBookId() {
        return new URLSearchParams(location.search).get("id");
    }

    function message(text) {
        const box = element("readerMessage");
        if (box) box.textContent = text;
    }

    function renderPage() {
        if (!currentBook || !currentBook.pages) {
            message("کتاب دستیاب نہیں ہے۔");
            return;
        }

        const page = currentBook.pages[currentPageIndex];

        if (!page) return;

        if (element("bookTitle")) {
            element("bookTitle").textContent = currentBook.title;
        }

        if (element("bookAuthor")) {
            element("bookAuthor").textContent = currentBook.author || "";
        }

        if (element("bookContent")) {
            element("bookContent").textContent = page.content || "";
        }

        if (element("pageNumber")) {
            element("pageNumber").textContent =
                "صفحہ " + (currentPageIndex + 1) +
                " / " + currentBook.pages.length;
        }

        if (element("prevPage")) {
            element("prevPage").disabled = currentPageIndex === 0;
        }

        if (element("nextPage")) {
            element("nextPage").disabled =
                currentPageIndex === currentBook.pages.length - 1;
        }

        if (element("copyPage")) {
            element("copyPage").disabled =
                !window.FARWA_BOOKS.canCopy(currentBook);
        }

        message("");
    }

    function nextPage() {
        if (currentBook &&
            currentPageIndex < currentBook.pages.length - 1) {
            currentPageIndex++;
            renderPage();
        }
    }

    function previousPage() {
        if (currentPageIndex > 0) {
            currentPageIndex--;
            renderPage();
        }
    }

    async function copyPage() {
        if (!currentBook) return;

        const page = currentBook.pages[currentPageIndex];

        const copied = await window.FARWA_BOOKS.copyPage(
            currentBook,
            page.page
        );

        message(
            copied
                ? "صفحہ کاپی ہو گیا۔"
                : "صفحہ کاپی نہیں ہو سکا۔"
        );
    }

    function init() {
        if (!window.FARWA_BOOKS) {
            message("کتاب کا نظام لوڈ نہیں ہوا۔");
            return;
        }

        currentBook = window.FARWA_BOOKS.getById(getBookId());

        if (!currentBook) {
            message("یہ کتاب دستیاب نہیں ہے۔");
            return;
        }

        const previous = element("prevPage");
        const next = element("nextPage");
        const copy = element("copyPage");

        if (previous) previous.addEventListener("click", previousPage);
        if (next) next.addEventListener("click", nextPage);
        if (copy) copy.addEventListener("click", copyPage);

        renderPage();
    }

    window.FARWA_BOOK_READER = {
        init: init,
        nextPage: nextPage,
        previousPage: previousPage
    };

})();
