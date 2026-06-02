/**
 * DPO Service Layer
 * =================
 * All DPO-related operations go through this module.
 * These functions call the Supabase Edge Function (not DPO directly).
 *
 * Usage pattern:
 *   1. dpoService.createPayment(...)   → creates DB row + DPO token
 *   2. Redirect user to DPO hosted page
 *   3. DPO redirects back to your redirectUrl
 *   4. dpoService.verifyPayment(...)   → confirms payment was successful
 */

import { supabase } from "./supabase";
import {
  generateCompanyRef,
  type CheckoutFormData,
  type CreateTokenResponse,
  type VerifyTokenResponse,
  type TokenActionResponse,
} from "../types/dpo";

// ─── Configuration ────────────────────────────────────────────────────────────

const APP_URL = import.meta.env.VITE_APP_URL ?? window.location.origin;

/**
 * URLs that DPO will redirect to after payment.
 * These must match what you have registered with DPO.
 */
const REDIRECT_URLS = {
  // After successful payment
  success: `${APP_URL}/payment/return`,
  // If user clicks "Back" / cancels
  back: `${APP_URL}/payment/cancel`,
};

// ─── Main Service ─────────────────────────────────────────────────────────────

export const dpoService = {
  /**
   * STEP 1: Create a payment
   *
   * This does three things:
   * 1. Creates a transaction record in your Supabase DB (status: pending)
   * 2. Calls Edge Function → DPO createToken
   * 3. Updates DB with the DPO token (status: processing)
   * 4. Returns the redirect URL to DPO's hosted payment page
   */
  async createPayment(
    formData: CheckoutFormData
  ): Promise<{ redirectUrl: string; transactionId: string }> {
    // Get current user (or null for guest checkout)
    const { data: { user } } = await supabase.auth.getUser();

    const companyRef = generateCompanyRef("BWP");

    // ── Step 1: Create DB row FIRST ──────────────────────────────────────────
    // We do this before calling DPO so we have a record even if DPO fails
    const { data: transaction, error: dbError } = await supabase
      .from("transactions")
      .insert({
        user_id: user?.id ?? null,
        company_ref: companyRef,
        amount: formData.amount,
        currency: formData.currency,
        description: formData.description,
        service_type: formData.serviceType,
        customer_name: formData.customerName || null,
        customer_email: formData.customerEmail || null,
        customer_phone: formData.customerPhone || null,
        status: "pending",
      })
      .select()
      .single();

    if (dbError || !transaction) {
      throw new Error(`Failed to create transaction record: ${dbError?.message}`);
    }

    // ── Step 2: Call Edge Function → DPO ────────────────────────────────────
    const { data, error } = await supabase.functions.invoke<CreateTokenResponse>("dpo-proxy", {
      body: {
        action: "createToken",
        transactionId: transaction.id,
        amount: formData.amount,
        currency: formData.currency,
        companyRef,
        description: formData.description,
        serviceType: formData.serviceType,
        customerName: formData.customerName,
        customerEmail: formData.customerEmail,
        customerPhone: formData.customerPhone,
        redirectUrl: `${REDIRECT_URLS.success}?txnId=${transaction.id}`,
        backUrl: `${REDIRECT_URLS.back}?txnId=${transaction.id}`,
      },
    });

    if (error || !data?.success || !data.redirectUrl) {
      throw new Error(
        data?.resultExplanation ?? error?.message ?? "Failed to create DPO payment token"
      );
    }

    return {
      redirectUrl: data.redirectUrl,
      transactionId: transaction.id,
    };
  },

  /**
   * STEP 2: Verify a completed payment
   *
   * Call this when DPO redirects the user back to your success URL.
   * NEVER trust the URL parameters alone — always verify with DPO.
   *
   * @param transactionId - Your internal transaction ID (from the URL param)
   * @param transToken - The DPO transaction token (from the URL param, or DB)
   */
  async verifyPayment(
    transactionId: string,
    transToken: string
  ): Promise<VerifyTokenResponse> {
    const { data, error } = await supabase.functions.invoke<VerifyTokenResponse>("dpo-proxy", {
      body: {
        action: "verifyToken",
        transactionToken: transToken,
        transactionId,
      },
    });

    if (error) {
      throw new Error(`Verification failed: ${error.message}`);
    }

    return data ?? { success: false };
  },

  /**
   * Cancel a pending transaction
   */
  async cancelPayment(
    transactionId: string,
    transToken: string
  ): Promise<TokenActionResponse> {
    const { data, error } = await supabase.functions.invoke<TokenActionResponse>("dpo-proxy", {
      body: {
        action: "cancelToken",
        transactionToken: transToken,
        transactionId,
      },
    });

    if (error) throw new Error(`Cancel failed: ${error.message}`);
    return data ?? { success: false };
  },

  /**
   * Refund a paid transaction
   */
  async refundPayment(
    transactionId: string,
    transToken: string,
    refundAmount: number
  ): Promise<TokenActionResponse> {
    const { data, error } = await supabase.functions.invoke<TokenActionResponse>("dpo-proxy", {
      body: {
        action: "refundToken",
        transactionToken: transToken,
        refundAmount,
        transactionId,
      },
    });

    if (error) throw new Error(`Refund failed: ${error.message}`);
    return data ?? { success: false };
  },

  /**
   * Fetch a single transaction from the DB
   */
  async getTransaction(transactionId: string) {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (error) throw new Error(`Transaction not found: ${error.message}`);
    return data;
  },

  /**
   * Fetch all transactions for the current user
   */
  async getUserTransactions() {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to load transactions: ${error.message}`);
    return data ?? [];
  },
};
