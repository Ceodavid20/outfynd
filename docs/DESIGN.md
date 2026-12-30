# outfynd visual direction

Both websites use the original outfynd logo palette: **burgundy `#3D0A20`**, **citron `#E1FF53`** and warm cream. These values come from the supplied brand artwork and the existing SVG assets. The buyer and seller layouts retain their separate tasks, with the same Home Screen app menu, dock and water-like glass treatment. The original wordmark, supplied DM Sans fonts and fashion photography are preserved.

## Glass app navigation

Both websites use rounded app icons, labels and a searchable launcher opened with the four-square Apps button. The desktop side panels arrange destinations in a two-column app grid. Mobile shoppers have Home, Shop, Fynd, Explore and Profile in a floating dock; sellers have their main daily destinations plus Apps. The full launcher provides the remaining destinations. Business and shopper apps remain on their separate websites, and staff see only destinations for their role.

The water-like glass treatment uses translucent burgundy gradients, actual backdrop blur and saturation, rounded reflections, bright inner edges and warm highlights. Citron glyphs and selected app icons tie the menu to the logo on both websites. The dock floats over scrolling content. Scroll padding leaves room to reach the last controls above it. App labels and the active-page indication remain visible, and badges use accessible descriptions. Named native dialogs retain keyboard wrapping, Escape and opener focus. Reduced motion and reduced transparency preferences receive appropriate presentation.

## Shopper

The buyer home prioritises AI-assisted photo shopping: bring a reference photo or look, review real suggestions or private approved-seller offers, confirm sizes and budget, and assemble one basket. The fashion cover keeps the photo action prominent alongside tagged creator inspiration. The next section explains the photo journey; three creator looks follow as inspiration. Catalogue search sits lower on the page, while product and category grids belong to Shop. The root `AGENTS.md` records this product priority for later work.

The buyer canvas has a continuous burgundy background with sculpted translucent loops, citron edge reflections, warm highlights and a fine grid texture. These are decorative CSS layers behind the interface, with no stock imagery, motion or pointer interception. The same background carries from Home into Fynd and the other buyer screens. Glass headers and the upload panel let the backdrop remain visible; content and dialogs retain readable surfaces. Reduced-transparency users receive opaque headers and panels. Seller operations retain their separate workspace.

The featured photos, tags, names and prices come from the actual public look and product data. Selecting a hotspot changes the piece card; opening it uses the tagged-look route so creator attribution survives the purchase. Whole-look shopping remains separate, and every size requires confirmation. There is no pretend AI result or confidence score on the cover. The photo-search actions open the existing private-photo workflow.

Prices sit on supermarket-style citron tickets attached to product and outfit photos, including Explore, Saved and creator cards. The tickets use clipped corners, bold amounts and a decorative barcode; they do not imply discounts or contain a scannable product identifier. Outfit tickets explicitly say “Look subtotal” and open the look’s size-selection page. The featured glass piece card uses a compact ticket. Captions retain the product and creator details, while the existing regional formatter supplies the complete price, including conversion estimates and original-currency fallbacks. Delivery and checkout totals keep their separate labels.

Mouse movement changes only the cover’s lighting, with no React updates per pointer frame. Look changes are manual. Reduced-motion users receive static lighting and no image-hover zoom. Short and narrow phones use a compact piece card, leaving the garment controls and primary photo-search action accessible above the dock.

The three discovery modes have distinct destinations. **Home** is the starting point, **Shop** (`/shop`) is a product catalogue with category, keyword, size, price, availability and sort controls, and **Explore** is an outfit grid with For you and Following feeds. **Fynd** stays directly accessible in navigation and at the top of Home. A catalogue piece opens its own `/product/:id` page; photo markers and whole outfits keep their existing look routes. Both buying paths require an explicit size. Standalone products do not invent creator attribution.

Saved looks remain accessible from the Home header, Profile and the app launcher. The desktop app grid includes Saved, orders, bag, updates and addresses. Outfit cards retain markers anchored to the photograph, creator/follow controls, private save/like actions and the actual whole-look price.

Explore, photo search, product/size selection, saved addresses, bag/review and account pages share burgundy surfaces, warm borders and citron selection states. Photo-search selection states use clear labels and outlined regions. Existing prices, conversions, confirmed billing currencies and delivery notices retain their functional meaning.

Fynd’s photo studio connects the source, detected pieces, real similar listings and chosen outfit inside one rounded glass surface. A three-stage strip follows actual analysis and selection state: Find pieces, Choose sizes and Review fit. It advances to review only when every included piece has an explicit listing and variant choice; no inference percentage is shown. Uploaded photos and known demo references have different labels. The desktop layout keeps the photo beside the matches; mobile stacks the same controls. Results retain Similar labels and use compact retail tickets on their photographs. The final fit panel keeps confirmed sizes, current validation messages, merchandise subtotal and the existing Add to bag action together. Reduced motion disables the analysis spinner and smooth review scrolling.

