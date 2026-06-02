/**
 * PaymentForm — Checkout form for DPO payments
 *
 * This component:
 * 1. Collects payment details from the user
 * 2. Calls dpoService.createPayment()
 * 3. Redirects the user to DPO's hosted payment page
 *
 * The actual payment processing happens on DPO's servers.
 * We never handle raw card data here.
 */

import { useState } from "react";
import { dpoService } from "../lib/dpo";
import { SUPPORTED_CURRENCIES, type CheckoutFormData, type ServiceType } from "../types/dpo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Loader2, ShieldCheck, ArrowRight } from "lucide-react";

interface PaymentFormProps {
  /** Pre-fill the description (e.g. "Website Design Package") */
  defaultDescription?: string;
  /** Pre-set the amount (e.g. for a fixed-price product) */
  defaultAmount?: number;
  /** Lock the amount so the user can't change it */
  fixedAmount?: boolean;
  serviceType?: ServiceType;
}

export function PaymentForm({
  defaultDescription = "",
  defaultAmount,
  fixedAmount = false,
  serviceType = "service",
}: PaymentFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<CheckoutFormData>({
    amount: defaultAmount ?? 0,
    currency: "BWP",
    description: defaultDescription,
    serviceType,
    customerName: "",
    customerEmail: "",
    customerPhone: "",
  });

  // Simple field update helper
  const updateField = <K extends keyof CheckoutFormData>(
    field: K,
    value: CheckoutFormData[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError(null); // clear error on any change
  };

  // Basic client-side validation before hitting the API
  const validate = (): string | null => {
    if (!form.customerName.trim()) return "Please enter your full name";
    if (!form.customerEmail.trim()) return "Please enter your email address";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail))
      return "Please enter a valid email address";
    if (form.amount <= 0) return "Amount must be greater than 0";
    if (form.amount > 999999) return "Amount exceeds maximum allowed";
    if (!form.description.trim()) return "Please enter a description for the payment";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // This creates the DB record and gets the DPO token
      const { redirectUrl } = await dpoService.createPayment(form);

      // Redirect to DPO's secure hosted payment page
      // NOTE: We use window.location.href not React Router navigate()
      // because we're leaving our app entirely
      window.location.href = redirectUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment initiation failed. Please try again.");
      setIsLoading(false);
    }
  };

  const selectedCurrency = SUPPORTED_CURRENCIES.find((c) => c.code === form.currency);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Error Alert */}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* ── Customer Details ─────────────────────────────────────────────── */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Your Details
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="customerName">Full Name *</Label>
            <Input
              id="customerName"
              value={form.customerName}
              onChange={(e) => updateField("customerName", e.target.value)}
              placeholder="Kefilwe Moyo"
              disabled={isLoading}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="customerPhone">Phone Number</Label>
            <Input
              id="customerPhone"
              value={form.customerPhone}
              onChange={(e) => updateField("customerPhone", e.target.value)}
              placeholder="+267 71 234 567"
              disabled={isLoading}
              type="tel"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="customerEmail">Email Address *</Label>
          <Input
            id="customerEmail"
            value={form.customerEmail}
            onChange={(e) => updateField("customerEmail", e.target.value)}
            placeholder="kefilwe@example.com"
            disabled={isLoading}
            type="email"
            required
          />
          <p className="text-xs text-muted-foreground">
            Your receipt will be sent to this address
          </p>
        </div>
      </div>

      <Separator />

      {/* ── Payment Details ──────────────────────────────────────────────── */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Payment Details
        </h3>

        <div className="space-y-2">
          <Label htmlFor="description">What are you paying for? *</Label>
          <Input
            id="description"
            value={form.description}
            onChange={(e) => updateField("description", e.target.value)}
            placeholder="e.g. Website design consultation"
            disabled={isLoading || !!defaultDescription}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Currency */}
          <div className="space-y-2">
            <Label>Currency</Label>
            <Select
              value={form.currency}
              onValueChange={(v) => updateField("currency", v)}
              disabled={isLoading}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.symbol} {c.code} — {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <Label htmlFor="amount">Amount *</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">
                {selectedCurrency?.symbol ?? "P"}
              </span>
              <Input
                id="amount"
                type="number"
                step="0.01"
                min="1"
                max="999999"
                className="pl-8"
                value={form.amount || ""}
                onChange={(e) => updateField("amount", parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                disabled={isLoading || fixedAmount}
                required
              />
            </div>
          </div>
        </div>
      </div>

      <Separator />

      {/* ── Order Summary ────────────────────────────────────────────────── */}
      <div className="bg-muted/50 rounded-lg p-4 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Service</span>
          <span>{form.description || "—"}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Payment Method</span>
          <span>DPO Pay (Card, Mobile Money)</span>
        </div>
        <Separator className="my-2" />
        <div className="flex justify-between font-semibold">
          <span>Total</span>
          <span>
            {selectedCurrency?.symbol}
            {form.amount > 0 ? form.amount.toFixed(2) : "0.00"} {form.currency}
          </span>
        </div>
      </div>

      {/* ── Submit Button ────────────────────────────────────────────────── */}
      <Button
        type="submit"
        className="w-full h-12 text-base font-semibold"
        disabled={isLoading}
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Preparing payment…
          </>
        ) : (
          <>
            Pay {selectedCurrency?.symbol}
            {form.amount > 0 ? form.amount.toFixed(2) : "0.00"} {form.currency}
            <ArrowRight className="ml-2 h-4 w-4" />
          </>
        )}
      </Button>

      {/* Security notice */}
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" />
        <span>Secured by DPO Pay. We never store your card details.</span>
        <Badge variant="outline" className="text-xs py-0">PCI DSS</Badge>
      </div>
    </form>
  );
}
