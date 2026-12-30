/* =========================================
   FARWA WORLD - LANGUAGE MANAGER
   Language selection and text direction
========================================= */

(function () {
    "use strict";

    const STORAGE_KEY = "farwa_world_language";

    const DEFAULT_LANGUAGE =
        (window.FARWA_CONFIG &&
         window.FARWA_CONFIG.defaultLanguage) || "en";

    const RTL_LANGUAGES = ["ur", "ar", "fa"];

    let currentLanguage = DEFAULT_LANGUAGE;
    let availableLanguages = [];

    function getDirection(language) {
        return RTL_LANGUAGES.includes(language)
            ? "rtl"
            : "ltr";
    }

    function saveLanguage(language) {
        try {
            localStorage.setItem(STORAGE_KEY, language);
        } catch (error) {
            console.warn("Language preference could not be saved.");
        }
    }

    function getSavedLanguage() {
        try {
            return localStorage.getItem(STORAGE_KEY);
        } catch (error) {
            return null;
        }
    }

    function getLanguageCode(item) {
        if (typeof item === "string") {
            return item;
        }

        if (!item || typeof item !== "object") {
            return "";
        }

        return item.code || item.id || item.language || "";
    }

    function applyLanguage(language) {
        const code = String(language || "").toLowerCase();

        if (!code) {
            return false;
        }

        const supported =
            window.FARWA_CONFIG &&
            window.FARWA_CONFIG.supportedLanguages;

        if (Array.isArray(supported) &&
            !supported.includes(code)) {
            console.warn("Unsupported language:", code);
            return false;
        }

        currentLanguage = code;

        document.documentElement.lang = code;
        document.documentElement.dir = getDirection(code);

        saveLanguage(code);

        window.dispatchEvent(
            new CustomEvent("farwa:language-changed", {
                detail: {
                    language: code,
                    direction: getDirection(code)
                }
            })
        );

        return true;
    }

    function setLanguage(language) {
        return applyLanguage(language);
    }

    function getLanguages() {
        if (window.FARWA_DATA) {
            const data = window.FARWA_DATA.getLanguages();

            if (Array.isArray(data)) {
                availableLanguages = data;
            }
        }

        return availableLanguages;
    }

    function initialize() {
        getLanguages();

        const saved = getSavedLanguage();

        if (saved) {
            applyLanguage(saved);
        } else {
            applyLanguage(DEFAULT_LANGUAGE);
        }
    }

    window.FARWA_LANGUAGE = {
        set: setLanguage,

        get: function () {
            return currentLanguage;
        },

        getDirection: getDirection,

        getAll: getLanguages,

        initialize: initialize
    };

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );
    } else {
        initialize();
    }

})();
