# outfynd

See it. Fynd it. Wear it.

A working local fashion-marketplace demo for Lagos and Ibadan. The shopper PWA and independent seller, operations, support, rider and hub workspaces run in one Next.js application. Shared TypeScript domain rules live in `packages/domain`; SQLite and private photographs stay in `.data`.

## Run locally

Requires Node.js 24.12+ and npm. No external account or API key is needed.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:3000**. Discovery is available as a guest. Save or follow to open sign-in, then choose **Continue as David**. All verification, payments, delivery, matching fixtures and payouts are explicitly simulated. The server binds to loopback; nothing is published.

The database migrates and seeds automatically on first use. To reset, stop the server, run `npm run db:reset`, then restart `npm run dev`. Reset deletes the synthetic local database and uploaded demo media. The browser’s optional address and request drafts are separate; clear site data to remove them.

## Demo accounts

Use **Profile → Switch demo account**. For password sign-in, each seed ID below has email `<id>@demo.outfynd.test` and password `outfynd-demo-2026`.

| ID                        | Role / purpose                                                          |
| ------------------------- | ----------------------------------------------------------------------- |
| `david`, `amaka`          | Independent buyers in Lagos and Ibadan                                  |
| `creator-1` … `creator-6` | Kola, Teni, Femi, Ada, Tayo and Zainab                                  |
| `vendor-lagos`            | Form & Thread                                                           |
| `vendor-shoes`            | Sole Studio                                                             |
| `vendor-ibadan`           | Denim Yard                                                              |
| `vendor-pending`          | New maker studio, awaiting verification and review                      |
| `admin`                   | Approvals, moderation, disputes, payout exceptions, rules and audit     |
| `support`                 | Support, moderation and item cases; no vendor approval or ledger access |
| `rider`, `hub`            | Assigned package handovers and consolidation                            |

## Try the complete journey

1. Tap the jeans ring on Kola’s look. Only the jeans are selected at **₦30,000**. Choose **W34 / L32** and add them to the bag.
2. Open the whole look. Confirm jacket **L**, tee **M**, jeans **W34 / L32**, sneakers **EU 42**. It totals **₦118,000**. Removing sneakers gives **₦80,000**. Consolidated delivery to Lagos adds **₦6,500**, producing **₦124,500**. EU 45 is also available.
3. Place the order and use the local payment simulator. Test failure, delayed confirmation, retry or replay. Payment is confirmed on the server before seller tasks appear.
4. Switch to each seller, open **Fulfilment**, confirm the exact variant and save the labelled synthetic evidence, or upload actual demo evidence. Each seller sees only their lines and own earnings.
5. Switch to the rider. Enter each displayed demo package code and record `collected`. At the hub, record `hub_received` then `consolidated`. Return to the rider and record `dispatched`.
6. The buyer acknowledges receipt using the displayed demo receipt code. Open a wrong-size claim for one line; a correctly supplied but uncomfortable size uses **Fit exchange**.
7. Operations can advance the test clock by 49 hours. Undisputed lines become eligible once their snapshotted return and payout windows close. A submitted payout still requires a separate simulated bank confirmation. Resolve an affected refund and inspect the unchanged original ledger plus reversal entries and creator reward status.

For requests, use **Find my fit**. Unknown photographs use manual editable regions and tags, with immediate inventory results. Uploaded photos enter a human privacy review before garment crops reach vendors. Only approved, relevant vendors receive those crops; the source image, buyer identity, ceiling and competitors’ offers remain private. The six supplied fixtures are labelled offline fixtures, with no AI confidence claims. Compare complete baskets by delivered value, preparation/route time or known catalogue identity. Confirm every listed variant before adding a plan.

New vendors generate a random 15-minute capture code, consent to synthetic verification and submit stock/workshop evidence. An administrator reviews them. Actual listing photos, original public posts and offer evidence enter human moderation before publication or sharing. No chat, comments, direct contact links or off-platform payment path exists.

Creators can position the rings on each new post: open **Profile → Post an original look**, tag up to ten pieces, then choose a piece and tap its position or drag its ring. Arrow keys and labelled percentage controls also work. Coordinates are saved relative to the photograph and used by the shopping feed.

## Commands and verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run format:check
npm run build
npm run start
```

Browser tests use the installed Google Chrome, an isolated database and a separate server on port 3100. Install Chrome first if absent. The test server resets only `.data/e2e`. Production build output uses `.next-build`, test development output uses `.next-e2e`, and the normal preview uses `.next`, so they can coexist.

`npm run jobs` processes due jobs once. A 30-second local worker and state reads also process matches, expiry and settlement transactionally. `node scripts/inspect-browser.mjs` saves running mobile and desktop captures in `docs/screenshots`.

## Implementation and limits

Money is integer kobo. UTC timestamps are displayed in Africa/Lagos. Stock reservations and seller order/value limits use SQLite `BEGIN IMMEDIATE` transactions. Checkout keys, provider-simulator events, scans, rewards and payout-line claims have unique constraints. Order snapshots preserve product, size, colour, measurements, seller, price, source attribution, percentages and timing policy. The balanced journal is append-only with database triggers.

Commission sales charge 10% once; eligible creator rewards use 2% from that platform share. Authorised fixed retail listings instead preserve a private supplier-net agreement and use the residual margin. Negotiation is an explicit bounded 3% demo quote, honours seller opt-in and floors, and shows actual buyer savings before acceptance. Existing paid agreements are immutable. Attribution follows the latest explicitly selected source for an item within seven days; original creator IDs survive attributed repost records. Self-referrals and duplicate rewards are excluded.

Sessions use random HttpOnly SameSite cookies, scrypt password hashing, a 24-hour real-time expiry and server-resolved roles. Mutations require an allowed same-origin request and are rate-limited. Media uploads have type, byte and pixel limits, are re-encoded without location metadata, and private reads check object ownership/need. Public assets alone are cached for offline use; API responses and private photos are never service-worker cached.

See [PROGRESS.md](PROGRESS.md) for executed checks and [docs/REMAINING.md](docs/REMAINING.md) for unfinished scope. This is a local implementation, not a production launch. Live mode fails closed; no real charges, withdrawals, identity requests or dispatches can run. Native clients, PostgreSQL deployment and provider-specific security/privacy/payment review remain outstanding.

## References and adapters

Original inputs are preserved under `outfynd-codex/references`; the archive was separately extracted under `references/archive`. The six fashion photographs and first four garment crops come from those supplied assets. They are demo references, never live vendor proof. Scalable brand artwork and the bundled DM Sans fonts are local; the font licence is in `apps/web/public/brand/FONT-LICENSE.txt`. Run `node scripts/assets.mjs` to reproduce the image cuts and artwork.

Typed identity, matching, notification, payment, logistics and object-storage contracts are in `packages/domain/src/adapters.ts`. The local media implementation uses a filesystem-backed authenticated route. Unknown photos do not invoke a vision service. Configure reviewed live adapters, a durable worker, PostgreSQL, private object storage with short-lived signed URLs and an explicitly allowed public origin before a future deployment. Do not enable live mode by bypassing its guard.
