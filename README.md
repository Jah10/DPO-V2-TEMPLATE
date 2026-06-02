# DPO Pay Integration — React + Supabase + TypeScript

A production-ready learning project for integrating DPO Pay (Direct Pay Online) into a
React application. Built with security-first principles.

---

## 🏗️ Architecture (Read This First)

```
Browser (React)
    │
    │  POST /functions/v1/dpo-proxy   ← NEVER your company token here
    ▼
Supabase Edge Function               ← Company token lives HERE (env secret)
    │
    │  POST XML to DPO API
    ▼
DPO Pay API (secure.3gdirectpay.com)
    │
    └── Returns payment token
         └── We save it to Supabase DB
              └── Redirect user to DPO hosted page
```

**Why Edge Functions?**
Your `CompanyToken` is a secret. If you put it in your React app,
anyone who opens DevTools can steal it and create fraudulent transactions.
Edge Functions run server-side so secrets stay private.

---

## 🔑 Security Best Practices Used Here

| Practice | Why |
|---|---|
| Company token in Edge Function env | Never exposed to browser |
| Transaction saved BEFORE redirect | Payment record exists even if user closes browser |
| Verify token on return | Don't trust URL params — always confirm with DPO |
| Supabase RLS | Users can only see their own transactions |
| Unique CompanyRef per transaction | Prevents duplicate payment attempts |

---

## 📁 Project Structure

```
dpo-payment-app/
├── src/
│   ├── types/
│   │   └── dpo.ts              # All TypeScript interfaces
│   ├── lib/
│   │   ├── supabase.ts         # Supabase client singleton
│   │   └── dpo.ts              # DPO service (calls Edge Functions)
│   ├── hooks/
│   │   └── useTransaction.ts   # Reusable transaction hook
│   ├── components/
│   │   ├── PaymentForm.tsx     # Checkout form
│   │   ├── TransactionList.tsx # Payment history table
│   │   └── StatusBadge.tsx     # Transaction status chip
│   ├── pages/
│   │   ├── Home.tsx            # Service listing / initiate payment
│   │   ├── PaymentReturn.tsx   # DPO redirects here after payment
│   │   └── Dashboard.tsx       # Admin: view all transactions
│   └── App.tsx
├── supabase/
│   ├── migrations/
│   │   └── 001_transactions.sql   # Database schema + RLS
│   └── functions/
│       └── dpo-proxy/
│           └── index.ts           # Edge Function (the secure proxy)
├── .env.local.example
└── README.md
```

---

## 🚀 Setup Guide

### 1. Prerequisites
```bash
node >= 18
npm >= 9
Supabase CLI: npm install -g supabase
```

### 2. Clone & Install
```bash
git clone <your-repo>
cd dpo-payment-app
npm install
```

### 3. Supabase Project
1. Go to https://supabase.com → New Project
2. Copy your Project URL and `anon` key
3. Enable the Database

### 4. Environment Variables
Copy `.env.local.example` to `.env.local` and fill in:
```bash
cp .env.local.example .env.local
```

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

# These go in Supabase Dashboard → Project Settings → Edge Functions → Secrets
# DO NOT put these in .env.local
DPO_COMPANY_TOKEN=8D3DA73D-9D7F-4E09-96D4-3D44E7A83EA3
DPO_API_URL=https://secure.3gdirectpay.com/API/v6/
DPO_SERVICE_TYPE=5525
DPO_PRODUCT_TYPE=3854
```

### 5. Run Database Migration
```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

### 6. Deploy Edge Function
```bash
supabase functions deploy dpo-proxy
supabase secrets set DPO_COMPANY_TOKEN=8D3DA73D-9D7F-4E09-96D4-3D44E7A83EA3
supabase secrets set DPO_API_URL=https://secure.3gdirectpay.com/API/v6/
supabase secrets set DPO_SERVICE_TYPE=5525
supabase secrets set APP_URL=http://localhost:5173  # Change for production
```

### 7. Run the App
```bash
npm run dev
```

---

## 🧪 Testing Payments

DPO provides a sandbox environment. Use these test cards:
- **Visa**: 4000 0000 0000 0002 | Expiry: Any future | CVV: Any 3 digits
- **Mastercard**: 5200 0000 0000 0007 | Expiry: Any future | CVV: Any 3 digits

For BWP (Botswana Pula) currency, use amount `10.00` to `1000.00`.

---

## 📖 DPO API Flow

```
1. createToken  →  DPO returns TransToken (payment session ID)
2. Redirect     →  User pays on DPO hosted page
3. verifyToken  →  Confirm payment was successful (ALWAYS do this)
4. Update DB    →  Mark transaction as paid in your database
```

Result codes from DPO:
- `000` = Success
- `001` = Pending (user hasn't paid yet)
- `002` = Failed
- `003` = Cancelled
- `005` = Transaction already paid
