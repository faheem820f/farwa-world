/* =========================================
   FARWA WORLD - MODULE MANAGER
   Organizes all platform sections
========================================= */

(function () {
    "use strict";

    const modules = [
        { id: "marketplace", name: "Marketplace" },
        { id: "business", name: "Business Directory" },
        { id: "education", name: "Education & Learning" },
        { id: "books", name: "Books & Knowledge" },
        { id: "finance", name: "Finance & Payments" },
        { id: "health", name: "Health Information" },
        { id: "jobs", name: "Jobs & Careers" },
        { id: "technology", name: "AI & Technology" },
        { id: "digital-tools", name: "Digital Tools" },
        { id: "travel", name: "Travel & Tourism" },
        { id: "entertainment", name: "Entertainment" },
        { id: "sports", name: "Sports" },
        { id: "news", name: "News & Information" },
        { id: "home-services", name: "Home Services" },
        { id: "agriculture", name: "Agriculture" },
        { id: "industry", name: "Industry" },
        { id: "communication", name: "Communication" },
        { id: "government", name: "Government Information" },
        { id: "food", name: "Food & Restaurants" },
        { id: "automotive", name: "Automotive" },
        { id: "real-estate", name: "Real Estate" },
        { id: "environment", name: "Environment" },
        { id: "personal-services", name: "Personal Services" }
    ];

    function getAll() {
        return modules.map(function (module) {
            return { ...module };
        });
    }

    function getById(id) {
        const moduleId = String(id || "").trim().toLowerCase();

        return modules.find(function (module) {
            return module.id === moduleId;
        }) || null;
    }

    function search(query) {
        const term = String(query || "")
            .toLowerCase()
            .trim();

        if (!term) return [];

        return modules.filter(function (module) {
            return (
                module.id.includes(term) ||
                module.name.toLowerCase().includes(term)
            );
        });
    }

    let initialized = false;

    function initialize() {
        if (initialized) return;

        initialized = true;

        window.dispatchEvent(
            new CustomEvent("farwa:modules-ready", {
                detail: {
                    total: modules.length
                }
            })
        );
    }

    window.FARWA_MODULES = {
        getAll: getAll,
        getById: getById,
        search: search,
        initialize: initialize,
        total: modules.length
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }

})();
