/**
 * Home Page — Service Listings
 *
 * Showcases services for sale. Clicking one opens a payment form.
 * This demonstrates how to pre-configure the PaymentForm
 * for specific products/services.
 */

import { useState } from "react";
import { PaymentForm } from "../components/PaymentForm";
import { type ServiceType } from "../types/dpo";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Check, Star, Zap, Shield } from "lucide-react";

// ─── Service Catalogue ────────────────────────────────────────────────────────

interface ServiceItem {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  serviceType: ServiceType;
  features: string[];
  popular?: boolean;
  icon: React.ReactNode;
}

const SERVICES: ServiceItem[] = [
  {
    id: "basic",
    name: "Basic Consultation",
    description: "One-hour strategy session with our team",
    price: 250,
    currency: "BWP",
    serviceType: "service",
    icon: <Star className="h-6 w-6" />,
    features: [
      "60-minute video call",
      "Written summary report",
      "3 follow-up questions via email",
      "Valid for 30 days",
    ],
  },
  {
    id: "standard",
    name: "Standard Package",
    description: "Full service package for small businesses",
    price: 1500,
    currency: "BWP",
    serviceType: "service",
    popular: true,
    icon: <Zap className="h-6 w-6" />,
    features: [
      "Everything in Basic",
      "3 hours of implementation support",
      "Priority email support (72h response)",
      "Monthly check-in call",
      "Valid for 6 months",
    ],
  },
  {
    id: "premium",
    name: "Premium Plan",
    description: "Comprehensive solution for growing companies",
    price: 4500,
    currency: "BWP",
    serviceType: "product",
    icon: <Shield className="h-6 w-6" />,
    features: [
      "Everything in Standard",
      "Dedicated account manager",
      "Same-day support response",
      "Quarterly strategy reviews",
      "Custom deliverables",
      "Valid for 12 months",
    ],
  },
];

// ─── Home Page ────────────────────────────────────────────────────────────────

export function Home() {
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);

  return (
    <div className="min-h-screen bg-background">
      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <div className="border-b bg-card">
        <div className="container max-w-6xl mx-auto py-8 px-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">DPO Pay Demo</h1>
              <p className="text-muted-foreground mt-1">
                Secure payment integration with DPO Botswana
              </p>
            </div>
            <a href="/dashboard">
              <Button variant="outline" size="sm">My Payments</Button>
            </a>
          </div>
        </div>
      </div>

      <div className="container max-w-6xl mx-auto py-12 px-4">
        {/* ── Hero ──────────────────────────────────────────────────────────────── */}
        <div className="text-center mb-12">
          <Badge variant="outline" className="mb-4">
            Powered by DPO Pay · PCI DSS Compliant
          </Badge>
          <h2 className="text-4xl font-bold tracking-tight mb-4">
            Choose a Service
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            All payments are processed securely through DPO Pay. We accept credit cards,
            debit cards, and Orange Money / BTC Mobile Money in Botswana.
          </p>
        </div>

        {/* ── Service Cards ─────────────────────────────────────────────────────── */}
        <div className="grid gap-6 md:grid-cols-3">
          {SERVICES.map((service) => (
            <Card
              key={service.id}
              className={`relative flex flex-col transition-shadow hover:shadow-md ${
                service.popular ? "ring-2 ring-primary shadow-md" : ""
              }`}
            >
              {service.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="px-3">Most Popular</Badge>
                </div>
              )}

              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 text-primary">
                    {service.icon}
                  </div>
                  <div>
                    <CardTitle className="text-lg">{service.name}</CardTitle>
                    <CardDescription className="text-sm">
                      {service.description}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="flex-1">
                <div className="mb-4">
                  <span className="text-3xl font-bold">P {service.price.toLocaleString()}</span>
                  <span className="text-muted-foreground text-sm ml-1">{service.currency}</span>
                </div>

                <Separator className="mb-4" />

                <ul className="space-y-2">
                  {service.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <Check className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>

              <CardFooter>
                <Button
                  className="w-full"
                  variant={service.popular ? "default" : "outline"}
                  onClick={() => setSelectedService(service)}
                >
                  Buy Now — P {service.price.toLocaleString()}
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>

        {/* ── Custom Amount ─────────────────────────────────────────────────────── */}
        <div className="mt-8">
          <Card className="max-w-xl mx-auto">
            <CardHeader>
              <CardTitle className="text-base">Custom Payment</CardTitle>
              <CardDescription>
                Need to pay a custom amount? Use the form below.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                className="w-full"
                onClick={() =>
                  setSelectedService({
                    id: "custom",
                    name: "Custom Payment",
                    description: "",
                    price: 0,
                    currency: "BWP",
                    serviceType: "service",
                    features: [],
                    icon: null,
                  })
                }
              >
                Enter Custom Amount
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* ── Trust Indicators ──────────────────────────────────────────────────── */}
        <div className="mt-16 text-center">
          <p className="text-xs text-muted-foreground mb-4">
            Payments are processed by DPO Pay (Direct Pay Online), a licensed payment
            service provider in Botswana and across Africa.
          </p>
          <div className="flex items-center justify-center gap-6 text-muted-foreground">
            <TrustItem label="256-bit SSL" />
            <TrustItem label="PCI DSS Level 1" />
            <TrustItem label="3D Secure" />
            <TrustItem label="DPO Pay Licensed" />
          </div>
        </div>
      </div>

      {/* ── Payment Dialog ────────────────────────────────────────────────────── */}
      <Dialog
        open={!!selectedService}
        onOpenChange={(open) => !open && setSelectedService(null)}
      >
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedService?.name ?? "Payment"}
            </DialogTitle>
            <DialogDescription>
              You&apos;ll be redirected to DPO&apos;s secure payment page to complete your purchase.
            </DialogDescription>
          </DialogHeader>

          {selectedService && (
            <PaymentForm
              defaultDescription={selectedService.description || selectedService.name}
              defaultAmount={selectedService.price > 0 ? selectedService.price : undefined}
              fixedAmount={selectedService.price > 0}
              serviceType={selectedService.serviceType}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TrustItem({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <Check className="h-3 w-3 text-green-500" />
      <span>{label}</span>
    </div>
  );
}
