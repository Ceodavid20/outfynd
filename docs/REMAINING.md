# Remaining scope and production dependencies

The local web demo implements the main shopping, private-request, seller, fulfilment, dispute and ledger journeys. It does not complete the full long-term product brief.

## Product work still outstanding

- Expo React Native / Expo Router clients. The reusable TypeScript domain and request contracts are ready; the executable client here is the responsive PWA.
- Full fit-exchange and replacement dispatch loops, return-label capture, international and regional carrier legs across separate hubs, inspections and payout-destination change / reverification screens. Current handovers use one assigned rider and hub, and those follow-up cases remain platform-reviewed.
- Automated OCR/QR/contact detection, garment segmentation, fashion-specific model evaluation and broader category support. Local OWL-ViT detection and CLIP image embeddings are implemented; public/commercial uploads still require human review. Colour and garment suggestions need buyer confirmation, and product identity remains unverified.
- Automated creator referral-ring investigation, evidence similarity/reuse detection and a qualified-tier review beyond the configurable local trust/cap examples. Current fraud and verification concerns can be routed to audited human support/moderation.
- Optional styling, wardrobes, recommended outfit-completion editors, vendor plans, staff/store permissions, bulk CSV uploads, cohort-safe demand insights, sponsorships, campaigns and bulk procurement. Feature flags keep unimplemented modules out of primary navigation. Saved searches and relevant restock alerts are implemented.
- Full offline browsing after a cold refresh. Public assets and a reconnect screen are cached; authoritative stock, orders and payments require the local server. Requests keep local drafts and the server bag survives refresh.

## External and operational dependencies

- OPay, Paystack, Dojah, Resend, Termii and Shipbubble integrations now have a provider-test workflow, but account credentials and provider acceptance tests are still outstanding. Production activation remains blocked. Finish payment protection, refunds/reversals/chargebacks, verified identity-to-payout-name review, automatic recovery/order messaging and delivery receipts, carrier-backed address verification, live shipping totals at checkout and tracking/return mappings. Do not assume a gateway offers escrow or use a database journal as regulated custody. See [SERVICES.md](SERVICES.md).
- A production privacy, consumer-rights, retention/deletion and onboarding review, plus consent wording, incident handling and an actual deletion worker. The demo records deletion requests and minimises stored verification data; it does not claim legal compliance.
- PostgreSQL migrations/driver and concurrency checks, cloud private media with signed URLs, backups, restore drills, a durable worker and job retry/dead-letter operations, observability and reconciliation with provider statements.
- Production session/CSRF/CSP hardening for the chosen deployment origin, review of recovery delivery, upload antivirus/content scanning, least-privilege reviewer access and a full security assessment. Local passwords and role switching are synthetic demo facilities. Live actions are deliberately blocked.
- Manual accessibility audit with assistive technologies and native-device performance/network testing. Automated axe checks now cover core shopper screens and seller sign-in/inventory at mobile and desktop widths, with keyboard journeys for navigation and dialogs. Responsive browser checks also cover 320px, 390px, 430px and desktop layouts; these do not replace testing with assistive technologies and native devices.

The next session should start from the recorded checks in PROGRESS.md, preserve the working local journeys, and address these items as distinct verified modules. No service account, paid integration or deployment is required to inspect the present demo.

## Completed since the first local demo

- Private international delivery address book, default selection, editing/removal and inline checkout saving. The server resolves saved details and rejects stale versions; orders preserve their accepted destinations after address edits or removal. Fields are validated without requiring a particular country's postal format. Live carrier verification remains outstanding.
- Country-neutral branding, device/edge-assisted country detection, saved country/currency/time-zone preferences, dated reference-rate price conversion, zero-/three-decimal currency handling, localized money/date inputs and worldwide country/city validation. Local-currency demo checkout now confirms five-minute server quotes and preserves accepted billing amounts on receipts. Existing financial records retain their source currency. Live multi-currency settlement, provider coverage in additional countries and cross-border delivery quotes remain separate operational work; unsupported routes fail closed. See [INTERNATIONAL.md](INTERNATIONAL.md).

- Keyboard and screen-reader foundations on both websites: skip links, focusable main content, focus after page navigation, distinguishable landmarks, stronger text contrast and named dialogs with Tab wrapping, Escape and restored opener focus. Run `npm run test:a11y` for the automated checks.
- Creator product-ring placement with photo taps, dragging, keyboard controls and saved photo-relative coordinates.
- Private named collections in Saved: create, rename, group looks, remove membership and delete a group while keeping saved looks. Other accounts, vendors and reviewers cannot access the owner's private collections.
- Public creator pages with opt-in bios, city, styles, original/repost galleries and recorded follower counts. Preferences, measurements, likes and collections stay private. Reporting, blocking and unblocking are available.
- Attributed repost editor: the server preserves the original photo, tags, marker positions and reward recipient across reposts. Duplicate reposts are deduplicated, contact solicitations are rejected, and hiding the original hides its reposts from discovery.
- Local private-photo AI: pinned CPU models, reviewable crops and colours, similar inventory photos, confirmed-size filtering and visual basket ordering. Model files must be installed once; see [AI.md](AI.md).
- Separate shopper and seller Next.js websites, with website-specific sessions, business registration, role-filtered demo accounts and server-side command restrictions. The shopper workspace route is removed.
- A photo outfit review now groups buyer-confirmed listings and sizes with a merchandise subtotal and atomic bag addition. This is a selection/review tool; automatic styling and wardrobe recommendations remain future work.
