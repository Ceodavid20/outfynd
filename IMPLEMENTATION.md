# Implementation checklist

- [ ] Inspect and extract reference artwork; build reusable brand assets.
- [ ] Ship Home → Explore → Shop the look → persistent bag → simulated order.
- [ ] Add accounts, creator actions and private requests with structured offers.
- [ ] Add vendor approval, variants, inventory, trust limits and fulfilment.
- [ ] Add integer pricing, attribution, balanced ledger and negotiation policy.
- [ ] Add delivery scans, line-level disputes, refunds and timed settlement.
- [ ] Add persisted operations workspace, audit history and feature flags.
- [ ] Exercise domain, API and browser journeys; check mobile and desktop.
- [ ] Document startup, accounts, reset, adapters and outstanding production work.

Local implementation: TypeScript workspace, Next.js responsive shopper PWA and role workspaces, reusable domain package, SQLite migrations and filesystem media. No credentials or live transactions. Native Expo clients and PostgreSQL deployment remain separate follow-up integration work; the browser is the executable target in this workspace.
