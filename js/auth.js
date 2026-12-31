"use strict";

/* =========================================
   FARWA WORLD
   SUPABASE AUTHENTICATION SYSTEM
   Registration, Login, Logout
========================================= */

(function () {

    const CONFIG = window.FARWA_CONFIG;

    if (!CONFIG || !CONFIG.supabase) {
        console.error("Farwa World: Supabase configuration missing.");
        return;
    }

    if (!window.supabase || !window.supabase.createClient) {
        console.error("Farwa World: Supabase SDK not loaded.");
        return;
    }

    const supabaseClient = window.supabase.createClient(
        CONFIG.supabase.url,
        CONFIG.supabase.publishableKey
    );

    window.FARWA_AUTH = {

        client: supabaseClient,

        /* REGISTER NEW USER */

        async register(userData) {

            try {

                const {
                    email,
                    password,
                    fullName,
                    role
                } = userData;

                if (!email || !password || !fullName) {
                    throw new Error("Please complete all required fields.");
                }

                if (password.length < 8) {
                    throw new Error("Password must be at least 8 characters.");
                }

                if (!["buyer", "seller"].includes(role)) {
                    throw new Error("Please select a valid account type.");
                }

                const { data, error } =
                    await supabaseClient.auth.signUp({

                        email: email.trim(),

                        password: password,

                        options: {
                            data: {
                                full_name: fullName.trim(),
                                requested_role: role
                            }
                        }

                    });

                if (error) throw error;

                return {
                    success: true,
                    message: data.session
                        ? "Account created successfully."
                        : "Please check your email to confirm your account.",
                    user: data.user
                };

            } catch (error) {

                return {
                    success: false,
                    message: error.message
                };

            }

        },

        /* LOGIN USER */

        async login(email, password) {

            try {

                const { data, error } =
                    await supabaseClient.auth.signInWithPassword({

                        email: email.trim(),
                        password: password

                    });

                if (error) throw error;

                return {
                    success: true,
                    message: "Login successful.",
                    user: data.user,
                    session: data.session
                };

            } catch (error) {

                return {
                    success: false,
                    message: error.message
                };

            }

        },

        /* LOGOUT USER */

        async logout() {

            try {

                const { error } =
                    await supabaseClient.auth.signOut();

                if (error) throw error;

                return {
                    success: true,
                    message: "You have been logged out."
                };

            } catch (error) {

                return {
                    success: false,
                    message: error.message
                };

            }

        },

        /* GET CURRENT USER */

        async getUser() {

            try {

                const { data, error } =
                    await supabaseClient.auth.getUser();

                if (error) throw error;

                return {
                    success: true,
                    user: data.user
                };

            } catch (error) {

                return {
                    success: false,
                    user: null,
                    message: error.message
                };

            }

        },

        /* GET CURRENT SESSION */

        async getSession() {

            const { data, error } =
                await supabaseClient.auth.getSession();

            if (error) {
                return {
                    success: false,
                    session: null,
                    message: error.message
                };
            }

            return {
                success: true,
                session: data.session
            };

        },

        /* PASSWORD RESET */

        async resetPassword(email) {

            try {

                const { error } =
                    await supabaseClient.auth.resetPasswordForEmail(
                        email.trim()
                    );

                if (error) throw error;

                return {
                    success: true,
                    message: "Password reset email sent."
                };

            } catch (error) {

                return {
                    success: false,
                    message: error.message
                };

            }

        }

    };

    console.log(
        "Farwa World Authentication System initialized."
    );

})();
