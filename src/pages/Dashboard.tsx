/**
 * Dashboard — Transaction History
 *
 * Shows all transactions for the current user.
 * Demonstrates:
 * - Real-time Supabase subscription (live updates)
 * - Transaction status badges
 * - Refund capability for paid transactions
 */

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { dpoService } from "../lib/dpo";
import { type Transaction, type TransactionStatus } from "../types/dpo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw, RotateCcw, AlertCircle } from "lucide-react";

// ─── Status Badge ──────────────────────────────────────────────────────────────

const statusConfig: Record<
  TransactionStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className?: string }
> = {
  pending:    { label: "Pending",    variant: "outline" },
  processing: { label: "Processing", variant: "secondary" },
  paid:       { label: "Paid",       variant: "default",     className: "bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-900/40 dark:text-green-300" },
  failed:     { label: "Failed",     variant: "destructive" },
  cancelled:  { label: "Cancelled",  variant: "outline",    className: "text-muted-foreground" },
  refunded:   { label: "Refunded",   variant: "secondary" },
};

function StatusBadge({ status }: { status: TransactionStatus }) {
  const config = statusConfig[status];
  return (
    <Badge variant={config.variant} className={config.className}>
      {config.label}
    </Badge>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export function Dashboard() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refundDialog, setRefundDialog] = useState<Transaction | null>(null);
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundSuccess, setRefundSuccess] = useState(false);

  // ── Load transactions + subscribe to real-time changes ──────────────────────
  useEffect(() => {
    loadTransactions();

    // Supabase Realtime: update the list whenever a row changes
    // This means if the Edge Function updates a status, the UI refreshes automatically
    const subscription = supabase
      .channel("transactions-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transactions" },
        (payload) => {
          console.log("Real-time update:", payload.eventType, payload.new);
          if (payload.eventType === "UPDATE") {
            setTransactions((prev) =>
              prev.map((t) =>
                t.id === (payload.new as Transaction).id ? (payload.new as Transaction) : t
              )
            );
          } else if (payload.eventType === "INSERT") {
            setTransactions((prev) => [payload.new as Transaction, ...prev]);
          }
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const loadTransactions = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await dpoService.getUserTransactions();
      setTransactions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setIsLoading(false);
    }
  };

  // ── Refund Handler ───────────────────────────────────────────────────────────
  const handleRefund = async () => {
    if (!refundDialog?.dpo_token) return;

    setIsRefunding(true);
    try {
      await dpoService.refundPayment(
        refundDialog.id,
        refundDialog.dpo_token,
        refundDialog.amount
      );
      setRefundSuccess(true);
      // Real-time subscription will update the list automatically
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refund failed");
    } finally {
      setIsRefunding(false);
    }
  };

  // ── Stats ────────────────────────────────────────────────────────────────────
  const stats = {
    total: transactions.length,
    paid: transactions.filter((t) => t.status === "paid").length,
    totalRevenue: transactions
      .filter((t) => t.status === "paid")
      .reduce((sum, t) => sum + t.amount, 0),
    failed: transactions.filter((t) => t.status === "failed").length,
  };

  return (
    <div className="container max-w-6xl mx-auto py-8 px-4 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Transaction Dashboard</h1>
          <p className="text-muted-foreground text-sm">Your complete payment history</p>
        </div>
        <Button variant="outline" size="sm" onClick={loadTransactions} disabled={isLoading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* ── Stats Cards ───────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Total Transactions" value={stats.total} />
        <StatCard label="Successful" value={stats.paid} className="text-green-600" />
        <StatCard
          label="Total Revenue"
          value={`BWP ${stats.totalRevenue.toFixed(2)}`}
          className="text-green-600"
        />
        <StatCard label="Failed" value={stats.failed} className="text-destructive" />
      </div>

      {/* ── Error Alert ───────────────────────────────────────────────────────── */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* ── Transactions Table ────────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Transactions</CardTitle>
          <CardDescription>
            Updates automatically when payment status changes
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p>No transactions yet.</p>
              <p className="text-sm mt-1">Your payments will appear here once you make one.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((txn) => (
                    <TableRow key={txn.id}>
                      <TableCell className="font-mono text-xs">
                        {txn.company_ref}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">
                        {txn.description ?? "—"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {txn.currency} {txn.amount.toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={txn.status} />
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                        {new Date(txn.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {/* Only show refund for paid transactions that have a DPO token */}
                        {txn.status === "paid" && txn.dpo_token && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setRefundDialog(txn);
                              setRefundSuccess(false);
                            }}
                          >
                            <RotateCcw className="h-3.5 w-3.5 mr-1" />
                            Refund
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Refund Dialog ─────────────────────────────────────────────────────── */}
      <Dialog open={!!refundDialog} onOpenChange={() => setRefundDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Refund</DialogTitle>
            <DialogDescription>
              This will refund the full transaction amount through DPO Pay.
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {refundDialog && !refundSuccess && (
            <div className="space-y-3 py-2">
              <div className="bg-muted rounded-md p-3 space-y-1 text-sm">
                <p><span className="text-muted-foreground">Reference:</span> {refundDialog.company_ref}</p>
                <p><span className="text-muted-foreground">Amount:</span> {refundDialog.currency} {refundDialog.amount.toFixed(2)}</p>
                <p><span className="text-muted-foreground">Description:</span> {refundDialog.description}</p>
              </div>
            </div>
          )}

          {refundSuccess && (
            <Alert className="border-green-200 bg-green-50 dark:bg-green-950/20">
              <AlertDescription className="text-green-800 dark:text-green-300">
                Refund processed successfully.
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundDialog(null)}>
              {refundSuccess ? "Close" : "Cancel"}
            </Button>
            {!refundSuccess && (
              <Button
                variant="destructive"
                onClick={handleRefund}
                disabled={isRefunding}
              >
                {isRefunding ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Processing refund…
                  </>
                ) : (
                  "Confirm Refund"
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string | number;
  className?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-2xl font-bold mt-1 ${className}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
