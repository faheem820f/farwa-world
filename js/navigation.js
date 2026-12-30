/* =========================================
   FARWA WORLD - NAVIGATION MANAGER
   Menu and page navigation
========================================= */

(function () {
    "use strict";

    function getTarget(link) {
        const href = link.getAttribute("href");

        if (!href || href === "#") {
            return null;
        }

        if (!href.startsWith("#")) {
            return null;
        }

        return document.querySelector(
            CSS.escape(href)
        );
    }

    function scrollToSection(target) {
        if (!target) {
            return false;
        }

        target.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        return true;
    }

    function handleNavigation(event) {
        const link = event.target.closest(
            'a[href^="#"]'
        );

        if (!link) {
            return;
        }

        const target = getTarget(link);

        if (!target) {
            return;
        }

        event.preventDefault();

        scrollToSection(target);

        if (target.id) {
            history.replaceState(
                null,
                "",
                "#" + target.id
            );
        }

        closeMobileMenu();
    }

    function closeMobileMenu() {
        const menu = document.querySelector(
            ".nav-links, .navigation-menu, nav"
        );

        if (!menu) {
            return;
        }

        menu.classList.remove("active");
        menu.classList.remove("open");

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

    function handleMenuToggle(event) {
        const toggle = event.target.closest(
            "[data-menu-toggle]"
        );

        if (!toggle) {
            return;
        }

        const menu = document.querySelector(
            ".nav-links, .navigation-menu"
        );

        if (!menu) {
            return;
        }

        const isOpen = menu.classList.toggle("active");

        toggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
    }

    function initialize() {
        document.addEventListener(
            "click",
            function (event) {
                handleMenuToggle(event);
                handleNavigation(event);
            }
        );

        window.addEventListener(
            "hashchange",
            function () {
                const target = getTarget(
                    document.querySelector(
                        'a[href="' + location.hash + '"]'
                    ) || {
                        getAttribute: function () {
                            return location.hash;
                        }
                    }
                );

                if (target) {
                    scrollToSection(target);
                }
            }
        );
    }

    window.FARWA_NAVIGATION = {
        initialize: initialize,
        closeMenu: closeMobileMenu,
        scrollTo: scrollToSection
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
