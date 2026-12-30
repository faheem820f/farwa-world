/* =========================================
   FARWA WORLD - NAVIGATION MANAGER
   Menu and Page Navigation
========================================= */

(function () {
    "use strict";

    let initialized = false;

    /* =====================================
       FIND SECTION
    ===================================== */

    function getTarget(link) {

        if (!link) return null;

        const href = link.getAttribute("href");

        if (!href || href === "#") {
            return null;
        }

        if (!href.startsWith("#")) {
            return null;
        }

        const id = decodeURIComponent(
            href.substring(1)
        );

        return document.getElementById(id);
    }

    /* =====================================
       SCROLL TO SECTION
    ===================================== */

    function scrollToSection(target) {

        if (!target) return false;

        target.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        return true;
    }

    /* =====================================
       CLOSE MOBILE MENU
    ===================================== */

    function closeMobileMenu() {

        const menu = document.querySelector(
            ".nav-links, .navigation-menu, .main-nav"
        );

        if (menu) {
            menu.classList.remove("active");
            menu.classList.remove("open");
        }

        const toggle = document.querySelector(
            "[data-menu-toggle]"
        );

        if (toggle) {
            toggle.setAttribute(
                "aria-expanded",
                "false"
            );
        }
    }

    /* =====================================
       HANDLE NAVIGATION
    ===================================== */

    function handleNavigation(event) {

        const targetElement = event.target;

        if (!(targetElement instanceof Element)) {
            return;
        }

        const link = targetElement.closest(
            'a[href^="#"]'
        );

        if (!link) return;

        const target = getTarget(link);

        if (!target) return;

        event.preventDefault();

        scrollToSection(target);

        if (target.id) {

            history.replaceState(
                null,
                "",
                "#" + encodeURIComponent(target.id)
            );

        }

        closeMobileMenu();
    }

    /* =====================================
       MOBILE MENU TOGGLE
    ===================================== */

    function handleMenuToggle(event) {

        const targetElement = event.target;

        if (!(targetElement instanceof Element)) {
            return;
        }

        const toggle = targetElement.closest(
            "[data-menu-toggle]"
        );

        if (!toggle) return;

        const menu = document.querySelector(
            ".nav-links, .navigation-menu, .main-nav"
        );

        if (!menu) return;

        const isOpen = menu.classList.toggle("active");

        toggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
    }

    /* =====================================
       INITIALIZE NAVIGATION
    ===================================== */

    function initialize() {

        if (initialized) return;

        initialized = true;

        document.addEventListener(
            "click",
            function (event) {

                const target = event.target;

                if (!(target instanceof Element)) {
                    return;
                }

                if (
                    target.closest("[data-menu-toggle]")
                ) {
                    handleMenuToggle(event);
                    return;
                }

                handleNavigation(event);

            }
        );

        window.addEventListener(
            "hashchange",
            function () {

                if (!location.hash) return;

                const id = decodeURIComponent(
                    location.hash.substring(1)
                );

                const target =
                    document.getElementById(id);

                if (target) {
                    scrollToSection(target);
                }

            }
        );

    }

    /* =====================================
       PUBLIC NAVIGATION API
    ===================================== */

    window.FARWA_NAVIGATION = {

        initialize: initialize,

        closeMenu: closeMobileMenu,

        scrollTo: scrollToSection

    };

    /* =====================================
       AUTOMATIC INITIALIZATION
    ===================================== */

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            { once: true }
        );

    } else {

        initialize();

    }

})();
