import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function respond(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders,
  });
}

function fail(message: string, status = 400) {
  return respond({ success: false, error: message }, status);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return fail("Only POST requests are allowed.", 405);
  }

  try {
    if (
      !SUPABASE_URL ||
      !SUPABASE_ANON_KEY ||
      !SERVICE_ROLE_KEY
    ) {
      return fail("Backend configuration is incomplete.", 500);
    }

    // --------------------------------------------------
    // 1. AUTHENTICATE USER
    // --------------------------------------------------

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return fail("Login is required.", 401);
    }

    const token = authorization.substring(7).trim();

    const authClient = createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    );

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return fail("Your login session is invalid.", 401);
    }

    // Trusted server-side database client.
    const admin = createClient(
      SUPABASE_URL,
      SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );

    const body = await req.json();

    if (!body || typeof body.action !== "string") {
      return fail("A valid action is required.");
    }

    // --------------------------------------------------
    // 2. GET COURIER PROFILE
    // --------------------------------------------------

    const { data: courier, error: courierError } = await admin
      .from("fw_couriers")
      .select(`
        id,
        user_id,
        courier_number,
        full_name,
        phone,
        country,
        city,
        verification_status,
        is_available,
        verified_at,
        created_at
      `)
      .eq("user_id", user.id)
      .maybeSingle();

    if (courierError) {
      console.error("Courier lookup:", courierError.message);
      return fail("Courier profile could not be loaded.", 500);
    }

    if (!courier) {
      return fail("Courier profile was not found.", 404);
    }

    // --------------------------------------------------
    // 3. UPDATE AVAILABILITY
    // --------------------------------------------------

    if (body.action === "set_availability") {
      if (typeof body.is_available !== "boolean") {
        return fail("A valid availability value is required.");
      }

      if (courier.verification_status !== "verified") {
        return fail(
          "Only verified couriers can change availability.",
          403,
        );
      }

      const { data, error } = await admin.rpc(
        "fw_set_courier_availability",
        {
          p_courier_id: courier.id,
          p_available: body.is_available,
        },
      );

      if (error) {
        console.error("Availability update:", error.message);
        return fail("Availability could not be updated.", 400);
      }

      return respond({
        success: true,
        message: "Availability updated successfully.",
        result: data,
      });
    }

    // --------------------------------------------------
    // 4. DASHBOARD DATA
    // --------------------------------------------------

    if (body.action !== "get_dashboard") {
      return fail("Unsupported dashboard action.");
    }

    // Unverified couriers never receive customer information.
    if (courier.verification_status !== "verified") {
      return respond({
        success: true,
        courier: {
          full_name: courier.full_name,
          courier_number: courier.courier_number,
          verification_status: courier.verification_status,
          is_available: false,
          country: courier.country,
          city: courier.city,
          verified_at: courier.verified_at,
        },
        orders: [],
        message:
          "Your courier profile is awaiting verification.",
      });
    }

    // --------------------------------------------------
    // 5. FETCH ONLY THIS COURIER'S DELIVERIES
    // --------------------------------------------------

    const { data: deliveries, error: deliveryError } = await admin
      .from("fw_order_deliveries")
      .select("*")
      .eq("courier_id", user.id)
      .order("assigned_at", { ascending: false })
      .limit(50);

    if (deliveryError) {
      console.error("Delivery lookup:", deliveryError.message);
      return fail("Delivery orders could not be loaded.", 500);
    }

    // --------------------------------------------------
    // 6. RETURN ONLY APPROVED DISPLAY FIELDS
    // --------------------------------------------------

    const safeOrders = (deliveries || []).map((delivery: any) => ({
      delivery_id: delivery.id ?? null,

      order_id: delivery.order_id ?? null,

      order_number:
        delivery.order_number ??
        delivery.order_id ??
        "—",

      delivery_status:
        delivery.delivery_status ?? "unknown",

      customer_name:
        delivery.customer_name ?? null,

      customer_phone:
        delivery.customer_phone ?? null,

      delivery_address:
        delivery.delivery_address ?? null,

      city:
        delivery.city ??
        delivery.delivery_city ??
        null,

      assigned_at:
        delivery.assigned_at ?? null,

      updated_at:
        delivery.updated_at ?? null,
    }));

    // --------------------------------------------------
    // 7. SUCCESS RESPONSE
    // --------------------------------------------------

    return respond({
      success: true,

      courier: {
        full_name: courier.full_name,
        courier_number: courier.courier_number,
        verification_status: courier.verification_status,
        is_available: courier.is_available,
        country: courier.country,
        city: courier.city,
        verified_at: courier.verified_at,
      },

      orders: safeOrders,

      total_orders: safeOrders.length,

      server_time: new Date().toISOString(),
    });

  } catch (error) {
    console.error("Courier dashboard error:", error);

    return fail(
      error instanceof Error
        ? error.message
        : "Unexpected server error.",
      500,
    );
  }
});
