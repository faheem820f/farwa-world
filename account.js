"use strict";

/**

* FARWA WORLD
* Real Account & Session Manager
* 
* Requires:
* config.js
* supabase-client.js
  */

(function () {
if (window.FARWA_ACCOUNT) return;

let currentUser = null;
let currentProfile = null;
let authSubscription = null;
let initializationPromise = null;

const listeners = new Set();

function notify() {
    const state = getState();

    listeners.forEach(callback => {
        try {
            callback(state);
        } catch (error) {
            console.error("Account listener error:", error);
        }
    });

    window.dispatchEvent(
        new CustomEvent("farwa:account-changed", {
            detail: state
        })
    );
}

function getState() {
    return {
        authenticated: Boolean(currentUser),
        user: currentUser,
        profile: currentProfile,
        role: currentProfile?.role || null
    };
}

async function getDatabase() {
    if (!window.FARWA_DB) {
        throw new Error("Supabase client is not loaded.");
    }

    return await window.FARWA_DB.getClient();
}

async function loadProfile(userId) {
    const db = await getDatabase();

    const { data, error } = await db
        .from("profiles")
        .select("id, display_name, role, created_at")
        .eq("id", userId)
        .maybeSingle();

    if (error) throw error;

    currentProfile = data || null;

    if (!currentProfile) {
        console.warn("Account profile has not been created yet.");
    }

    return currentProfile;
}

async function refresh() {
    const db = await getDatabase();

    const { data, error } = await db.auth.getUser();

    if (error && error.name !== "AuthSessionMissingError") {
        throw error;
    }

    currentUser = data?.user || null;
    currentProfile = null;

    if (currentUser) {
        await loadProfile(currentUser.id);
    }

    notify();

    return getState();
}

async function initialize() {
    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = (async () => {
        const db = await getDatabase();

        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        currentUser = data.session?.user || null;

        if (currentUser) {
            await loadProfile(currentUser.id);
        }

        if (!authSubscription) {
            const result = db.auth.onAuthStateChange(
                async (event, session) => {
                    currentUser = session?.user || null;
                    currentProfile = null;

                    if (currentUser) {
                        try {
                            await loadProfile(currentUser.id);
                        } catch (error) {
                            console.error(
                                "Could not load account profile:",
                                error
                            );
                        }
                    }

                    notify();
                }
            );

            authSubscription =
                result.data?.subscription || null;
        }

        notify();

        return getState();
    })();

    try {
        return await initializationPromise;
    } catch (error) {
        initializationPromise = null;
        throw error;
    }
}

window.FARWA_ACCOUNT = {
    ready: initialize(),

    initialize,

    getState,

    async getUser() {
        await initialize();
        return currentUser;
    },

    async getProfile() {
        await initialize();
        return currentProfile;
    },

    async isAuthenticated() {
        await initialize();
        return Boolean(currentUser);
    },

    async refresh() {
        await initialize();
        return refresh();
    },

    async requireLogin() {
        await initialize();

        if (!currentUser) {
            window.location.href = "auth.html";
            return false;
        }

        return true;
    },

    async logout() {
        const db = await getDatabase();

        const { error } = await db.auth.signOut();

        if (error) throw error;

        currentUser = null;
        currentProfile = null;

        notify();

        window.location.href = "auth.html";
    },

    subscribe(callback) {
        if (typeof callback !== "function") {
            throw new TypeError("Callback must be a function.");
        }

        listeners.add(callback);

        callback(getState());

        return function unsubscribe() {
            listeners.delete(callback);
        };
    }
};

window.FARWA_ACCOUNT.ready.catch(error => {
    console.error("Farwa World account initialization failed:", error);
});

})();
