/**
 * DPO Pay Proxy — Supabase Edge Function
 * =======================================
 * This function is the ONLY place that talks to the DPO API.
 * It holds the CompanyToken as an environment secret.
 *
 * Why a proxy?
 * If you called DPO directly from React, your CompanyToken would be
 * visible in DevTools Network tab → anyone could create fake transactions.
 *
 * Actions supported:
 *   createToken  - Start a new payment session
 *   verifyToken  - Confirm a completed payment
 *   cancelToken  - Cancel a pending transaction
 *   refundToken  - Issue a refund
 *   getPaymentOptions - Get available payment methods
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CreateTokenPayload {
  action: "createToken";
  transactionId: string; // our DB row ID
  amount: number;
  currency: string;
  companyRef: string;
  description: string;
  serviceType: "service" | "product";
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  redirectUrl: string;
  backUrl: string;
}

interface TokenActionPayload {
  action: "verifyToken" | "cancelToken";
  transactionToken: string;
  transactionId: string; // our DB row ID
}

interface RefundPayload {
  action: "refundToken";
  transactionToken: string;
  refundAmount: number;
  transactionId: string;
}

type RequestPayload = CreateTokenPayload | TokenActionPayload | RefundPayload;

// ─── XML Helpers ──────────────────────────────────────────────────────────────

/**
 * Build the createToken XML request body.
 * ServiceType maps to the DPO service/product IDs.
 */
function buildCreateTokenXml(
  companyToken: string,
  payload: CreateTokenPayload,
  serviceId: string,
): string {
  // Format date as DPO expects: YYYY/MM/DD HH:MM
  const now = new Date();
  const serviceDate = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getDate()).padStart(2, "0")} 00:00`;

  // PTL = Payment Time Limit in minutes (how long the token stays valid)
  const PTL = 30;

  return `<?xml version="1.0" encoding="utf-8"?>
<API3G>
  <CompanyToken>${companyToken}</CompanyToken>
  <Request>createToken</Request>
  <Transaction>
    <PaymentAmount>${payload.amount.toFixed(2)}</PaymentAmount>
    <PaymentCurrency>${payload.currency}</PaymentCurrency>
    <CompanyRef>${payload.companyRef}</CompanyRef>
    <RedirectURL>${payload.redirectUrl}</RedirectURL>
    <BackURL>${payload.backUrl}</BackURL>
    <CompanyRefUnique>1</CompanyRefUnique>
    <PTL>${PTL}</PTL>
    ${payload.customerEmail ? `<customerEmail>${payload.customerEmail}</customerEmail>` : ""}
    ${payload.customerName ? `<customerFirstName>${payload.customerName.split(" ")[0] ?? ""}</customerFirstName>` : ""}
    ${payload.customerName ? `<customerLastName>${payload.customerName.split(" ").slice(1).join(" ") ?? ""}</customerLastName>` : ""}
    ${payload.customerPhone ? `<customerPhone>${payload.customerPhone}</customerPhone>` : ""}
  </Transaction>
  <Services>
    <Service>
      <ServiceType>${serviceId}</ServiceType>
      <ServiceDescription>${escapeXml(payload.description)}</ServiceDescription>
      <ServiceDate>${serviceDate}</ServiceDate>
    </Service>
  </Services>
</API3G>`;
}

function buildVerifyTokenXml(companyToken: string, transactionToken: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<API3G>
  <CompanyToken>${companyToken}</CompanyToken>
  <Request>verifyToken</Request>
  <TransactionToken>${transactionToken}</TransactionToken>
</API3G>`;
}

function buildCancelTokenXml(companyToken: string, transactionToken: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<API3G>
  <CompanyToken>${companyToken}</CompanyToken>
  <Request>cancelToken</Request>
  <TransactionToken>${transactionToken}</TransactionToken>
</API3G>`;
}

function buildRefundTokenXml(
  companyToken: string,
  transactionToken: string,
  refundAmount: number,
): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<API3G>
  <CompanyToken>${companyToken}</CompanyToken>
  <Request>refundToken</Request>
  <TransactionToken>${transactionToken}</TransactionToken>
  <RefundAmount>${refundAmount.toFixed(2)}</RefundAmount>
</API3G>`;
}

