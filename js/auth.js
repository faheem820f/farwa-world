"use strict";

/* =========================================
   FARWA WORLD
   CENTRAL SUPABASE AUTHENTICATION SYSTEM
========================================= */

(function () {

    const FARWA_AUTH = {

        client: null,

        // INITIALIZE
        async init() {

            if (
                !window.FARWA_DB ||
                typeof window.FARWA_DB.getClient !== "function"
            ) {
                throw new Error(
                    "Farwa World database connection is unavailable."
                );
            }

            this.client = window.FARWA_DB.getClient();

            if (!this.client) {
                throw new Error(
                    "Could not initialize authentication."
                );
            }

            return this.client;
        },


        // GET CLIENT
        async getClient() {

            if (!this.client) {
                await this.init();
            }

            return this.client;
        },


        // REGISTER NEW USER
        async register(userData = {}) {

            try {

                const {
                    email,
                    password,
                    fullName
                } = userData;

                if (!email || !password || !fullName) {
                    throw new Error(
                        "Please complete all required fields."
                    );
                }

                if (password.length < 8) {
                    throw new Error(
                        "Password must be at least 8 characters."
                    );
                }

                const client = await this.getClient();

                const { data, error } =
                    await client.auth.signUp({

                        email: email.trim(),

                        password: password,

                        options: {
                            data: {
                                full_name: fullName.trim()
                            },

                            emailRedirectTo:
                                window.location.origin +
                                window.location.pathname
                                    .replace(/[^/]*$/, "") +
                                "auth.html"
                        }

                    });

                if (error) throw error;

                return {
                    success: true,

                    message: data.session
                        ? "Account created successfully."
                        : "Please check your email to confirm your account.",

                    user: data.user,

                    session: data.session
                };

            } catch (error) {

                console.error(
                    "Farwa World registration error:",
                    error
                );

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // LOGIN USER
        async login(email, password) {

            try {

                if (!email || !password) {
                    throw new Error(
                        "Please enter your email and password."
                    );
                }

                const client = await this.getClient();

                const { data, error } =
                    await client.auth.signInWithPassword({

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

                console.error(
                    "Farwa World login error:",
                    error
                );

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // GOOGLE LOGIN
        async loginWithGoogle() {

            try {

                const client = await this.getClient();

                const { data, error } =
                    await client.auth.signInWithOAuth({

                        provider: "google",

                        options: {
                            redirectTo:
                                window.location.origin +
                                window.location.pathname
                        }

                    });

                if (error) throw error;

                return {
                    success: true,
                    data: data
                };

            } catch (error) {

                console.error(
                    "Google authentication error:",
                    error
                );

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // SEND PHONE OTP
        async sendPhoneOTP(phone) {

            try {

                if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
                    throw new Error(
                        "Enter a valid international phone number."
                    );
                }

                const client = await this.getClient();

                const { error } =
                    await client.auth.signInWithOtp({

                        phone: phone

                    });

                if (error) throw error;

                return {
                    success: true,
                    message: "Verification code sent."
                };

            } catch (error) {

                console.error(
                    "Phone OTP error:",
                    error
                );

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // VERIFY PHONE OTP
        async verifyPhoneOTP(phone, token) {

            try {

                if (!phone || !token) {
                    throw new Error(
                        "Phone number and verification code are required."
                    );
                }

                const client = await this.getClient();

                const { data, error } =
                    await client.auth.verifyOtp({

                        phone: phone,

                        token: token,

                        type: "sms"

                    });

                if (error) throw error;

                return {
                    success: true,
                    message: "Phone verified successfully.",
                    user: data.user,
                    session: data.session
                };

            } catch (error) {

                console.error(
                    "Phone verification error:",
                    error
                );

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // LOGOUT USER
        async logout() {

            try {

                const client = await this.getClient();

                const { error } =
                    await client.auth.signOut();

                if (error) throw error;

                return {
                    success: true,
                    message: "You have been logged out."
                };

            } catch (error) {

                console.error(
                    "Farwa World logout error:",
                    error
                );

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // GET CURRENT USER
        async getUser() {

            try {

                const client = await this.getClient();

                const { data, error } =
                    await client.auth.getUser();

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


        // GET CURRENT SESSION
        async getSession() {

            try {

                const client = await this.getClient();

                const { data, error } =
                    await client.auth.getSession();

                if (error) throw error;

                return {
                    success: true,
                    session: data.session
                };

            } catch (error) {

                return {
                    success: false,
                    session: null,
                    message: error.message
                };

            }

        },


        // PASSWORD RESET
        async resetPassword(email) {

            try {

                if (!email) {
                    throw new Error(
                        "Please enter your email address."
                    );
                }

                const client = await this.getClient();

                const redirectTo =
                    window.location.origin +
                    window.location.pathname
                        .replace(/[^/]*$/, "") +
                    "auth.html";

                const { error } =
                    await client.auth.resetPasswordForEmail(
                        email.trim(),
                        {
                            redirectTo: redirectTo
                        }
                    );

                if (error) throw error;

                return {
                    success: true,
                    message: "Password recovery email requested."
                };

            } catch (error) {

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // UPDATE PASSWORD
        async updatePassword(newPassword) {

            try {

                if (!newPassword || newPassword.length < 8) {
                    throw new Error(
                        "Password must be at least 8 characters."
                    );
                }

                const client = await this.getClient();

                const { error } =
                    await client.auth.updateUser({

                        password: newPassword

                    });

                if (error) throw error;

                return {
                    success: true,
                    message: "Password updated successfully."
                };

            } catch (error) {

                return {
                    success: false,
                    message: error.message
                };

            }

        },


        // AUTH STATE LISTENER
        async onAuthStateChange(callback) {

            try {

                const client = await this.getClient();

                return client.auth.onAuthStateChange(
                    callback
                );

            } catch (error) {

                console.error(
                    "Authentication listener error:",
                    error
                );

                return null;

            }

        }

    };


    // GLOBAL ACCESS
    window.FARWA_AUTH = FARWA_AUTH;


    // INITIALIZE
    FARWA_AUTH.init()
        .then(() => {
            console.log(
                "Farwa World Authentication System initialized."
            );
        })
        .catch(error => {
            console.error(
                "Farwa World Authentication initialization failed:",
                error
            );
        });

})();
