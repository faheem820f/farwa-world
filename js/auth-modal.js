"use strict";

document.addEventListener("DOMContentLoaded", function () {

    const modal = document.getElementById("authModal");
    const loginButton = document.getElementById("loginButton");
    const closeButton = document.getElementById("authClose");

    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");

    const loginTab = document.getElementById("showLogin");
    const registerTab = document.getElementById("showRegister");

    const message = document.getElementById("authMessage");
    const accountBox = document.getElementById("authAccount");
    const accountEmail = document.getElementById("authUserEmail");
    const logoutButton = document.getElementById("logoutButton");

    if (!modal || !loginForm || !registerForm) {
        console.error("Farwa World: Authentication elements are missing.");
        return;
    }

    function showMessage(text, type) {
        if (!message) return;

        message.textContent = text || "";
        message.className = "auth-message " + (type || "");
    }

    function setFormVisibility(form, visible) {
        form.hidden = !visible;
        form.style.display = visible ? "grid" : "none";
    }

    function openModal() {
        modal.hidden = false;
        document.body.classList.add("auth-open");
        showLoginForm();
    }

    function closeModal() {
        modal.hidden = true;
        document.body.classList.remove("auth-open");
        showMessage("");
    }

    function showLoginForm() {
        setFormVisibility(loginForm, true);
        setFormVisibility(registerForm, false);

        if (accountBox) {
            accountBox.hidden = true;
            accountBox.style.display = "none";
        }

        loginTab?.classList.add("active");
        registerTab?.classList.remove("active");

        showMessage("");
    }

    function showRegisterForm() {
        setFormVisibility(loginForm, false);
        setFormVisibility(registerForm, true);

        if (accountBox) {
            accountBox.hidden = true;
            accountBox.style.display = "none";
        }

        loginTab?.classList.remove("active");
        registerTab?.classList.add("active");

        showMessage("");
    }

    function showAccount() {
        setFormVisibility(loginForm, false);
        setFormVisibility(registerForm, false);

        if (accountBox) {
            accountBox.hidden = false;
            accountBox.style.display = "block";
        }
    }

    function setLoading(form, loading, label) {
        const button = form.querySelector('button[type="submit"]');

        if (!button) return;

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.disabled = true;
            button.textContent = "Please wait...";
        } else {
            button.disabled = false;
            button.textContent = button.dataset.originalText || label;
        }
    }

    loginButton?.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openModal();
    }, true);

    closeButton?.addEventListener("click", closeModal);

    modal.addEventListener("click", function (event) {
        if (event.target === modal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && !modal.hidden) {
            closeModal();
        }
    });

    loginTab?.addEventListener("click", showLoginForm);
    registerTab?.addEventListener("click", showRegisterForm);

    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!window.FARWA_AUTH) {
            showMessage("Authentication system is not available.", "error");
            return;
        }

        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;

        setLoading(loginForm, true);

        try {
            const result = await window.FARWA_AUTH.login(email, password);

            showMessage(
                result.message,
                result.success ? "success" : "error"
            );

            if (result.success) {
                loginForm.reset();
                await refreshAccount();
            }

        } catch (error) {
            showMessage(
                error.message || "Sign in failed. Please try again.",
                "error"
            );
        } finally {
            setLoading(loginForm, false, "Sign In");
        }
    });

    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (!window.FARWA_AUTH) {
            showMessage("Authentication system is not available.", "error");
            return;
        }

        const fullName = document.getElementById("registerName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        const role = document.getElementById("accountRole").value;

        setLoading(registerForm, true);

        try {
            const result = await window.FARWA_AUTH.register({
                fullName: fullName,
                email: email,
                password: password,
                role: role
            });

            showMessage(
                result.message,
                result.success ? "success" : "error"
            );

            if (result.success) {
                registerForm.reset();
                showLoginForm();
            }

        } catch (error) {
            showMessage(
                error.message || "Registration failed. Please try again.",
                "error"
            );
        } finally {
            setLoading(registerForm, false, "Create Account");
        }
    });

    document.getElementById("forgotPassword")?.addEventListener(
        "click",
        async function () {

            if (!window.FARWA_AUTH) {
                showMessage("Authentication system is not available.", "error");
                return;
            }

            const email = document.getElementById("loginEmail").value.trim();

            if (!email) {
                showMessage("Please enter your email address first.", "error");
                return;
            }

            try {
                const result = await window.FARWA_AUTH.resetPassword(email);

                showMessage(
                    result.message,
                    result.success ? "success" : "error"
                );

            } catch (error) {
                showMessage(
                    error.message || "Password reset could not be requested.",
                    "error"
                );
            }
        }
    );

    async function refreshAccount() {
        if (!window.FARWA_AUTH) return;

        try {
            const result = await window.FARWA_AUTH.getUser();

            if (result && result.success && result.user) {
                if (accountEmail) {
                    accountEmail.textContent = result.user.email || "";
                }

                showAccount();
                showMessage("You are signed in successfully.", "success");

            } else {
                if (accountBox) {
                    accountBox.hidden = true;
                    accountBox.style.display = "none";
                }

                showLoginForm();
            }

        } catch (error) {
            console.error("Account refresh failed:", error);
            showLoginForm();
        }
    }

    logoutButton?.addEventListener("click", async function () {

        if (!window.FARWA_AUTH) return;

        logoutButton.disabled = true;

        try {
            const result = await window.FARWA_AUTH.logout();

            showMessage(
                result.message,
                result.success ? "success" : "error"
            );

            if (result.success) {
                loginForm.reset();
                registerForm.reset();
                showLoginForm();
            }

        } catch (error) {
            showMessage(error.message || "Sign out failed.", "error");
        } finally {
            logoutButton.disabled = false;
        }
    });

    // Initial form state
    showLoginForm();

    if (accountBox) {
        accountBox.hidden = true;
        accountBox.style.display = "none";
    }

    refreshAccount();

});
