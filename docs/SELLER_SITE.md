# Separate shopper and seller websites

`apps/web` is the shopper/creator website. `apps/seller` is a separate Next.js application for sellers and assigned business teams. They share domain logic and the authoritative SQLite marketplace, not client navigation or login state.

Run `npm run dev` to start both websites:

| Website | Local address         | Account roles                      |
| ------- | --------------------- | ---------------------------------- |
| Shopper | http://127.0.0.1:3000 | Buyer, creator                     |
| Seller  | http://127.0.0.1:3001 | Vendor, admin, support, rider, hub |

`npm run dev:shopper` and `npm run dev:seller` start them independently. `npm run build` builds both; `npm run start` serves both built applications. There is no public deployment or purchased domain. A future deployment can use independent hosts such as shop and sellers subdomains, with a reviewed shared backend/database arrangement. Running two copies with independent databases would not share orders.

## Shopper boundary

The shopper application does not import the business workspace client. Seller application links, business navigation and business demo accounts are removed. `/workspace`, `/seller`, `/vendor`, `/admin` and `/operations` return 404. Public product and approved store details remain part of shopping.

The shopper command endpoint permits shopping and creator actions only. Seller signup, role conversion, listing, stock, fulfilment and staff commands are blocked even when called directly. Seller/staff credentials cannot establish a shopper session. Recovery and reset tokens cannot cross account-role boundaries between websites.

## Business website

The seller website has a dedicated sign-in and registration page. Approved sellers can manage inventory, relevant private requests, offers, paid fulfilment, item cases and payouts. New registrations create a vendor account and pending application transactionally; they cannot list, quote or fulfil before the existing approval policy allows it. Shopper accounts cannot sign into this website. Existing single-role accounts are not silently converted.

Admin, support, rider and hub demos live on the business website. Their role checks and row-level domain filtering remain unchanged. A vendor cannot grant themselves a staff role. Business pages redirect unauthenticated visitors to `/login`; the API resolves the authenticated role on the server. Consumer routes such as `/bag`, `/explore` and `/find` do not exist here.

Both websites use shared authenticated media handlers. A seller can read only their own evidence and the approved garment crops they need. The buyer's source inspiration photo, identity, budget and other sellers' offers remain private. Inventory changes and order handovers are visible to the appropriate buyer through the shared marketplace data.

## Sessions and origins

The shopper cookie is `outfynd_shopper_session`; the business cookie is `outfynd_seller_session`. Both are HttpOnly, SameSite Strict and host-only; HTTPS enables Secure. Migration 005 adds a portal column to sessions. Each HTTP website requires both its own cookie and a session explicitly bound to its portal. Copying a token under the other website's cookie name does not grant access. Existing unscoped demo sessions are ignored; users sign in again.

Mutations continue to require a same-origin request. `OUTFYND_ORIGIN` applies to the shopper site and `OUTFYND_SELLER_ORIGIN` to the seller site; loopback origins are used by default in the local demo. Domain code can still create unscoped sessions for direct tests, but HTTP handlers do not accept those.

The two applications share local public brand/reference assets through `apps/seller/public`, a relative symlink to `apps/web/public`. Private media and model files remain outside the public folder. The seller site does not register the shopper service worker.

## Verification

Domain tests cover portal-specific commands and role lists, cross-role sign-in/recovery denial, bound sessions and atomic pending seller registration. Browser tests exercise both sites on ports 3100 and 3101 using an isolated shared database. Checks cover copied-token denial, independent sign-in/sign-out, missing shopper workspace pages, seller stock updates reflected in shopping, pending-application restrictions, and existing multirole order and private-request journeys. Captures are saved under `docs/screenshots/seller-*.png`.

The business demo role buttons are local synthetic facilities, as before. Live mode still fails closed. Production hosting, identity/payment/logistics integrations, deployment-origin hardening and production session/security review remain outside this local implementation.
