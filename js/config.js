/* =====================================
   FARWA WORLD - MAIN CONFIGURATION
   SUPABASE CONNECTION
===================================== */

"use strict";

window.FARWA_CONFIG = {

    siteName: "Farwa World",

    tagline: "Everything the World Needs, All in One Place.",

    version: "2.0.0",

    defaultLanguage: "en",

    supportedLanguages: [
        "en", "ur", "ar", "fa", "hi",
        "es", "fr", "de", "zh", "ja",
        "tr", "ru", "pt", "bn", "id"
    ],

    supabase: {
        url: "https://efcysgltixefinfkhnfm.supabase.co",

        publishableKey: "sb_publishable_FgqnIjt1H2sCp9ETNlwHgw_VeSYvcn2"
    },

    paths: {
        categories: "data/categories.json",
        languages: "data/languages.json",
        books: "data/books.json"
    },

    features: {
        search: true,
        multilingual: true,
        marketplace: true,
        bookLibrary: true,
        advancedBookSearch: true,
        individualBookPages: true,
        pagePricing: true,
        userAccounts: false,
        payments: false,
        aiAssistant: false,
        externalBookCatalog: false
    },

    library: {
        defaultLanguage: "ur",
        pageSize: 50,
        supportsLargeCatalog: true,
        supportsBookImport: true
    },

    messages: {
        loading: "Loading Farwa World...",
        error: "Something went wrong. Please try again.",
        comingSoon: "This feature is coming soon."
    }

};    
