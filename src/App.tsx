/**
 * App.tsx — Root Router
 *
 * Routes:
 *   /                  → Home (service listing)
 *   /payment/return    → DPO redirects here after successful payment
 *   /payment/cancel    → DPO redirects here if user cancels
 *   /dashboard         → Transaction history
 *
 * Note: The /payment/return and /payment/cancel URLs MUST match
 * what you configure in your DPO merchant account AND what you
 * pass as redirectUrl/backUrl in createToken.
 */

import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Home } from "./pages/Home";
import { PaymentReturn } from "./pages/PaymentReturn";
import { Dashboard } from "./pages/Dashboard";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />

        {/* DPO redirects here after payment — URL includes ?TransactionToken=xxx */}
        <Route path="/payment/return" element={<PaymentReturn />} />

        {/* DPO redirects here if user clicks Back/Cancel */}
        <Route path="/payment/cancel" element={<PaymentReturn />} />

        <Route path="/dashboard" element={<Dashboard />} />
      </Routes>
    </BrowserRouter>
  );
}
