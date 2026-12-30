# outfynd

See it. Fynd it. Wear it.

A working, country-neutral fashion marketplace with automatic regional pricing and worldwide country/city fields. The shopper PWA and seller website run as separate Next.js applications. The seller site also hosts role-restricted operations, support, rider and hub workspaces. Shared TypeScript domain rules live in `packages/domain`; SQLite and private photographs stay in `.data`.

## Run locally

Requires Node.js 24.12+ and npm. No external account or API key is needed.

```sh
npm ci
npm run dev
```

The command starts two independent websites:

- **Shoppers:** http://127.0.0.1:3000
- **Sellers and assigned business teams:** http://127.0.0.1:3001

Discovery on the shopper website is available as a guest. Save or follow to open sign-in, then choose **Continue as David**. Verification, payments, delivery, catalogue identities and payouts are simulated. Optional photo AI runs real local models after the one-time setup below. The server binds to loopback; nothing is published.

The database migrates and seeds automatically on first use. To reset, stop the server, run `npm run db:reset`, then restart `npm run dev`. Reset deletes the synthetic local database and uploaded demo media. The browser’s optional address and request drafts are separate; clear site data to remove them.

## International settings

Use the globe control on Home, Profile or the desktop navigation to change country, display currency and time zone. Initial settings use the device locale/time zone, with an edge-country hint where available. Preferences persist on the current website. Browsing prices are estimates. With external payments off, confirm a five-minute local-currency demo total at checkout; its receipt keeps the accepted currency after preferences change. Connected checkout uses only supported provider currencies. Rates are cached and an outage keeps original-currency prices available. Registration, profiles, requests and checkout accept worldwide cities and countries.

Use **Profile → Delivery addresses** to save up to 10 private addresses and choose a default. Checkout fills the selected address and can save a new one without leaving review. Address country stays separate from display currency, and region/postal-code fields are optional. Edits and removals do not change destinations on existing orders. These are field checks; a carrier has not verified the address.

Both websites use outfynd’s original burgundy and citron logo colours, cream text and water-like glass navigation. **AI-assisted photo shopping is the buyer priority:** bring a photo or look, review actual similar pieces or private seller offers, confirm sizes and budget, then assemble one basket. Home leads with **Fynd with a photo**, the photo-shopping journey and three creator looks for inspiration. A layered reflective background continues into Fynd’s glass upload panel. Catalogue search supports the journey lower on Home; **Shop** keeps the product grid and filters on its own page, and **Explore** has For you and Following outfit feeds. The separate seller studio leads with a daily work queue, preparation tasks and inventory/request shortcuts. See [design notes](docs/DESIGN.md) for the palette, style files and screenshots.

Prices appear on citron supermarket-style tickets attached to the product and outfit photographs, with bold localized amounts and decorative barcode details. Outfit tickets show the look subtotal; delivery and checkout totals keep their own labels.

Navigation uses iPhone-inspired glass app icons with rounded reflections and warm highlights: a desktop side grid, floating mobile docks and an **Apps** button that opens a searchable launcher. Choose a labelled icon to open its real page. Shopper and business menus stay separate; seller menus respect the signed-in business role. Keyboard access, Escape, active-page labels and reduced-transparency preferences are supported.

Legacy catalogue locations below remain synthetic fixtures. Current payment and shipping adapters retain their configured country coverage; selecting a region does not enable unsupported international fulfilment. See [INTERNATIONAL.md](docs/INTERNATIONAL.md).

## Separate seller website

The shopper site has no seller application, business role switcher or workspace page. Visiting `/workspace` there returns 404. Business login and business commands are rejected on the shopper API. Buyers and creators cannot sign into the seller site.

The seller site has its own sign-in, registration, navigation and business account pages. Inventory, requests, offers, fulfilment, returns, payouts and applications share the authoritative marketplace data without exposing business screens to shoppers. New seller accounts begin pending approval. Staff still receive only the permissions of their assigned role.

Cookies have separate names and database sessions are bound to their website. Signing into one website does not replace the other website’s login. Old demo cookies from before the split are ignored; sign in again. See [docs/SELLER_SITE.md](docs/SELLER_SITE.md) for boundaries and local deployment details.

## Provider connections

The seller website now has **Connected services** at `http://127.0.0.1:3001/services`. OPay shopper checkout, separate Paystack payouts, Dojah identity checks, Resend email tests, Termii SMS tests and Shipbubble carrier quotes/bookings have server-side REST clients, saved operations and permission checks. Accounts and keys are not installed, so external services default to off. Provider testing is available after configuration; production activation remains blocked. Run `npm run services:check` and follow [docs/OPAY.md](docs/OPAY.md) for OPay or [docs/SERVICES.md](docs/SERVICES.md) for other services. Existing Paystack orders keep their original provider. No real provider action was performed during implementation.

