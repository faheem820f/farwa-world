import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get(
  "SUPABASE_SERVICE_ROLE_KEY",
)!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders,
  });
}

function fail(message: string, status = 400) {
  return response({
    success: false,
    error: message,
  }, status);
}

function cleanText(value: unknown, maxLength = 150): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function generateCourierNumber(): string {
  const random = crypto.randomUUID()
    .replaceAll("-", "")
    .slice(0, 12)
    .toUpperCase();

  return `FWC-${random}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  if (req.method !== "POST") {
    return fail("Only POST requests are allowed.", 405);
  }

  try {
    if (
      !SUPABASE_URL ||
      !SUPABASE_ANON_KEY ||
      !SUPABASE_SERVICE_ROLE_KEY
    ) {
      return fail("Server configuration is incomplete.", 500);
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return fail("Authentication is required.", 401);
    }

    const token = authorization.substring(7).trim();

    if (!token) {
      return fail("Invalid authentication token.", 401);
    }

    // Verify the user's JWT using Supabase Auth.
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
      return fail("Your session is invalid or expired.", 401);
    }

    // Service-role client is used only inside this trusted function.
    const admin = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY,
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

    const action = body.action;

    // -----------------------------------------------------
    // FOUNDER AUTHORIZATION
    // -----------------------------------------------------

    async function requireFounder(): Promise<boolean> {
      const { data, error } = await admin.rpc(
        "fw_is_platform_founder",
        {
          p_user_id: user.id,
        },
      );

      if (error) {
        console.error("Founder verification error:", error.message);
        throw new Error("Founder authorization could not be verified.");
      }

      return data === true;
    }

    // -----------------------------------------------------
    // 1. COURIER REGISTRATION
    // -----------------------------------------------------

    if (action === "register") {
      const fullName = cleanText(body.full_name, 120);
      const phone = cleanText(body.phone, 30);
      const country = cleanText(body.country, 80);
      const city = cleanText(body.city, 80);

      if (fullName.length < 3) {
        return fail("Please enter a valid full name.");
      }

      if (phone.length < 7) {
        return fail("Please enter a valid phone number.");
      }

      const courierNumber = generateCourierNumber();

      const { data, error } = await admin.rpc(
        "fw_register_courier",
        {
          p_user_id: user.id,
          p_courier_number: courierNumber,
          p_full_name: fullName,
          p_phone: phone,
          p_country: country || null,
          p_city: city || null,
        },
      );

      if (error) {
        console.error("Courier registration error:", error.message);

        if (error.code === "23505") {
          return fail("A courier profile already exists for this account.", 409);
        }

        return fail("Courier registration could not be completed.", 400);
      }

      return response({
        success: true,
        message: "Courier registration submitted for verification.",
        courier: data,
      });
    }

    // -----------------------------------------------------
    // 2. UPDATE OWN AVAILABILITY
    // -----------------------------------------------------

    if (action === "set_availability") {
      if (typeof body.is_available !== "boolean") {
        return fail("A valid availability value is required.");
      }

      const { data: courier, error: courierError } = await admin
        .from("fw_couriers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (courierError || !courier) {
        return fail("Courier profile was not found.", 404);
      }

      const { data, error } = await admin.rpc(
        "fw_set_courier_availability",
        {
          p_courier_id: courier.id,
          p_available: body.is_available,
        },
      );

      if (error) {
        console.error("Availability update error:", error.message);
        return fail("Availability could not be updated.", 400);
      }

      return response({
        success: true,
        message: "Courier availability updated.",
        result: data,
      });
    }

    // -----------------------------------------------------
    // FOUNDER-ONLY ACTIONS
    // -----------------------------------------------------

    if (
      action === "review" ||
      action === "assign"
    ) {
      const isFounder = await requireFounder();

      if (!isFounder) {
        return fail("Founder permission is required.", 403);
      }
    }

    // -----------------------------------------------------
    // 3. FOUNDER REVIEWS COURIER
    // -----------------------------------------------------

    if (action === "review") {
      const courierId = cleanText(body.courier_id, 50);
      const status = cleanText(body.status, 30);
      const note = cleanText(body.review_note, 500);

      if (!courierId) {
        return fail("Courier ID is required.");
      }

      if (!["verified", "rejected", "suspended"].includes(status)) {
        return fail("Invalid courier review status.");
      }

      const { data, error } = await admin.rpc(
        "fw_review_courier",
        {
          p_courier_id: courierId,
          p_status: status,
          p_review_note: note || null,
          p_reviewer_id: user.id,
        },
      );

      if (error) {
        console.error("Courier review error:", error.message);
        return fail("Courier review could not be completed.", 400);
      }

      return response({
        success: true,
        message: `Courier status updated to ${status}.`,
        result: data,
      });
    }

    // -----------------------------------------------------
    // 4. FOUNDER ASSIGNS COURIER TO DELIVERY
    // -----------------------------------------------------

    if (action === "assign") {
      const deliveryId = cleanText(body.delivery_id, 50);
      const courierId = cleanText(body.courier_id, 50);

      if (!deliveryId || !courierId) {
        return fail("Delivery ID and courier ID are required.");
      }

      const { data, error } = await admin.rpc(
        "fw_assign_verified_courier",
        {
          p_delivery_id: deliveryId,
          p_courier_id: courierId,
          p_assigned_by: user.id,
        },
      );

      if (error) {
        console.error("Courier assignment error:", error.message);
        return fail("Courier could not be assigned.", 400);
      }

      return response({
        success: true,
        message: "Verified courier assigned successfully.",
        assignment: data,
      });
    }

    // -----------------------------------------------------
    // UNKNOWN ACTION
    // -----------------------------------------------------

    return fail("Unsupported courier management action.", 400);

  } catch (error) {
    console.error("Courier management error:", error);

    return fail(
      error instanceof Error
        ? error.message
        : "An unexpected server error occurred.",
      500,
    );
  }
});
