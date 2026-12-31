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

function hideAccount() {
    if (!accountBox) return;

    accountBox.hidden = true;
    accountBox.style.display = "none";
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
    hideAccount();

    loginTab?.classList.add("active");
    registerTab?.classList.remove("active");

    showMessage("");
}

function showRegisterForm() {
    setFormVisibility(loginForm, false);
    setFormVisibility(registerForm, true);
    hideAccount();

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

    loginTab?.classList.remove("active");
    registerTab?.classList.remove("active");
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

// LOGIN
loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!window.FARWA_AUTH) {
        showMessage("Authentication system is not available.", "error");
        return;
    }

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
        showMessage("Please enter your email and password.", "error");
        return;
    }

    setLoading(loginForm, true);

    try {
        const result = await window.FARWA_AUTH.login(email, password);

        if (result.success) {
            loginForm.reset();
            await refreshAccount();
        } else {
            showMessage(
                result.message || "Login failed. Please check your details.",
                "error"
            );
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

// REGISTER
registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!window.FARWA_AUTH) {
        showMessage("Authentication system is not available.", "error");
        return;
    }

    const nameField = document.getElementById("registerName");
    const emailField = document.getElementById("registerEmail");
    const passwordField = document.getElementById("registerPassword");
    const roleField = document.getElementById("accountRole");

    const fullName = nameField.value.trim();
    const email = emailField.value.trim();
    const password = passwordField.value;
    const role = roleField.value;

    if (!fullName) {
        showMessage("Please enter your full name.", "error");
        nameField.focus();
        return;
    }

    if (!emailField.checkValidity()) {
        showMessage("Please enter a valid email address.", "error");
        emailField.focus();
        return;
    }

    if (password.length < 8 || password.length > 100) {
        showMessage("Password must be between 8 and 100 characters.", "error");
        passwordField.focus();
        return;
    }

    setLoading(registerForm, true);

    try {
        const result = await window.FARWA_AUTH.register({
            fullName: fullName,
            email: email,
            password: password,
            role: role
        });

        if (!result.success) {
            showMessage(
                result.message || "Registration failed. Please try again.",
                "error"
            );
            return;
        }

        // Check whether Supabase has already created a signed-in session.
        let accountResult = null;

        try {
            accountResult = await window.FARWA_AUTH.getUser();
        } catch (error) {
            console.warn("Session is not available yet:", error);
        }

        if (accountResult && accountResult.success && accountResult.user) {
            registerForm.reset();

            if (accountEmail) {
                accountEmail.textContent = accountResult.user.email || email;
            }

            showAccount();
            showMessage("Your account has been created successfully.", "success");

        } else {
            // Email confirmation is required. Keep the user on Register.
            showMessage(
                "Registration received! Please open the confirmation link sent to " +
                email +
                ". After confirming your email, return to Farwa World and sign in if needed.",
                "success"
            );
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

// FORGOT PASSWORD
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

// REFRESH ACCOUNT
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
            hideAccount();
            showLoginForm();
        }

    } catch (error) {
        console.error("Account refresh failed:", error);
        showLoginForm();
    }
}

// LOGOUT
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

// INITIAL STATE
showLoginForm();
hideAccount();
refreshAccount();

});
