# External service connections

Outfynd now contains real REST integrations for OPay, Paystack, Dojah, Resend, Termii and Shipbubble. No provider credentials are installed in this workspace, so no external connection has been exercised against an account. The clients and marketplace transitions are tested with injected provider responses. The ordinary demo continues to work without keys.

OPay is the default for new shopper payments. Paystack retains existing payment operations and the separate seller payout integration. See [OPAY.md](OPAY.md) for OPay setup.

The supported activation stage is **provider testing**, not production. `OUTFYND_SERVICES_ENV=off` is the default. `test` allows individually configured test connections. `live` is blocked; the existing production marketplace guard remains in place. Adding live keys does not enable real charges or payouts.

## Accounts to create

| Service                            | Provider                                    | Account setup                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shopper payments                   | [OPay](https://merchant.opaycheckout.com/)  | Obtain Checkout v1 merchant ID and public/private test credentials. See [OPAY.md](OPAY.md).                                                                        |
| Seller payouts and legacy payments | [Paystack](https://dashboard.paystack.com/) | Obtain a test secret. Transfer access and account balance must be checked with Paystack.                                                                           |
| Seller identity and selfie checks  | [Dojah](https://app.dojah.io/)              | Obtain a sandbox App ID and secret for hosted EasyOnboard verification. Use sandbox identities.                                                                    |
| Transactional email                | [Resend](https://resend.com/)               | Verify the sending domain and create a sending-only API key.                                                                                                       |
| Transactional SMS                  | [Termii](https://accounts.termii.com/)      | Obtain the dashboard API origin, an API key and an approved transactional sender ID. Enable the DND transactional route. Test messages may consume account credit. |
| Carrier delivery                   | [Shipbubble](https://app.shipbubble.com/)   | Enable API access and obtain the **sandbox** key. Set up validated pickup/delivery address codes and the package-category ID in Shipbubble.                        |

Outfynd does not create provider accounts or submit their business onboarding on your behalf. Provider acceptance, prices, geographic coverage and account permissions must be checked in the relevant account.

## Configure locally

1. Copy `.env.example` to `.env.local` in the repository root. This file is ignored by Git. Keep all secret keys server-side and out of chat.
2. Set `OUTFYND_SERVICES_ENV=test`. Fill only the providers being tested. The setup can happen one provider at a time.
3. For OPay, follow [OPAY.md](OPAY.md). For new Paystack checkouts, set `OUTFYND_PAYMENT_PROVIDER=paystack`. For Paystack credentials, use `PAYSTACK_SECRET_KEY=sk_test_…` and set `OUTFYND_ORIGIN=http://127.0.0.1:3000`. Other non-loopback origins must use HTTPS.
4. For Dojah, fill `DOJAH_APP_ID` and `DOJAH_SECRET_KEY`. For signed webhook delivery, also set the subscription's `DOJAH_WEBHOOK_SECRET`.
5. For email, fill `RESEND_API_KEY` and `OUTFYND_EMAIL_FROM`. The default allowed recipient is Resend's `delivered@resend.dev` test sink. A different test recipient requires an explicit `OUTFYND_TEST_EMAIL_TO` setting.
6. For SMS, fill `TERMII_API_KEY`, `TERMII_BASE_URL`, `TERMII_SENDER_ID` and `OUTFYND_TEST_SMS_TO`. Only that recipient can receive test messages.
7. For delivery, fill `SHIPBUBBLE_API_KEY=sb_sandbox_…` and set `SHIPBUBBLE_TEST_KEY_CONFIRMED=true`. Production keys are rejected.
8. Run `npm run services:check`. This prints missing setting **names**, never their values, and makes no provider calls.
9. Restart `npm run dev` so both sites load the root `.env.local`. Direct workspace Next commands do not load that root file automatically.

Open the seller website at `http://127.0.0.1:3001/services`. Administrators see all six connection statuses, provider dashboard links, test-message controls, payout-destination reviews, eligible transfers, carrier quotes and saved activity. Vendors see only their own identity session, masked payout destination and activity. Buyers cannot open this workspace or run its commands.

## Implemented workflows

**Payments.** A shopper creates an order using the existing confirmed bag and stock reservation. If the selected payment provider’s test settings are available, the order shows hosted test checkout. The server supplies the immutable order amount in kobo, buyer email, generated reference and allowed return URL. The buyer returns to the order and selects **Check payment status**. A redirect never marks an order paid: server verification must match the saved reference, amount, currency and test environment. Confirmed payments consume reserved stock and produce the existing order, parcel and ledger transitions once. Payment simulators cannot confirm provider-managed orders. Late payment on an expired/cancelled reservation is recorded for manual reconciliation without releasing fulfilment.

**Seller identity.** A vendor consents and opens Dojah's hosted photo-ID/selfie flow. The server stores the session reference, consent version/time and the minimum check summary. Both the ID and selfie checks must pass after a `Completed` result. Completed provider checks do not approve the vendor automatically or replace the platform's evidence review. No NIN, BVN, ID document or selfie is stored in the operation record. Pending sessions retain their hosted link so the seller can resume.

**Payouts.** A vendor submits a provider test bank code and account number. Paystack resolves the account and creates a recipient. Outfynd stores the recipient code, resolved name, bank code and last four digits; the full account number is not persisted. Staff must review the destination. An administrator can start a test transfer only for an already eligible/submitted local payout with that reviewed destination. Amounts come from the payout record, and dispute holds are checked again. A transfer-initiation response does not settle the payout. Server verification must match the reference, amount and recipient/transfer code before the existing settlement transition runs. Simulator confirmation is blocked for provider-managed payouts. Reversals and ambiguous responses require reconciliation.

**Email/SMS.** Administrators can send a fixed connection-test message to the explicitly permitted recipient. Resend receives a stable idempotency key. Provider acceptance is shown as `accepted`, not delivered. Interrupted sends are held for review. Automatic account recovery, order/fulfilment templates, contact verification, communication preferences and delivery/bounce receipts are not connected yet; existing in-app notices continue to work.

**Delivery.** Administrators can obtain pickup-only carrier quotes for paid, consolidated parcels. Address codes, category, dimensions and unit weights must be provided explicitly. Item names, quantities and values come from the order snapshots. Prices are converted from provider naira values to integer kobo without silently rounding unsupported precision. Booking requires the reviewed courier, service and amount; quotes expire locally after 30 minutes. Booking does not change the buyer's agreed delivery total or mark a parcel dispatched/delivered. Interrupted bookings are held for review and are never automatically sent again. Address-validation screens, provider tracking-to-parcel mapping, live delivery pricing at buyer checkout and returns carrier flows remain follow-up work.

## Signed events and durable reconciliation

Register these endpoints once a public HTTPS deployment or explicitly authorised test tunnel exists:

- OPay: `https://CALLBACK_ORIGIN/api/webhooks/opay`.
- Paystack: `https://SHOPPER_ORIGIN/api/webhooks/paystack`.
- Dojah: `https://SELLER_ORIGIN/api/webhooks/dojah`.

Both websites provide the signed handlers. Paystack uses `x-paystack-signature` with HMAC-SHA512 and the Paystack test secret. Dojah uses `x-dojah-signature` with HMAC-SHA256 and the webhook subscription secret. Paystack and Dojah verify the exact raw body. OPay verifies its documented canonical payload using HMAC-SHA3-512; see [OPAY.md](OPAY.md). Invalid signatures are rejected before an event is stored; raw identity/customer payloads are never retained. Unsupported/unowned events do not create order changes.

Migration 007 adds owner-bound service operations, reviewed payout destinations and a persistent deduplicated event queue. The handler acknowledges only after saving the event. It then reconciles by fetching the provider record rather than trusting the event's success claim. Failed reconciliation is retried with backoff, with a review state after repeated failures. Stale running operations require reconciliation; workers do not blindly repeat an external send, transfer or shipment.

```sh
npm run services:worker # keep queued provider-test reconciliation running
npm run jobs            # process local jobs and provider reconciliation once
```

Neither command creates a new payment session, transfer, identity session, message or shipment. The provider worker only checks saved event references. Local `jobs` also retains the existing simulated marketplace timers. Public webhook delivery cannot reach a loopback-only preview; explicit payment/verification/transfer status checks work for local provider testing.

## Production activation still required

The test integrations are not a claim of live connectivity. Before lifting the live guard, finish provider-account acceptance tests, provider-supported marketplace payment protection and settlement/refund/reversal/chargeback handling, verified identity-to-payout-name review, real account recovery and messaging consent, live checkout shipping quotes, private production media/retention/deletion, deployment authentication hardening, PostgreSQL concurrency and durable worker operations. Paystack transaction/transfer APIs are not treated as escrow or as proof of regulated custody.

No service account, actual charge, withdrawal, verification request, message send, shipment booking, paid integration or public deployment was used while implementing this module.

## API references used

- [Paystack transactions](https://paystack.com/docs/api/transaction/), [transfers](https://paystack.com/docs/api/transfer/), [transfer recipients](https://paystack.com/docs/api/transfer-recipient/) and [webhooks](https://paystack.com/docs/payments/webhooks/).
- [Dojah EasyOnboard](https://docs.dojah.io/api-reference/flows/easyonboard), [verification results](https://docs.dojah.io/api-reference/verifications/get-verification) and [signature verification](https://docs.dojah.io/get-started/security-best-practices).
- [Resend email API](https://resend.com/docs/api-reference/emails/send-email) and [idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).
- [Termii transactional messaging](https://developers.termii.com/messaging-api).
- [Shipbubble authentication](https://docs.shipbubble.com/get-started/authentication), [rates](https://docs.shipbubble.com/api-reference/rates/request-shipping-rates) and [shipments](https://docs.shipbubble.com/api-reference/shipments/create-shipment).
