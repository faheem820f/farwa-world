/* =========================================
   FARWA WORLD - LANGUAGE MANAGER
   Language Selection and Text Direction
========================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "farwa_world_language";

    const DEFAULT_LANGUAGE =
        window.FARWA_CONFIG?.defaultLanguage || "en";

    const RTL_LANGUAGES = ["ur", "ar", "fa"];

    let currentLanguage = DEFAULT_LANGUAGE;
    let availableLanguages = [];

    /* =====================================
       LANGUAGE DIRECTION
    ===================================== */

    function getDirection(language) {

        const code = String(language || "")
            .toLowerCase()
            .split("-")[0];

        return RTL_LANGUAGES.includes(code)
            ? "rtl"
            : "ltr";
    }

    /* =====================================
       GET LANGUAGE CODE
    ===================================== */

    function getLanguageCode(item) {

        if (typeof item === "string") {
            return item.toLowerCase();
        }

        if (!item || typeof item !== "object") {
            return "";
        }

        return String(
            item.code ||
            item.id ||
            item.language ||
            ""
        ).toLowerCase();
    }

    /* =====================================
       GET SUPPORTED LANGUAGES
    ===================================== */

    function getSupportedLanguages() {

        const configured =
            window.FARWA_CONFIG?.supportedLanguages;

        if (Array.isArray(configured)) {

            return configured
                .map(getLanguageCode)
                .filter(Boolean);
        }

        const data = getLanguages();

        return data
            .map(getLanguageCode)
            .filter(Boolean);
    }

    /* =====================================
       SAVE LANGUAGE
    ===================================== */

    function saveLanguage(language) {

        try {

            localStorage.setItem(
                STORAGE_KEY,
                language
            );

        } catch (error) {

            console.warn(
                "Language preference could not be saved."
            );

        }
    }

    /* =====================================
       GET SAVED LANGUAGE
    ===================================== */

    function getSavedLanguage() {

        try {

            return localStorage.getItem(
                STORAGE_KEY
            );

        } catch (error) {

            return null;
        }
    }

    /* =====================================
       APPLY LANGUAGE
    ===================================== */

    function applyLanguage(language) {

        const code = String(language || "")
            .toLowerCase();

        if (!code) return false;

        const supported = getSupportedLanguages();

        if (
            supported.length > 0 &&
            !supported.includes(code)
        ) {

            console.warn(
                "Unsupported language:",
                code
            );

            return false;
        }

        currentLanguage = code;

        const direction = getDirection(code);

        document.documentElement.lang = code;
        document.documentElement.dir = direction;

        saveLanguage(code);

        window.dispatchEvent(
            new CustomEvent(
                "farwa:language-changed",
                {
                    detail: {
                        language: code,
                        direction: direction
                    }
                }
            )
        );

        return true;
    }

    /* =====================================
       SET LANGUAGE
    ===================================== */

    function setLanguage(language) {
        return applyLanguage(language);
    }

    /* =====================================
       GET AVAILABLE LANGUAGES
    ===================================== */

    function getLanguages() {

        if (window.FARWA_DATA &&
            typeof window
