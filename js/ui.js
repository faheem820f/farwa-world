/* =========================================
   FARWA WORLD - UI MANAGER
   User Interface and Notifications
========================================= */

(function () {
    "use strict";

    let initialized = false;

    /* =====================================
       NOTIFICATION SYSTEM
    ===================================== */

    function showMessage(message, type) {

        let container = document.getElementById(
            "farwa-notifications"
        );

        if (!container) {

            container = document.createElement("div");

            container.id = "farwa-notifications";

            container.setAttribute("role", "status");
            container.setAttribute("aria-live", "polite");

            container.style.position = "fixed";
            container.style.top = "20px";
            container.style.right = "20px";
            container.style.zIndex = "99999";
            container.style.maxWidth = "90%";

            document.body.appendChild(container);
        }

        const notification = document.createElement("div");

        notification.textContent = String(message || "");

        notification.style.padding = "12px 18px";
        notification.style.marginBottom = "10px";
        notification.style.borderRadius = "8px";
        notification.style.background = "#173b35";
        notification.style.color = "#ffffff";
        notification.style.fontSize = "14px";
        notification.style.boxShadow =
            "0 4px 12px rgba(0,0,0,0.2)";

        if (type === "error") {
            notification.style.background = "#a52a2a";
        }

        if (type === "success") {
            notification.style.background = "#176b42";
        }

        container.appendChild(notification);

        window.setTimeout(function () {
            notification.remove();
        }, 3500);
    }

    /* =====================================
       LOADING SYSTEM
    ===================================== */

    function showLoading(element, message) {

        if (!element) return;

        element.dataset.previousContent =
            element.innerHTML;

        element.textContent =
            message || "Loading...";

        element.setAttribute("aria-busy", "true");
    }

    function hideLoading(element) {

        if (!element) return;

        if (element.dataset.previousContent !== undefined) {

            element.innerHTML =
                element.dataset.previousContent;

            delete element.dataset.previousContent;
        }

        element.removeAttribute("aria-busy");
    }

    /* =====================================
       TEXT MANAGEMENT
    ===================================== */

    function setText(selector, value) {

        const element = document.querySelector(selector);

        if (element) {
            element.textContent = String(value ?? "");
        }
    }

    /* =====================================
       VISIBILITY MANAGEMENT
    ===================================== */

    function setVisible(selector, visible) {

        const element = document.querySelector(selector);

        if (element) {
            element.hidden = !visible;
        }
    }

    /* =====================================
       UI EVENT INITIALIZATION
    ===================================== */

    function initialize() {

        if (initialized) return;

        initialized = true;

        document.addEventListener(
            "click",
            function (event) {

                const target = event.target;

                if (!(target instanceof Element)) return;

                const button = target.closest(
                    "[data-farwa-message]"
                );

                if (!button) return;

                showMessage(
                    button.dataset.farwaMessage,
                    button.dataset.messageType || "info"
                );

            }
        );
    }

    /* =====================================
       PUBLIC UI API
    ===================================== */

    window.FARWA_UI = {

        notify: showMessage,

        success: function (message) {
            showMessage(message, "success");
        },

        error: function (message) {
            showMessage(message, "error");
        },

        loading: showLoading,

        stopLoading: hideLoading,

        setText: setText,

        setVisible: setVisible,

        initialize: initialize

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