## Local photo AI

Fynd uses one photo studio for the reference image, similar listings and outfit review. Its Find pieces → Choose sizes → Review fit strip follows actual analysis and confirmed choices. Suggestions retain their Similar label, and retail price tickets sit on the product photos. The glass review panel keeps selected variants and the merchandise subtotal together.

```sh
npm run ai:setup
npm run dev
```

Setup downloads about 299 MiB of pinned public OWL-ViT and CLIP model files to `.data/ai-models` once. It needs internet access; inference then runs on this machine with remote model loading disabled. No API key, paid service or external photo upload is used. Models are already installed in this workspace. An optional absolute `OUTFYND_MODEL_DIR` selects a different model folder.

Sign in as David and open the **Fynd** tab. Upload a private photo to start analysis automatically, tap a detected piece, then filter similar stock by size, price, colour or city. Choose a listing, confirm its size and add it to the bag. No size is chosen automatically. To ask sellers instead, use the suggested pieces, review the crops and submit **Fynd my pieces**. Edited or missing pieces can be cropped manually and searched again with **Search these crops with AI**. To assemble an outfit from the photo, choose a listing and size, then select **Use in my fit** for each piece. **Your photo fit** keeps the choices and combined merchandise total across refresh. Change or remove any piece before adding all chosen pieces to the bag together. Changed prices and unavailable stock require review. The supported categories are jackets, tops, jeans, trousers, skirts, shoes and bags. Missing models or failed analysis leave manual cropping available.

`npm run ai:smoke -- look-1` executes real inference and writes a private diagnostic under `.data/ai-checks`. `npm run ai:index` prepares and caches the public catalogue in the local database. `npm run ai:evaluate` checks detection and reference retrieval across the six supplied photos; those same photos are indexed, so this is not a test of unseen-photo accuracy. See [docs/AI.md](docs/AI.md) for model provenance, queue behaviour and limitations.

## Demo accounts

Use **Profile → Switch demo account** on the shopper website for buyers and creators. The separate seller sign-in page offers business demos; signed-in business users can switch from **Business account**. For password sign-in, each seed ID below has email `<id>@demo.outfynd.test` and password `outfynd-demo-2026`.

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

1. Scroll Home to the outfit grid and tap the jeans ring on Kola’s look. Only the jeans are selected at **₦30,000**. Choose **W34 / L32** and add them to the bag. You can also find individual pieces directly through **Shop**.
2. Open the whole look. Confirm jacket **L**, tee **M**, jeans **W34 / L32**, sneakers **EU 42**. It totals **₦118,000**. Removing sneakers gives **₦80,000**. Consolidated delivery to Lagos adds **₦6,500**, producing **₦124,500**. EU 45 is also available.
3. Place the order and use the local payment simulator. Test failure, delayed confirmation, retry or replay. Payment is confirmed on the server before seller tasks appear.
4. Switch to each seller, open **Fulfilment**, confirm the exact variant and save the labelled synthetic evidence, or upload actual demo evidence. Each seller sees only their lines and own earnings.
5. Switch to the rider. Enter each displayed demo package code and record `collected`. At the hub, record `hub_received` then `consolidated`. Return to the rider and record `dispatched`.
6. The buyer acknowledges receipt using the displayed demo receipt code. Open a wrong-size claim for one line; a correctly supplied but uncomfortable size uses **Fit exchange**.
7. Operations can advance the test clock by 49 hours. Undisputed lines become eligible once their snapshotted return and payout windows close. A submitted payout still requires a separate simulated bank confirmation. Resolve an affected refund and inspect the unchanged original ledger plus reversal entries and creator reward status.

For requests, use **Find my fit**. With local models installed, choose **Analyse photo**, review the garment regions and colour suggestions, then enter each size. CLIP compares real catalogue photographs and published tagged-look crops; visual suggestions remain **Similar**. Manual editable regions and tags also work, with immediate inventory results. Uploaded photos enter a human privacy review before garment crops reach vendors. Only approved, relevant vendors receive those crops; the source image, buyer identity, ceiling and competitors’ offers remain private. The six supplied fixtures are labelled offline fixtures, with no AI confidence claims. Compare complete baskets by delivered value, preparation/route time or reviewed visual ordering and known catalogue identity. Confirm every listed variant before adding a plan.

New vendors generate a random 15-minute capture code, consent to synthetic verification and submit stock/workshop evidence. An administrator reviews them. Actual listing photos, original public posts and offer evidence enter human moderation before publication or sharing. No chat, comments, direct contact links or off-platform payment path exists.

