# 🎓 Learning Guide — DPO Pay Integration

## The 5 Things That Matter Most

### 1. Never Put Secrets in the Browser

```
❌ WRONG (your token is visible in DevTools):
const response = await fetch('https://secure.3gdirectpay.com/API/v6/', {
  body: `<CompanyToken>8D3DA73D-...</CompanyToken>` // ANYONE CAN STEAL THIS
});

✅ RIGHT:
const { data } = await supabase.functions.invoke('dpo-proxy', {
  body: { action: 'createToken', ... }
});
// The Edge Function holds the token — browser never sees it
```

### 2. Always Create a DB Record BEFORE Redirecting

```typescript
// ✅ Our order of operations:
const transaction = await db.insert({ status: 'pending' }); // 1. Save to DB
const { token } = await callDPO(transaction.id);            // 2. Get DPO token
await db.update({ dpo_token: token, status: 'processing' }); // 3. Update DB
window.location.href = `https://...payv3.php?ID=${token}`;  // 4. Redirect user

// Why? If the user closes their browser after step 4,
// you still have a record of the pending payment in your DB.
```

### 3. Always Verify on Return (Never Trust URL Params)

```typescript
// ❌ WRONG — anyone can forge this URL:
// /payment/return?success=true&amount=1000&companyRef=TXN-123

// ✅ RIGHT — always call verifyToken with DPO:
const result = await dpoService.verifyPayment(txnId, transToken);
if (result.success) {
  // NOW mark as paid — not before!
}
```

### 4. DPO's XML API Pattern

Every DPO request looks the same:
```xml
<?xml version="1.0" encoding="utf-8"?>
<API3G>
  <CompanyToken>YOUR_TOKEN</CompanyToken>
  <Request>ACTION_NAME</Request>    <!-- createToken, verifyToken, etc. -->
  <!-- action-specific fields -->
</API3G>
```

And every response:
```xml
<API3G>
  <Result>000</Result>                        <!-- 000 = success -->
  <ResultExplanation>Success</ResultExplanation>
  <!-- action-specific response fields -->
</API3G>
```

### 5. The Payment Flow

```
User clicks "Pay"
    ↓
Your React app calls Supabase Edge Function
    ↓
Edge Function calls DPO createToken API
    ↓
DPO returns a TransToken (e.g. "ABC-123-XYZ")
    ↓
User gets redirected to:
  https://secure.3gdirectpay.com/payv3.php?ID=ABC-123-XYZ
    ↓
User enters card details ON DPO'S PAGE (you never see card data!)
    ↓
DPO redirects back to your app:
  /payment/return?TransactionToken=ABC-123-XYZ&txnId=<your-db-id>
    ↓
Your app calls verifyToken to confirm
    ↓
Show success/failure to user
```

---

## Common Mistakes to Avoid

| Mistake | Consequence | Fix |
|---------|-------------|-----|
| Company token in React code | Token theft, fake transactions | Edge Function env secrets |
| Trust redirect URL params | Bypass payment | Always call verifyToken |
| No DB record before redirect | Lost transactions | Insert before redirecting |
| Retry on failure without checking | Double charges | Check status first with verifyToken |
| No unique CompanyRef | DPO rejects duplicate refs | Use timestamp + random string |

---

## DPO Result Codes Quick Reference

| Code | Meaning | Action |
|------|---------|--------|
| 000 | Success | Mark as paid |
| 001 | Pending | Don't mark as paid yet |
| 002 | Failed | Show error message |
| 003 | Cancelled | User cancelled |
| 005 | Already paid | Treat same as 000 |
| 007 | Invalid company token | Check your token |
| 100 | Token expired | User must start over |
| 801 | Missing required field | Check your XML |

---


## Next Steps

Once you've got the basics working:

1. **Webhooks**: Configure DPO to POST to your Supabase Edge Function when payment status changes — don't rely only on redirects.

2. **Email receipts**: On successful payment, call Supabase's email service to send a receipt.

3. **Authentication**: Add Supabase Auth so users can log in and see their own transaction history.

4. **Idempotency**: Before creating a new token, check if there's already a `processing` transaction with the same amount/email — prevent accidental double payments.

5. **Admin dashboard**: Use Supabase Studio or build an admin panel to view all transactions and issue refunds.
