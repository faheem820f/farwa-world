/* =====================================
   FARWA WORLD - MAIN CONFIGURATION
===================================== */

window.FARWA_CONFIG = {
    siteName: "Farwa World",

    tagline: "Everything the World Needs, All in One Place.",

    version: "1.0.0",

    defaultLanguage: "en",

    supportedLanguages: [
        "en", "ur", "ar", "fa", "hi",
        "es", "fr", "de", "zh", "ja",
        "tr", "ru", "pt", "bn", "id"
    ],

    paths: {
        categories: "data/categories.json",
        languages: "data/languages.json"
    },

    features: {
        search: true,
        multilingual: true,
        marketplace: true,
        userAccounts: false,
        payments: false,
        aiAssistant: false
    },

    messages: {
        loading: "Loading Farwa World...",
        error: "Something went wrong. Please try again.",
        comingSoon: "This feature is coming soon."
    }
};
