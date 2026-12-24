# Progress

Updated 24 December 2026. The local marketplace now runs separate shopper and seller Next.js websites, with shared TypeScript domain rules, SQLite migrations and private filesystem media. `npm run dev` starts shoppers on port 3000 and sellers on port 3001. See README.md for accounts and walkthroughs.

## Working local scope

- Shopper PWA: six supplied look photographs, Home/Explore/Saved/Profile, garment shopping, explicit size confirmation, charts, alternatives, persistent bag and integer-kobo totals.
- Accounts and creator tools: original posts, photo-relative marker editor, private likes/follows, owner-only named collections, public creator profiles, attributed reposts and block management.
- Private requests: manual crops or actual local OWL-ViT detection and CLIP visual suggestions, reviewable categories/colours, explicit sizes, structured seller offers and complete basket comparisons. AI suggestions remain Similar and private uploads retain human privacy review.
- Photo-to-shopping AI: automatic private-upload analysis, tappable garment outlines, current size/price/city/colour filters, direct listing and explicit size selection before adding to the bag. Analysis resumes across refresh; edited crops can be embedded and searched again. Fynd is a main navigation tab.
- Complete photo outfit review: collect explicitly selected listings and sizes, restore the fit after refresh, inspect its combined item subtotal, change/remove pieces and add them together. The server rejects stale confirmed prices and rolls back a batch if stock or price checks fail.
- Local AI: pinned public quantized weights installed in `.data/ai-models`; inference runs on the CPU without external model calls. Durable owner-only jobs, bounded queue, worker timeout and cached public inventory/reference embeddings. Missing models and inference/network failures preserve manual entry. See docs/AI.md.
- Separate seller website: own sign-in, pending seller registration, business navigation, account settings, inventory, requests, offers, fulfilment, returns, payouts and applications. Assigned admin/support/rider/hub workspaces live there.
- Shopper separation: business links, seller application and business demo roles removed. The old shopper workspace page returns 404. HTTP command allowlists, role checks, separate cookie names and database-bound sessions prevent cross-website login or copied-token access. Recovery is restricted to each website's account roles. See docs/SELLER_SITE.md.
- Commerce: approved vendors, verification consent and capture codes, moderation gates, stock and trust caps, atomic expiring reservations and idempotent checkout/payment simulators.
- Money and fulfilment: immutable agreement/variant snapshots, bounded negotiation, original-creator rewards, balanced append-only journal, assigned handovers, receipt confirmation, item-specific cases, partial refunds and timed payout settlement.
- Persisted support/moderation queues, policy versions, audit history, relevant restock alerts and controllable test clock.

## Verification

- `npm test`: all 51 domain/integration tests passed, including AI ownership/ranking policy, migration preservation, portal sessions/recovery, pending seller registration and commerce rules.
- `npm run typecheck` and `npm run lint`: passed.
- `npm run build`: both shopper and seller production builds passed.
- `npm run test:e2e`: all 16 Chrome journeys passed, including shopper/seller isolation, separate sessions and recovery, stock updates reflected in shopping, pending seller registration, the full seller/rider/hub/buyer order journey, automatic private photo analysis, refresh/resume, real stock filters, explicit size-to-bag selection, reviewed-crop re-search, complete photo-outfit assembly and manual/network failure fallbacks. No tests were skipped.
- The new real-model prototype journey passed for one photo → jacket L, tee M, jeans W34 / L32 and sneakers EU 42 → ₦118,000 item subtotal → ₦124,500 Lagos delivery review. The complete regression suite passed after this addition.
- The six-photo reference retrieval check found 24 expected garments and retrieved each indexed reference first, with two extra proposed regions. This is a closed-catalogue smoke test, not unseen-photo accuracy.
- Actual model inference was exercised on supplied photos and through a private browser upload; detections and colour/similarity suggestions can be wrong and require review. No fit or product identity is inferred.
- The two seller isolation/registration browser journeys also passed again after the final mobile navigation spacing adjustment; the seller production build was refreshed successfully.
- Shopper and seller screens were inspected at mobile and desktop sizes; automated overflow checks cover 320px, 390px and 430px. AI, photo-outfit review and seller login/inventory captures are under docs/screenshots.
- Read-only preview checks returned HTTP 200 for both websites and their state APIs; shoppers expose buyer/creator demo roles and the seller site exposes business roles only.
- npm dependency audit after the local AI runtime dependency updates: zero reported vulnerabilities. No paid inference service or live integration was used.

## Resume / limitations

Keep both websites and the existing local journeys runnable. The full product brief remains larger than this implementation: native clients, production providers, extended return/replacement and multi-hub logistics, OCR/QR moderation, fashion-specific AI evaluation and optional growth modules remain in docs/REMAINING.md.

Live mode fails closed. No real identity numbers, bank data, charges, withdrawals, dispatches, paid services or public deployment were used. Model weights are local downloads, not a newly trained outfynd model.

The preview sites share `.data/outfynd.sqlite`. Browser tests share an isolated database in `.data/e2e` and use ports 3100/3101. Stop both previews before `npm run db:reset`; reset deletes only local synthetic database/media, not downloaded AI weights. Old pre-split demo cookies are ignored; sign in again. The source is in a Git repository; preserve pre-existing changes.
