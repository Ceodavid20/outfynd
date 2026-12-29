# outfynd visual direction

The selected combination is **1: quiet luxury** for shoppers and **8: a focused product interface** for the separate seller website. [COS](https://www.cos.com/en-us) and [Linear](https://linear.app/) are visual references. Both websites retain outfynd's wordmark, the supplied DM Sans fonts and the existing fashion photography.

## Shopper

An off-white canvas, charcoal/olive text, generous spacing, simple typography and small rectangular controls keep attention on the clothes. The scrolling home opens with catalogue search and a prominent photo-search action. Real category shortcuts lead into individual pieces and an outfit edit. This replaces the former full-screen/split-screen lookbook on both mobile and desktop.

The three discovery modes have distinct destinations. **Home** is the starting point, **Shop** (`/shop`) is a product catalogue with category, keyword, size, price, availability and sort controls, and **Explore** is an outfit grid with For you and Following feeds. **Fynd** stays directly accessible in navigation and at the top of Home. A catalogue piece opens its own `/product/:id` page; photo markers and whole outfits keep their existing look routes. Both buying paths require an explicit size. Standalone products do not invent creator attribution.

On mobile, Home, Shop, Fynd, Explore and Profile form the main navigation. Saved looks are accessible from the Home header and Profile. The desktop navigation includes Saved. Outfit cards retain markers anchored to the photograph, creator/follow controls, private save/like actions and the actual whole-look price.

Explore, photo search, product/size selection, saved addresses, bag/review and account pages share neutral surfaces and restrained borders. Photo-search selection states use clear labels and outlined regions. Existing prices, conversions, confirmed billing currencies and delivery notices retain their functional meaning.

## Seller studio

The independent seller site uses graphite backgrounds, light text, fine borders and restrained violet actions. Navigation and the store card give the workspace a stable hierarchy. Compact tables retain room for stock editing and visible focus. Forms, dialogs, service settings, business roles and recovery pages inherit the dark palette.

Photography is subdued on the seller sign-in page; authenticated business screens put real inventory and operations first. The overview brings daily tasks forward: paid pieces awaiting preparation, open buyer requests and variants with two or fewer units available. Each count links to the corresponding workspace. A preparation list, quick actions and store status replace the previous collection of equal-weight overview panels. Counts come from the seller's current data. The demo label describes the current workspace rather than suggesting a live provider connection. Status text remains visible alongside colour.

## Palette

| Role           | Shopper   | Seller studio |
| -------------- | --------- | ------------- |
| Canvas         | `#F7F7F2` | `#111216`     |
| Text           | `#262B24` | `#EEF0F5`     |
| Secondary text | `#666C62` | `#B0B4C0`     |
| Panel          | `#FDFDF9` | `#1A1C22`     |
| Border         | `#DEDFD7` | `#30333D`     |
| Focus/accent   | `#636D55` | `#BDB2FF`     |

## Source layout

- `apps/web/app/globals.css`: shared layout, components and default light tokens.
- `apps/web/app/shopper.css`: shopper composition and quiet-luxury treatment.
- `apps/web/app/discovery.css`: scrolling home, catalogue, outfit cards and discovery navigation, loaded after the shared shopper styles.
- `apps/web/components/discovery.tsx`: home sections, catalogue filtering and reusable product cards.
- `apps/web/components/seller-overview.tsx`: seller task counts, preparation list and workspace shortcuts.
- `apps/web/app/regional.css`: shared country/currency controls using theme tokens.
- `apps/seller/app/studio.css`: seller layout and dark tokens, loaded after shared styles. It replaces the old seller/editorial style layers.
- `apps/web/components/not-found-page.module.css`: portal-aware recovery artwork with its own semantic palette.

Some shared token names predate this design. Use the shared variables for component text and surfaces; avoid hardcoded light backgrounds in seller components. Root `data-portal` attributes distinguish the websites. Loading, offline, manifest and browser theme colours follow the selected direction. The public service-worker cache version changes to refresh the styled offline page; API responses and private photos remain outside the cache.

## Review

Review both portals at mobile and desktop widths, including native dialogs, stock editing, regional preferences and page focus after navigation. Existing browser journeys exercise the product behavior; axe checks supplement visual inspection. A manual assistive-technology audit remains part of the production work.

Current layout captures use `hub-home-{mobile,desktop}.png`, `catalogue-{mobile,desktop}.png`, `catalogue-product-{mobile,desktop}.png` and `dashboard-{mobile,desktop}.png` under `docs/screenshots`. Earlier `quiet-` captures record the previous composition; `studio-` captures also cover account access and inventory styling.
