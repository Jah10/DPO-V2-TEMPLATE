/**
 * DPO Pay — TypeScript Types
 * All interfaces for transactions, API responses, and component props.
 */

// ─── Transaction Status ───────────────────────────────────────────────────────

/**
 * The full lifecycle of a transaction:
 *
 *  pending    → We created the DB row, generating the DPO token
 *  processing → User was redirected to DPO's payment page
 *  paid       → DPO confirmed payment (via verifyToken)
 *  failed     → Something went wrong (card declined, API error, etc.)
 *  cancelled  → User clicked "Back" on the DPO payment page
 *  refunded   → A refund was issued after payment
 */
export type TransactionStatus =
  | "pending"
  | "processing"
  | "paid"
  | "failed"
  | "cancelled"
  | "refunded";

export type ServiceType = "service" | "product";

// ─── Database Row ─────────────────────────────────────────────────────────────

/** Matches the `transactions` table exactly */
export interface Transaction {
  id: string;
  user_id: string | null;
  company_ref: string;
  dpo_token: string | null;
  amount: number;
  currency: string;
  description: string | null;
  service_type: ServiceType;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  status: TransactionStatus;
  dpo_result_code: string | null;
  dpo_result_explanation: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
}

// ─── Checkout Form ────────────────────────────────────────────────────────────

export interface CheckoutFormData {
  amount: number;
  currency: string;
  description: string;
  serviceType: ServiceType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}

// ─── Edge Function Request Payloads ──────────────────────────────────────────

/** Sent to the Edge Function to create a DPO payment token */
export interface CreateTokenRequest {
  action: "createToken";
  transactionId: string;
  amount: number;
  currency: string;
  companyRef: string;
  description: string;
  serviceType: ServiceType;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  redirectUrl: string;
  backUrl: string;
}

/** For verify/cancel actions */
export interface TokenActionRequest {
  action: "verifyToken" | "cancelToken";
  transactionToken: string;
  transactionId: string;
}

/** For refund action */
export interface RefundRequest {
  action: "refundToken";
  transactionToken: string;
  refundAmount: number;
  transactionId: string;
}

// ─── Edge Function Responses ──────────────────────────────────────────────────

export interface CreateTokenResponse {
  success: boolean;
  transToken?: string;
  redirectUrl?: string;
  resultCode?: string;
  resultExplanation?: string;
}

export interface VerifyTokenResponse {
  success: boolean;
  status?: TransactionStatus;
  resultCode?: string;
  resultExplanation?: string;
  customerName?: string;
  customerEmail?: string;
  transactionAmount?: string;
  transactionCurrency?: string;
  transactionRef?: string;
}

export interface TokenActionResponse {
  success: boolean;
  resultCode?: string;
  resultExplanation?: string;
}

// ─── DPO Result Codes ─────────────────────────────────────────────────────────

/** Human-readable descriptions for DPO result codes */
export const DPO_RESULT_CODES: Record<string, string> = {
  "000": "Transaction paid successfully",
  "001": "Transaction pending — payment not yet received",
  "002": "Transaction failed",
  "003": "Transaction cancelled by customer",
  "005": "Transaction already paid",
  "007": "Invalid company token",
  "100": "Token has expired",
  "101": "Invalid token",
  "200": "Transaction amount mismatch",
  "801": "Request missing required field",
  "802": "Invalid request data",
  "900": "Internal DPO error",
  "904": "Service type not found",
};

// ─── Constants ────────────────────────────────────────────────────────────────

export const SUPPORTED_CURRENCIES = [
  { code: "BWP", name: "Botswana Pula", symbol: "P" },
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "ZAR", name: "South African Rand", symbol: "R" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];

/** Generate a unique company reference for each transaction */
export function generateCompanyRef(prefix = "TXN"): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
}
