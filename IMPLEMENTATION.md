# Implementation checklist

- [x] Inspect and extract reference artwork; build reusable brand assets.
- [x] Ship Home → Explore → Shop the look → persistent bag → simulated order.
- [x] Add accounts, creator actions and private requests with structured offers.
- [x] Add vendor approval, variants, inventory, trust limits and fulfilment.
- [x] Add integer pricing, attribution, balanced ledger and negotiation policy.
- [x] Add delivery scans, line-level disputes, refunds and timed settlement.
- [x] Add persisted operations workspace, audit history and feature flags.
- [x] Exercise domain, API and browser journeys; check mobile and desktop.
- [x] Document startup, accounts, reset, adapters and outstanding production work.

These checks describe the local vertical slices. They do not mean every feature in the product brief is complete. See docs/REMAINING.md for the explicit gaps.

Local implementation: TypeScript workspace, Next.js responsive shopper PWA and role workspaces, reusable domain package, SQLite migrations and filesystem media. No credentials or live transactions. Native Expo clients and PostgreSQL deployment remain separate follow-up integration work; the browser is the executable target in this workspace.
