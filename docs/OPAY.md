# OPay checkout

OPay is now Outfynd's default provider for **new shopper checkouts**. This connection targets OPay Checkout international cashier v1 in its **test environment**. No credentials are installed and no account-level request or actual charge has been made.

Seller payouts remain a separate Paystack test integration. OPay Checkout credentials are not assumed to include transfers, delayed settlement or payment-protection access. Production mode remains blocked.

## Account and configuration

Request OPay Online Gateway access and **OPay Checkout test merchant credentials**. Confirm that your account uses the `testapi.opaycheckout.com/api/v1/international/cashier` API family. OPay's separate `payapi.opayweb.com/openApi` APIs use a different authentication protocol and are not interchangeable with this adapter.

Copy `.env.example` to the repository-root `.env.local`, then configure:

```dotenv
OUTFYND_SERVICES_ENV=test
OUTFYND_PAYMENT_PROVIDER=opay
OUTFYND_ORIGIN=http://127.0.0.1:3000
OPAY_MERCHANT_ID=
OPAY_PUBLIC_KEY=
OPAY_SECRET_KEY=
OPAY_TEST_KEYS_CONFIRMED=true
OPAY_CALLBACK_ORIGIN=https://your-authorised-test-callback-origin.example
```

Fill the three credential fields with your **test merchant** values. `OPAY_TEST_KEYS_CONFIRMED` records an explicit account check, not automatic classification by key prefix. Requests go exclusively to the fixed test API host. Checkout redirects are restricted to the documented HTTPS sandbox cashier host.

Callbacks must reach a public HTTPS origin at `/api/webhooks/opay`. If the shopper origin is already public HTTPS, the callback origin can be omitted. No tunnel or public deployment is created here. A loopback preview alone cannot receive provider callbacks. If OPay's test merchant also requires an HTTPS return URL, use your authorised HTTPS test site for the shopper origin.

Run `npm run services:check`, restart `npm run dev`, and open seller **Connected services**. Payments should show OPay; payouts still show Paystack. All keys stay server-side. Do not commit them or use `NEXT_PUBLIC_*` variables.

## Checkout and verification

1. Sign in, confirm product sizes, review the bag and check out to reserve stock.
2. When OPay test settings are complete, select **Continue to OPay**. The server supplies the saved order amount in integer kobo, a generated reference, bounded expiration and fixed return/cancel/callback destinations. OPay presents methods enabled for the merchant.
3. Complete test checkout, return to the order and select **Check payment status**. A signed callback can also trigger queued reconciliation.
4. Only an authenticated status response matching the reference, amount, currency, saved provider order ID and original merchant account can settle the order and consume its reservation. Redirects and callback status claims never settle an order alone.

Failed/closed/voided payments, mismatches and interrupted creation remain review cases. They do not silently initiate another hosted checkout. Late success on an expired/cancelled reservation creates a reconciliation case without releasing fulfilment. Payment simulator commands cannot confirm provider-managed orders.

Creation uses public-key authorization plus merchant ID. Status requests sign the exact sorted-key JSON bytes using HMAC-SHA512. TLS verification remains enabled. Callbacks use OPay's distinct HMAC-SHA3-512 format, including ordered capitalised field labels and the `t`/`f` refunded value. The implementation matches OPay's published callback interoperability fixture and never tries alternate signature algorithms after validation fails.

Validated callbacks become minimal, provider-bound, deduplicated events. Raw customer payloads and credentials are not stored. The worker fetches the provider record before changing marketplace state:

```sh
npm run services:worker
```

Signed refund notifications create review cases. Automated refund/chargeback ledger processing remains outside this test module.

## Existing payments and activation

Migration 008 pins existing payment operations to Paystack. New operations save their provider explicitly. Changing `OUTFYND_PAYMENT_PROVIDER` affects new operations; pending payments continue using their original provider and corresponding server credentials. Keep the Paystack test secret while pending Paystack orders exist. A pending checkout cannot be moved between providers.

Tests cover signing, callback interoperability/tampering, integer amounts, sandbox redirect restrictions, voided responses, duplicate/foreign-provider events, provider/merchant binding, late confirmation, ambiguous initialization and preservation of pending Paystack records. The browser checkout journey intercepts provider responses and displays a local hosted-page fixture; it sends no requests to OPay.

Account acceptance testing still needs approved test access, keys and a callback origin. Provider onboarding, live refunds/reversals/chargebacks, marketplace payment-protection terms, payout access and other production deployment requirements remain prerequisites for live activation.

## Provider references

- [Hosted checkout](https://documentation.opaycheckout.com/cashier-create.html).
- [Payment status](https://documentation.opaycheckout.com/query-payment-status.html).
- [API authentication](https://documentation.opaycheckout.com/payment-authentication.html).
- [Callbacks](https://documentation.opaycheckout.com/payment-notifications-callbacks.html) and [callback signatures](https://documentation.opaycheckout.com/callback-signature.html).