Creators can position the rings on each new post: open **Profile → Post an original look**, tag up to ten pieces, then choose a piece and tap its position or drag its ring. Arrow keys and labelled percentage controls also work. Coordinates are saved relative to the photograph and used by the shopping feed.

Open **Saved → New collection** to group looks privately. Add saved looks to any number of collections, rename a collection or delete it while keeping the looks in All saved. Removing a bookmark removes that look from your collections. Names and membership are visible only to the owner.

Tap a creator’s name on Home or **Original by…** on a look to open their public profile. Creators can edit their public bio from Profile; their saved looks, preferences and measurements are private. **Repost this look** opens an attributed repost editor. Reposts keep the original photograph, product tags and earnings recipient. Blocked profiles can be unblocked from **Profile → Blocked profiles**.

## Commands and verification

```sh
npm run dev:shopper   # only the shopper site
npm run dev:seller    # only the seller site
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run test:a11y    # core screens, contrast, landmarks and keyboard dialogs
npm run format:check
npm run build
npm run start
```

Browser tests use the installed Google Chrome, an isolated database and separate shopper/seller servers on ports 3100 and 3101. Install Chrome first if absent. The test servers share and reset only `.data/e2e`. Production build output uses `.next-build`, test development output uses `.next-e2e`, and the normal preview uses `.next`, so they can coexist.

The accessibility checks run axe against core shopper screens and seller sign-in/inventory at mobile and desktop widths. Keyboard journeys cover skipping navigation, named dialogs, Tab wrapping, Escape, restored opener focus and focus after page navigation. These automated checks complement manual testing with assistive technologies.

`npm run jobs` processes due jobs once. A 30-second local worker and state reads also process matches, expiry and settlement transactionally. `node scripts/inspect-browser.mjs` saves running mobile and desktop captures in `docs/screenshots`.

## Implementation and limits

Money uses integer minor units. The existing catalogue and journal remain in NGN; regional display prices use dated Frankfurter reference rates. Native-currency demo invoices store a separate immutable billing snapshot. Server quotes bind the current buyer, bag and delivery, expire after five minutes and are consumed atomically with stock reservations. Dates are displayed in the selected time zone, while stored timestamps stay in UTC. See [international settings](docs/INTERNATIONAL.md). Stock reservations and seller order/value limits use SQLite `BEGIN IMMEDIATE` transactions. Checkout keys, provider-simulator events, scans, rewards and payout-line claims have unique constraints. Order snapshots preserve product, size, colour, measurements, seller, price, source attribution, percentages and timing policy. The balanced journal is append-only with database triggers.

Commission sales charge 10% once; eligible creator rewards use 2% from that platform share. Authorised fixed retail listings instead preserve a private supplier-net agreement and use the residual margin. Negotiation is an explicit bounded 3% demo quote, honours seller opt-in and floors, and shows actual buyer savings before acceptance. Existing paid agreements are immutable. Attribution follows the latest explicitly selected source for an item within seven days; original creator IDs survive attributed repost records. Self-referrals and duplicate rewards are excluded.

Sessions use random HttpOnly SameSite cookies, scrypt password hashing, a 24-hour real-time expiry and server-resolved roles. Mutations require an allowed same-origin request and are rate-limited. Media uploads have type, byte and pixel limits, are re-encoded without location metadata, and private reads check object ownership/need. Public assets alone are cached for offline use; API responses and private photos are never service-worker cached.

See [PROGRESS.md](PROGRESS.md) for executed checks and [docs/REMAINING.md](docs/REMAINING.md) for unfinished scope. This is a local implementation, not a production launch. Live mode fails closed; no real charges, withdrawals, identity requests or dispatches can run. Native clients, PostgreSQL deployment and provider-specific security/privacy/payment review remain outstanding.

## References and adapters

Original inputs are preserved under `outfynd-codex/references`; the archive was separately extracted under `references/archive`. The six fashion photographs and first four garment crops come from those supplied assets. They are demo references, never live vendor proof. Scalable brand artwork and the bundled DM Sans fonts are local; the font licence is in `apps/web/public/brand/FONT-LICENSE.txt`. Run `node scripts/assets.mjs` to reproduce the image cuts and artwork.

Typed identity, matching, notification, payment, logistics and object-storage contracts are in `packages/domain/src/adapters.ts`. The local media implementation uses a filesystem-backed authenticated route. Photo AI uses the local worker in `packages/ai`; private inputs and internal similarity scores are not exposed to other accounts. Configure reviewed live adapters, a durable worker, PostgreSQL, private object storage with short-lived signed URLs and an explicitly allowed public origin before a future deployment. Do not enable live mode by bypassing its guard.