## Seller studio

The independent seller site uses the same burgundy canvas, cream text, fine borders and citron actions as the buyer site. Navigation and the store card give the workspace a stable hierarchy. Compact tables retain room for stock editing and visible focus. Forms, dialogs, service settings, business roles and recovery pages inherit the shared brand palette.

Photography is subdued on the seller sign-in page; authenticated business screens put real inventory and operations first. The overview brings daily tasks forward: paid pieces awaiting preparation, open buyer requests and variants with two or fewer units available. Each count links to the corresponding workspace. A preparation list, quick actions and store status replace the previous collection of equal-weight overview panels. Counts come from the seller's current data. The demo label describes the current workspace rather than suggesting a live provider connection. Status text remains visible alongside colour.

## Palette

| Role           | Shopper   | Seller studio |
| -------------- | --------- | ------------- |
| Canvas         | `#3D0A20` | `#3D0A20`     |
| Text           | `#FAF5ED` | `#FAF5ED`     |
| Secondary text | `#E5CBD2` | `#E5CBD2`     |
| Panel          | `#4B142C` | `#4B142C`     |
| Border         | `#8C566B` | `#8C566B`     |
| Focus/accent   | `#E1FF53` | `#E1FF53`     |

## Source layout

- `apps/web/app/globals.css`: shared base layout and components.
- `apps/web/app/palette.css`: the single brand palette imported by both websites.
- `apps/web/app/buyer-theme.css`: buyer content, forms, purchase controls and photo-search surfaces.
- `apps/web/app/liquid-glass.css`: shared water-like highlights, burgundy glass, citron icons and reduced-transparency presentation.
- `apps/web/app/runway.css`: photographic composition, the fashion cover, photo-shopping story, retail tickets and responsive cards.
- `apps/web/app/photo-world.css`: the final buyer backdrop, reflective curves, transparent canvas, photo-priority Home details and glass upload panel.
- `apps/web/components/shopper-backdrop.tsx`: decorative, non-interactive background layers shared across the buyer routes.
- `apps/web/app/fynd-studio.css`: buyer AI workspace, state-based stage strip, similar-result cards and outfit-review surfaces.
- `apps/web/components/fashion-cover.tsx`: real-data look switching, garment inspection, credited shopping links and the photo-shopping introduction.
- `apps/web/components/price-ticket.tsx`: reusable retail tickets using the existing regional price formatter and accessible price descriptions.
- `apps/web/app/shopper.css`: shopper composition and typography.
- `apps/web/app/discovery.css`: scrolling home, catalogue, outfit cards and discovery navigation, loaded after the shared shopper styles.
- `apps/web/app/app-menu.css`: shared icon, launcher, dock and sidebar structure, loaded after the portal styles.
- `apps/web/components/app-menu.tsx`: labelled destination tiles and searchable, portal-specific launchers.
- `apps/web/components/app-menu-context.tsx`: shopper Apps controls in page headers.
- `apps/web/components/discovery.tsx`: home sections, catalogue filtering and reusable product cards.
- `apps/web/components/seller-overview.tsx`: seller task counts, preparation list and workspace shortcuts.
- `apps/web/app/regional.css`: shared country/currency controls using theme tokens.
- `apps/seller/app/studio.css`: seller layout and business components, loaded after the shared palette. It replaces the old seller/editorial style layers.
- `apps/web/components/not-found-page.module.css`: portal-aware recovery artwork with its own semantic palette.

Some shared token names predate this design. Use the shared variables for component text and surfaces; avoid hardcoded light backgrounds in seller components. Root `data-portal` attributes distinguish the websites; `data-theme="brand"` selects their shared palette. Loading, offline, manifest and browser theme colours follow the selected direction. The public service-worker cache version changes to refresh the styled offline page; API responses and private photos remain outside the cache.

## Review

Review both portals at mobile and desktop widths, including native dialogs, stock editing, regional preferences and page focus after navigation. Existing browser journeys exercise the product behavior; axe checks supplement visual inspection. A manual assistive-technology audit remains part of the production work.

Fynd studio captures use `fynd-studio-idle-`, `fynd-studio-results-` and `fynd-studio-matches-` at mobile and desktop sizes. The latter two use a private synthetic test upload processed by the real local models. `photo-fit-` shows the selected outfit before adding it to the bag.

Current Home and Fynd captures use `photo-first-home-`, `photo-first-journey-` and `photo-first-fynd-` under `docs/screenshots`, each at mobile and desktop sizes. The earlier `runway-` captures document the photographic composition and retail tickets before the photo-priority rearrangement. The `brand-` captures also record the shared palette, app menus and seller workspace. Earlier `glass-` captures show the preceding palette. The earlier `hub-`, `catalogue-`, `dashboard-`, `quiet-` and `studio-` captures record prior arrangements or additional content screens.
