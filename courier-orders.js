/**
 * Farwa World
 * Courier Orders API
 *
 * This module communicates with the secure
 * courier-dashboard Supabase Edge Function.
 *
 * No service-role key is used in the browser.
 */

(function () {
  "use strict";

  const FUNCTION_NAME = "courier-dashboard";

  function getSupabase() {
    if (
      !window.FARWA_DB ||
      typeof window.FARWA_DB.getClient !== "function"
    ) {
      throw new Error("Supabase client is not available.");
    }

    return window.FARWA_DB.getClient();
  }

  async function invoke(action, payload = {}) {
    const supabase = getSupabase();

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("Please sign in to continue.");
    }

    const { data, error } = await supabase.functions.invoke(
      FUNCTION_NAME,
      {
        body: {
          action,
          ...payload,
        },
      }
    );

    if (error) {
      throw new Error(
        error.message || "Courier service request failed."
      );
    }

    if (!data || data.success !== true) {
      throw new Error(
        data?.error || "Unable to complete the request."
      );
    }

    return data;
  }

  // ---------------------------------------------
  // LOAD COURIER DASHBOARD AND ASSIGNED ORDERS
  // ---------------------------------------------

  async function loadOrders() {
    const result = await invoke("get_dashboard");

    return {
      courier: result.courier || null,
      orders: Array.isArray(result.orders)
        ? result.orders
        : [],
      totalOrders: Number(result.total_orders || 0),
      message: result.message || null,
    };
  }

  // ---------------------------------------------
  // SET COURIER ONLINE / OFFLINE
  // ---------------------------------------------

  async function setAvailability(isAvailable) {
    if (typeof isAvailable !== "boolean") {
      throw new Error(
        "Availability must be true or false."
      );
    }

    return await invoke("set_availability", {
      is_available: isAvailable,
    });
  }

  // ---------------------------------------------
  // FORMAT ORDER DATE
  // ---------------------------------------------

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  // ---------------------------------------------
  // SAFE STATUS LABEL
  // ---------------------------------------------

  function getStatusLabel(status) {
    const labels = {
      pending: "Pending",
      assigned: "Assigned",
      accepted: "Accepted",
      picked_up: "Picked Up",
      in_transit: "In Transit",
      delivered: "Delivered",
      cancelled: "Cancelled",
      failed: "Delivery Failed",
      failed_delivery: "Delivery Failed",
    };

    return labels[String(status || "").toLowerCase()]
      || "Processing";
  }

  // ---------------------------------------------
  // PUBLIC API
  // ---------------------------------------------

  window.FARWA_COURIER_ORDERS = Object.freeze({
    loadOrders,
    setAvailability,
    formatDate,
    getStatusLabel,
  });

})();
