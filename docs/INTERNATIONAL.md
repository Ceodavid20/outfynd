# International settings

outfynd's brand and primary flows are country-neutral. The original catalogue locations are synthetic fixtures, not a launch-country restriction.

Country, display currency and time zone are shared throughout each website. The globe control opens preferences, also available on the shopper Profile and seller sign-in/workspace. Saved preferences take priority. Otherwise the browser time zone and locale provide the initial country; valid Vercel/Cloudflare country headers can refine it when deployed. No GPS permission or separate IP-lookup service is used. Preferences persist in the current website's local storage.

Country/currency associations and time-zone mappings derive from Unicode CLDR 49, dated 24 December 2026. Country/region labels use `Intl.DisplayNames`; regional numbers, dates and currency precision use `Intl`. The derived dataset and [Unicode license](../packages/domain/UNICODE-LICENSE.txt) are included. Registration, account settings, seller applications, requests and checkout accept international country codes and free-form Unicode cities rather than two predefined cities. Address entry accepts international address lines without requiring a particular state's format.

## Prices and financial history

Existing catalogue prices, budgets, fees, order accounting and journal entries use **NGN minor units**. Migration 009 adds country/currency metadata without changing amounts, paid-order status, reservations or ledger entries. New listings continue to use this accounting currency. Regional preferences alone do not change an accepted order's currency.

Display conversions use the [Frankfurter v2 reference-rate API](https://frankfurter.dev/), queried by the server for the requested currency. No provider key is required. Quotes are validated, persisted and reused for six hours. Failed refreshes may use a clearly dated cached quote for up to seven days, with a 15-minute failure cooldown; older or unavailable quotes show original-currency prices. Concurrent identical requests share the fetch. Reference rates are estimates, and the UI labels converted prices with `≈`, a quote date and listing-currency notes. The hosted-payment button shows the supported provider amount and currency.

## Confirmed demo checkout

With external payments off, a buyer viewing a supported local currency can choose **Confirm total in USD** (or their selected currency) on Review order. `POST /api/checkout-quote` authenticates the buyer, checks the same-origin request, obtains a cached server reference rate and calculates the totals from the current bag. Browser-supplied rates and amounts are ignored. A quote expires after five minutes and is bound to its owner, bag quantities/variants/prices, delivery country/city and delivery mode. It does not reserve stock.

Checkout validates and consumes the quote in the same transaction as stock reservations. Expired, reused, mismatched and other buyers' quotes fail before completing an order. Retrying the same checkout key returns the existing order; a failed reservation rolls back quote consumption. The converted merchandise and delivery amounts sum exactly to the converted total, including zero- and three-decimal currencies.

Migration 010 adds the quote table without rewriting previous orders. New native-currency demo orders keep an immutable `billing` snapshot containing the currency, exact minor-unit amounts, reference rate/date and quote ID. The simulator and receipt use this snapshot even after regional preferences change. Source order totals, item agreements, simulated adjustments and seller journals remain NGN. This is a reference-rate demo invoice; no funds are exchanged or settled. Connected OPay/Paystack checkout rejects unsupported billing currencies before making a provider request, and native-currency demo quote creation/checkout is blocked while external payments are enabled.

Conversion and inverse conversion use decimal rational arithmetic and integer rounding. Currency precision comes from `Intl`: JPY has no fractional minor digits; KWD has three. Money inputs show local values but submit canonical integer amounts. Switching regions preserves the input's canonical amount, including amounts whose local display rounds to fewer digits. Price filters also operate on canonical amounts, so a currency switch does not silently reinterpret an existing budget.

Local deadlines preserve their UTC instant when time zones change. Local-to-UTC conversion rejects nonexistent or ambiguous clock-change times instead of silently shifting a deadline. Dates in order histories, requests, notifications and business operations use the selected time zone.

## Saved delivery addresses

Profile → Delivery addresses stores up to 10 owner-only places with a recipient, Unicode address lines/city, country, optional region and optional postal code. The first address becomes the default; selecting a different default leaves exactly one, and removing it promotes a remaining address. No country-specific postal pattern, compulsory state or phone format is assumed. Saving validates field lengths and control characters, not carrier deliverability.

Checkout starts with the default, lets the buyer select another address or enter a new destination, and supports inline saving. Country/city and the delivery text are resolved from the owner's saved record on the server; browser copies cannot replace them. Content versions reject stale edits and checkout with old details. Native-currency quotes also bind the selected saved-address ID/version, so switching or editing a saved place needs fresh confirmation. Existing manual-address checkout remains supported. Changing a default or regional display preference does not silently overwrite an in-progress delivery choice.

Migration 011 creates the address table without changing previous orders or journal amounts. Orders retain a delivery-text snapshot, country and city. Editing or deleting a saved address does not rewrite that snapshot. Private address books are absent from guest, other shoppers and all business-role bootstrap data. Address audit entries record action/ID only. The existing order permissions continue to restrict destination text outside the buyer's account; an assigned rider receives it only at dispatch. Production privacy/deletion and carrier-backed address verification remain separate work.

## Availability

Worldwide accounts and localized browsing do not imply worldwide provider coverage. The current OPay/Paystack, identity, payout and carrier integrations retain their existing supported-country/currency contracts. The server rejects unsupported provider actions before sending them. The demo supports domestic baskets in a seller's country; cross-border checkout requires a real route quote and currently fails with an explanation before reserving stock. No international carrier route, tax calculation, identity approval or native-currency settlement is fabricated.

Further work includes country-specific payment/verification/shipping adapters, native multi-currency settlement with reconciliation, taxes and reviewed cross-border carrier quotes. The account-free regional settings and display conversion work independently of those integrations.

## Verification

`tests/international.test.ts` covers country detection, decimal precision, inverse conversions, clock changes, rate caching/failure behavior, international registration and preservation of paid orders/journals during migration. `tests/checkout-quotes.test.ts` covers exact quote arithmetic, ownership, expiry, stale baskets, single use, idempotency, reservation rollback and provider rejection. `e2e/international.spec.ts` injects deterministic reference quotes to check US/UK/Japan pricing, persistence, input/UTC preservation, a Canadian seller and honest rate-outage fallback. `e2e/native-checkout.spec.ts` uses server-side reference fixtures to exercise confirmation, stale totals, browser price injection and receipts that retain their billing currency. Browser regression fixtures explicitly use `en-NG` and `Africa/Lagos` to preserve the original catalogue acceptance amounts. E2E servers never fetch external rates; fixture rates exist only in the isolated E2E database.

Sources: [Unicode CLDR supplemental data](https://github.com/unicode-org/cldr-json/tree/main/cldr-json/cldr-core/supplemental), [Frankfurter API](https://frankfurter.dev/).
