"use strict";

/* =========================================
   FARWA WORLD
   LANGUAGE MANAGER
   Founder: Faheem Baloch
========================================= */

(function () {

    const STORAGE_KEY = "farwa_world_language";
    const EVENT_NAME = "farwa:language-changed";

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
       LANGUAGE CODE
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
       GET LANGUAGES
    ===================================== */

    function getLanguages() {

        const data = window.FARWA_DATA;

        if (Array.isArray(data?.languages)) {
            availableLanguages = data.languages;

        } else if (
            data &&
            typeof data === "object" &&
            Array.isArray(data.items)
        ) {
            availableLanguages = data.items;

        } else if (
            Array.isArray(
                window.FARWA_CONFIG?.supportedLanguages
            )
        ) {
            availableLanguages =
                window.FARWA_CONFIG.supportedLanguages;
        }

        return availableLanguages;
    }

    /* =====================================
       SUPPORTED LANGUAGES
    ===================================== */

    function getSupportedLanguages() {

        const configured =
            window.FARWA_CONFIG?.supportedLanguages;

        if (Array.isArray(configured)) {

            return configured
                .map(getLanguageCode)
                .filter(Boolean);
        }

        return getLanguages()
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
            .toLowerCase()
            .trim();

        if (!code) {
            return false;
        }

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
            new CustomEvent(EVENT_NAME, {
                detail: {
                    language: code,
                    direction: direction
                }
            })
        );

        return true;
    }

    /* =====================================
       INITIALIZE
    ===================================== */

    function initialize() {

        const saved = getSavedLanguage();

        const initialLanguage =
            saved || DEFAULT_LANGUAGE;

        if (!applyLanguage(initialLanguage)) {
            applyLanguage(DEFAULT_LANGUAGE);
        }
    }

    /* =====================================
       PUBLIC API
    ===================================== */

    const languageAPI = {

        initialize: initialize,

        init: initialize,

        set: applyLanguage,

        setLanguage: applyLanguage,

        applyLanguage: applyLanguage,

        get: function () {
            return currentLanguage;
        },

        getLanguage: function () {
            return currentLanguage;
        },

        getDirection: getDirection,

        getLanguages: getLanguages,

        getSupportedLanguages: getSupportedLanguages,

        getSavedLanguage: getSavedLanguage
    };

    window.FARWA_LANGUAGE = languageAPI;

    window.FarwaLanguageManager = languageAPI;

    /* =====================================
       AUTO INITIALIZE
    ===================================== */

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );

    } else {

        initialize();
    }

})();

        