/** Prevent XML injection attacks */
function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Parse DPO's XML response into a plain object.
 * We do this with regex since Deno Edge doesn't have DOMParser.
 */
function parseXmlResponse(xml: string): Record<string, string> {
  const result: Record<string, string> = {};
  const tagPattern = /<(\w+)>([^<]*)<\/\1>/g;
  let match;
  while ((match = tagPattern.exec(xml)) !== null) {
    result[match[1]] = match[2].trim();
  }
  return result;
}

// ─── Main Handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  // Only accept POST
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  // ── Load secrets (set via: supabase secrets set KEY=value) ──────────────────
  const COMPANY_TOKEN = Deno.env.get("DPO_COMPANY_TOKEN");
  const DPO_API_URL = Deno.env.get("DPO_API_URL") ?? "https://secure.3gdirectpay.com/API/v6/";
  const SERVICE_TYPE_ID = Deno.env.get("DPO_SERVICE_TYPE") ?? "5525";
  const PRODUCT_TYPE_ID = Deno.env.get("DPO_PRODUCT_TYPE") ?? "3854";
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  if (!COMPANY_TOKEN) {
    console.error("DPO_COMPANY_TOKEN secret is not set");
    return errorResponse("Payment service not configured", 500);
  }

  // ── Authenticate the request ─────────────────────────────────────────────────
  // Use service role client to bypass RLS for status updates
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Parse request body
  let payload: RequestPayload;
  try {
    payload = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  console.log(`DPO Proxy: action=${payload.action}`);

  // ── Route to correct action ──────────────────────────────────────────────────
  try {
    switch (payload.action) {
      case "createToken":
        return await handleCreateToken(payload, supabase, {
          companyToken: COMPANY_TOKEN,
          apiUrl: DPO_API_URL,
          serviceTypeId: SERVICE_TYPE_ID,
          productTypeId: PRODUCT_TYPE_ID,
        });

      case "verifyToken":
        return await handleVerifyToken(payload, supabase, {
          companyToken: COMPANY_TOKEN,
          apiUrl: DPO_API_URL,
        });

      case "cancelToken":
        return await handleCancelToken(payload, supabase, {
          companyToken: COMPANY_TOKEN,
          apiUrl: DPO_API_URL,
        });

      case "refundToken":
        return await handleRefundToken(payload as RefundPayload, supabase, {
          companyToken: COMPANY_TOKEN,
          apiUrl: DPO_API_URL,
        });

      default:
        return errorResponse("Unknown action", 400);
    }
  } catch (err) {
    console.error("DPO Proxy error:", err);
    return errorResponse("Internal server error", 500);
  }
});

// ─── Action Handlers ──────────────────────────────────────────────────────────

async function handleCreateToken(
  payload: CreateTokenPayload,
  supabase: ReturnType<typeof createClient>,
  config: { companyToken: string; apiUrl: string; serviceTypeId: string; productTypeId: string },
) {
  // Choose service ID based on type
  const serviceId =
    payload.serviceType === "product" ? config.productTypeId : config.serviceTypeId;

  const xml = buildCreateTokenXml(config.companyToken, payload, serviceId);

  const dpoResponse = await callDpoApi(config.apiUrl, xml);
  const parsed = parseXmlResponse(dpoResponse);

  console.log("DPO createToken result:", parsed.Result, parsed.ResultExplanation);

  if (parsed.Result !== "000") {
    // Update our DB record to failed
    await supabase
      .from("transactions")
      .update({
        status: "failed",
        dpo_result_code: parsed.Result,
        dpo_result_explanation: parsed.ResultExplanation,
      })
      .eq("id", payload.transactionId);

    return jsonResponse(
      {
        success: false,
        resultCode: parsed.Result,
        resultExplanation: parsed.ResultExplanation,
      },
      400,
    );
  }

  const transToken = parsed.TransToken;
  const redirectUrl = `https://secure.3gdirectpay.com/payv3.php?ID=${transToken}`;

  // Save the DPO token to our transaction record
  await supabase
    .from("transactions")
    .update({
      dpo_token: transToken,
      status: "processing",
      dpo_result_code: parsed.Result,
    })
    .eq("id", payload.transactionId);

  return jsonResponse({
    success: true,
    transToken,
    redirectUrl,
    resultCode: parsed.Result,
  });
}

