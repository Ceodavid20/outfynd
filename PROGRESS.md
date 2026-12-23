# Progress

Updated 23 December 2026. The source folder was empty apart from the supplied brief and reference bundle. A working TypeScript/Next.js local PWA and shared domain package are now implemented. Start with `npm run dev`; see README.md for accounts and the complete demo journey.

## Working local scope

- Six separately cropped look photographs, local fonts and scalable sliced-o identity; mobile Home, Explore, Saved and Profile; responsive desktop navigation; preserved search and bag state.
- Explicit apparel, waist/inseam and EU size selection; charts, vendor alternatives, quantities, price-change approval, atomic expiring stock reservations and idempotent multivendor checkout.
- Synthetic accounts, recovery, creator posting, social actions, privacy/deletion requests, manually cropped photo requests, private structured offers, counters and whole-basket delivered-cost comparisons.
- Human review gates for uploaded public/commercial media, private evidence authorisation, vendor registration, expiring random capture codes, synthetic verification, approvals, stock and trust caps.
- Commission and authorised fixed-retail pricing; opt-in bounded negotiation; immutable agreement/variant snapshots; attributed creator rewards; balanced append-only sale/refund/payout journals.
- Assigned rider/hub handovers; receipt confirmation; line-specific fault/fit-exchange cases; partial fulfilment approved by the buyer; refunds, payout eligibility/submission/bank-confirmation and a test clock.
- Persisted operations/support queues, policy versions, audit history, relevant restock alerts and saved searches. Unsupported optional modules are disabled.
- Added product-ring placement to creator posting: tap/drag, keyboard nudging and percentage controls; exact per-photo coordinates persist with the post. Tag selection respects the ten-piece server limit.

## Verification

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: 22 domain/integration checks passed.
- `npm run format:check`: passed.
- `npm run test:e2e`: all 8 Chrome browser journeys passed, including simultaneous last-unit checkout, private-media permissions, the multivendor delivery / dispute / settlement journey and navigation preservation. The creator journey also checks tapping, dragging, keyboard adjustment and the persisted product-ring coordinates.
- `npm run build`: passed with the final application code.
- Actual 320px, 390px, 430px and desktop screens inspected. Captures are in docs/screenshots.
- Product-ring editor inspected with mobile touch input and at desktop size; no horizontal overflow. Captures: `marker-editor-mobile.png` and `marker-editor-desktop.png`.

## Resume / limitations

Keep the executable local journeys intact. The full brief is not finished: native clients, provider integrations, extended return/replacement logistics, multi-hub carrier legs and optional growth modules are recorded in docs/REMAINING.md. Live mode fails closed. No real identity numbers, bank data, charges, withdrawals, dispatches, paid services or public deployment were used.

Browser checks use `.data/e2e` and port 3100, independently of the preview database. Stop the preview before `npm run db:reset`. Domain code should be reloaded by restarting the server after a substantial change; data persists in SQLite.
