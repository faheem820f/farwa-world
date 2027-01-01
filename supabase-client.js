"use strict";

/*

* FARWA WORLD — SUPABASE CLIENT
* Shared connection for the real production backend.
* Uses the public Publishable Key only.
  */

(function () {
if (window.FARWA_SUPABASE_READY) return;

const config = window.FARWA_CONFIG;

if (!config || !config.supabase) {
    console.error("Farwa World: Supabase configuration is missing.");
    return;
}

const SUPABASE_URL = config.supabase.url;
const SUPABASE_KEY = config.supabase.publishableKey;

if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error("Farwa World: Supabase URL or Publishable Key is missing.");
    return;
}

let client = null;
let loadingScript = null;

function loadSupabaseLibrary() {
    if (window.supabase?.createClient) {
        return Promise.resolve();
    }

    if (loadingScript) return loadingScript;

    loadingScript = new Promise((resolve, reject) => {
        const script = document.createElement("script");

        script.src =
            "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";

        script.async = true;

        script.onload = () => {
            if (window.supabase?.createClient) {
                resolve();
            } else {
                reject(new Error("Supabase library could not initialize."));
            }
        };

        script.onerror = () => {
            reject(new Error("Could not load Supabase library."));
        };

        document.head.appendChild(script);
    });

    return loadingScript;
}

async function initialize() {
    await loadSupabaseLibrary();

    if (!client) {
        client = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_KEY,
            {
                auth: {
                    autoRefreshToken: true,
                    persistSession: true,
                    detectSessionInUrl: true,
                    storage: window.localStorage
                },
                global: {
                    headers: {
                        "X-Client-Info": "farwa-world-web"
                    }
                }
            }
        );
    }

    window.FARWA_SUPABASE = client;

    console.info("Farwa World: Supabase connection initialized.");

    return client;
}

window.FARWA_SUPABASE_READY = initialize();

window.FARWA_DB = {
    ready: window.FARWA_SUPABASE_READY,

    async getClient() {
        return await window.FARWA_SUPABASE_READY;
    },

    async getCurrentUser() {
        const db = await this.getClient();
        const { data, error } = await db.auth.getUser();

        if (error) throw error;

        return data.user;
    },

    async getSession() {
        const db = await this.getClient();
        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        return data.session;
    },

    async signUp(email, password, fullName) {
        const db = await this.getClient();

        return await db.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName
                }
            }
        });
    },

    async signIn(email, password) {
        const db = await this.getClient();

        return await db.auth.signInWithPassword({
            email,
            password
        });
    },

    async signOut() {
        const db = await this.getClient();
        return await db.auth.signOut();
    },

    onAuthStateChange(callback) {
        if (typeof callback !== "function") {
            throw new TypeError("A callback function is required.");
        }

        return this.getClient().then(db =>
            db.auth.onAuthStateChange(callback)
        );
    }
};

window.FARWA_SUPABASE_READY.catch(error => {
    console.error("Farwa World Supabase initialization failed:", error);

    window.dispatchEvent(
        new CustomEvent("farwa:supabase-error", {
            detail: { message: error.message }
        })
    );
});

})();