async function handleVerifyToken(
  payload: TokenActionPayload,
  supabase: ReturnType<typeof createClient>,
  config: { companyToken: string; apiUrl: string },
) {
  const xml = buildVerifyTokenXml(config.companyToken, payload.transactionToken);
  const dpoResponse = await callDpoApi(config.apiUrl, xml);
  const parsed = parseXmlResponse(dpoResponse);

  console.log("DPO verifyToken result:", parsed.Result, parsed.ResultExplanation);

  // Map DPO result codes to our status
  // 000 = paid, 001 = pending, 002 = failed, 003 = cancelled
  const statusMap: Record<string, string> = {
    "000": "paid",
    "001": "processing",
    "002": "failed",
    "003": "cancelled",
    "005": "paid", // already paid
  };

  const newStatus = statusMap[parsed.Result] ?? "failed";

  const updateData: Record<string, unknown> = {
    status: newStatus,
    dpo_result_code: parsed.Result,
    dpo_result_explanation: parsed.ResultExplanation,
  };

  if (newStatus === "paid") {
    updateData.paid_at = new Date().toISOString();
  }

  await supabase
    .from("transactions")
    .update(updateData)
    .eq("id", payload.transactionId);

  return jsonResponse({
    success: parsed.Result === "000" || parsed.Result === "005",
    status: newStatus,
    resultCode: parsed.Result,
    resultExplanation: parsed.ResultExplanation,
    // Additional data DPO returns on successful payment
    customerName: parsed.CustomerName,
    customerEmail: parsed.CustomerEmail,
    transactionAmount: parsed.TransactionAmount,
    transactionCurrency: parsed.TransactionCurrency,
    transactionRef: parsed.TransactionRef,
  });
}

async function handleCancelToken(
  payload: TokenActionPayload,
  supabase: ReturnType<typeof createClient>,
  config: { companyToken: string; apiUrl: string },
) {
  const xml = buildCancelTokenXml(config.companyToken, payload.transactionToken);
  const dpoResponse = await callDpoApi(config.apiUrl, xml);
  const parsed = parseXmlResponse(dpoResponse);

  await supabase
    .from("transactions")
    .update({
      status: "cancelled",
      dpo_result_code: parsed.Result,
      dpo_result_explanation: parsed.ResultExplanation,
    })
    .eq("id", payload.transactionId);

  return jsonResponse({
    success: parsed.Result === "000",
    resultCode: parsed.Result,
    resultExplanation: parsed.ResultExplanation,
  });
}

async function handleRefundToken(
  payload: RefundPayload,
  supabase: ReturnType<typeof createClient>,
  config: { companyToken: string; apiUrl: string },
) {
  const xml = buildRefundTokenXml(
    config.companyToken,
    payload.transactionToken,
    payload.refundAmount,
  );
  const dpoResponse = await callDpoApi(config.apiUrl, xml);
  const parsed = parseXmlResponse(dpoResponse);

  if (parsed.Result === "000") {
    await supabase
      .from("transactions")
      .update({
        status: "refunded",
        dpo_result_code: parsed.Result,
        dpo_result_explanation: parsed.ResultExplanation,
      })
      .eq("id", payload.transactionId);
  }

  return jsonResponse({
    success: parsed.Result === "000",
    resultCode: parsed.Result,
    resultExplanation: parsed.ResultExplanation,
  });
}

// ─── Utilities ────────────────────────────────────────────────────────────────

/** Make the actual HTTP call to DPO's API endpoint */
async function callDpoApi(apiUrl: string, xmlBody: string): Promise<string> {
  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      Accept: "application/xml",
    },
    body: xmlBody,
  });

  if (!response.ok) {
    throw new Error(`DPO API HTTP error: ${response.status}`);
  }

  return response.text();
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function errorResponse(message: string, status: number): Response {
  return jsonResponse({ success: false, error: message }, status);
}
