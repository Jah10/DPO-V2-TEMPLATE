/**
 * PaymentReturn — The page DPO redirects to after payment
 *
 * DPO redirects here with URL params like:
 *   /payment/return?txnId=<your-db-id>&TransactionToken=<dpo-token>&CompanyRef=<ref>
 *
 * CRITICAL: We ALWAYS call verifyToken before trusting the payment.
 * Never mark a transaction as paid based on URL params alone —
 * a user could manually craft the URL and trick your system.
 *
 * The cancel page (/payment/cancel) is also handled here based on the route.
 */

import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { dpoService } from "../lib/dpo";
import { DPO_RESULT_CODES, type Transaction } from "../types/dpo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Home,
  ReceiptText,
  RefreshCw,
} from "lucide-react";

type ReturnState = "verifying" | "success" | "failed" | "cancelled" | "error";

export function PaymentReturn() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [state, setState] = useState<ReturnState>("verifying");
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [resultMessage, setResultMessage] = useState<string>("");

  // Check if this is the cancel route
  const isCancelRoute = location.pathname.includes("/cancel");

  useEffect(() => {
    const verify = async () => {
      const txnId = searchParams.get("txnId");
      const transToken = searchParams.get("TransactionToken");

      // ── Handle cancelled payment ───────────────────────────────────────────
      if (isCancelRoute || !transToken) {
        setState("cancelled");
        if (txnId) {
          try {
            const txn = await dpoService.getTransaction(txnId);
            setTransaction(txn);
            // If we have the DPO token, tell DPO to cancel it
            if (txn.dpo_token) {
              await dpoService.cancelPayment(txnId, txn.dpo_token);
            }
          } catch {
            // Silent fail — we just won't show transaction details
          }
        }
        return;
      }

      if (!txnId) {
        setState("error");
        setResultMessage("Missing transaction reference. Please contact support.");
        return;
      }

      // ── Verify payment with DPO ────────────────────────────────────────────
      // This is the AUTHORITATIVE check — don't skip this step!
      try {
        const result = await dpoService.verifyPayment(txnId, transToken);

        // Fetch the updated transaction from our DB
        const txn = await dpoService.getTransaction(txnId);
        setTransaction(txn);

        if (result.success) {
          setState("success");
          setResultMessage(
            DPO_RESULT_CODES[result.resultCode ?? ""] ?? "Payment confirmed"
          );
        } else {
          setState("failed");
          setResultMessage(
            result.resultExplanation ??
              DPO_RESULT_CODES[result.resultCode ?? ""] ??
              "Payment could not be confirmed"
          );
        }
      } catch (err) {
        setState("error");
        setResultMessage(
          err instanceof Error ? err.message : "Verification failed. Please contact support."
        );
      }
    };

    verify();
  }, [searchParams, isCancelRoute]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* ── Verifying State ───────────────────────────────────────────────── */}
        {state === "verifying" && (
          <Card>
            <CardContent className="pt-8 pb-8 text-center space-y-4">
              <Loader2 className="h-12 w-12 animate-spin mx-auto text-primary" />
              <div>
                <h2 className="text-xl font-semibold">Confirming your payment</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Please wait while we verify your transaction with DPO…
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Success State ──────────────────────────────────────────────────── */}
        {state === "success" && (
          <Card className="border-green-200 dark:border-green-900">
            <CardHeader className="text-center pb-2">
              <CheckCircle2 className="h-16 w-16 mx-auto text-green-500 mb-2" />
              <CardTitle className="text-2xl">Payment Successful!</CardTitle>
              <p className="text-muted-foreground text-sm">{resultMessage}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {transaction && (
                <>
                  <Separator />
                  <div className="space-y-2 text-sm">
                    <ReceiptRow label="Transaction ID" value={transaction.id.slice(0, 8) + "…"} />
                    <ReceiptRow label="Reference" value={transaction.company_ref} />
                    <ReceiptRow label="Description" value={transaction.description ?? "—"} />
                    <ReceiptRow
                      label="Amount Paid"
                      value={`${transaction.currency} ${transaction.amount.toFixed(2)}`}
                      bold
                    />
                    <ReceiptRow
                      label="Status"
                      value={<Badge className="bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">Paid ✓</Badge>}
                    />
                    {transaction.paid_at && (
                      <ReceiptRow
                        label="Paid At"
                        value={new Date(transaction.paid_at).toLocaleString()}
                      />
                    )}
                  </div>
                  <Separator />
                </>
              )}

              <Alert className="border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-900">
                <AlertDescription className="text-xs text-green-800 dark:text-green-300">
                  A receipt has been sent to your email address. Keep your transaction
                  reference for support queries.
                </AlertDescription>
              </Alert>

              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => navigate("/")}>
                  <Home className="h-4 w-4 mr-2" />
                  Home
                </Button>
                <Button className="flex-1" onClick={() => navigate("/dashboard")}>
                  <ReceiptText className="h-4 w-4 mr-2" />
                  My Payments
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Cancelled State ───────────────────────────────────────────────── */}
        {state === "cancelled" && (
          <Card>
            <CardHeader className="text-center pb-2">
              <XCircle className="h-16 w-16 mx-auto text-muted-foreground mb-2" />
              <CardTitle className="text-xl">Payment Cancelled</CardTitle>
              <p className="text-muted-foreground text-sm">
                You cancelled the payment. No charges were made.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {transaction && (
                <>
                  <Separator />
                  <div className="space-y-2 text-sm">
                    <ReceiptRow label="Reference" value={transaction.company_ref} />
                    <ReceiptRow label="Amount" value={`${transaction.currency} ${transaction.amount.toFixed(2)}`} />
                    <ReceiptRow
                      label="Status"
                      value={<Badge variant="secondary">Cancelled</Badge>}
                    />
                  </div>
                  <Separator />
                </>
              )}
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => navigate("/")}>
                  <Home className="h-4 w-4 mr-2" />
                  Home
                </Button>
                <Button className="flex-1" onClick={() => navigate(-1)}>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Try Again
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Failed State ──────────────────────────────────────────────────── */}
        {(state === "failed" || state === "error") && (
          <Card className="border-destructive/30">
            <CardHeader className="text-center pb-2">
              <AlertTriangle className="h-16 w-16 mx-auto text-destructive mb-2" />
              <CardTitle className="text-xl">
                {state === "failed" ? "Payment Failed" : "Something Went Wrong"}
              </CardTitle>
              <p className="text-muted-foreground text-sm">{resultMessage}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert variant="destructive">
                <AlertDescription className="text-xs">
                  If you were charged but see this page, please contact support with your
                  transaction reference. Do not retry immediately.
                </AlertDescription>
              </Alert>

              {transaction && (
                <div className="text-xs text-muted-foreground bg-muted rounded p-3">
                  Support reference: <code className="font-mono">{transaction.company_ref}</code>
                </div>
              )}

              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => navigate("/")}>
                  <Home className="h-4 w-4 mr-2" />
                  Home
                </Button>
                <Button className="flex-1" onClick={() => navigate(-1)}>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Try Again
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

// ─── Helper Components ────────────────────────────────────────────────────────

interface ReceiptRowProps {
  label: string;
  value: React.ReactNode;
  bold?: boolean;
}

function ReceiptRow({ label, value, bold = false }: ReceiptRowProps) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-muted-foreground">{label}</span>
      <span className={bold ? "font-semibold" : ""}>{value}</span>
    </div>
  );
}
