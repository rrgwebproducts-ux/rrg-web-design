# Package Deals Hub: Developer Brief

*Written 2026-12-09; reworked 2026-12-10 (the deal itself is now the hero; popular packages replace the single example); design fixes 2026-12-11 (benefit headline + state-driven buttons, icon-only deal graphic, How It Works as a strip under the tiles, blue-only deal accent, cleaner package cards). Prototype: `prototypes/package-deals/index.html` (Phase 2, like the rest of the Package Deal: opened in Phase 1 it switches itself with `?phase=2`). No screenshots until final handover.*

## 1. Project context

**Audience:** Marc. Same format as the other briefs. The Package Deal logic itself (cart, PDP tag, drawer, PLP banner) is already described in `DEVELOPER-BRIEF.md`, `PLP-DEVELOPER-BRIEF.md` and `spec.md` §19. This brief covers only the new hub page.

**What the deal is:** if the cart has a complete roof rack set and at least one qualifying accessory, the accessory gets the Package Deal discount. The rack set stays at its normal price. It works in either order: rack first, then accessory, or accessory first, then rack. The cart works it out; there are no package SKUs.

**What this page is:** a content landing page like Installation and Fit My Vehicle, **not a product category**. The hero *is* the deal: a benefit headline, one button that follows the cart, and the graphic [your roof rack] + [your accessory] = [saving], each half ticking once it's in the cart. The hero leads and the category tiles are the main shopping area straight under it; How It Works, ready-made packages for the shopper's vehicle and the FAQ support them below. Each tile links to the existing category page filtered to qualifying products, so the normal category never hides anything.

**Components:** shared header, footer and breadcrumb row; the numbered steps (`.steps`, Installation's How It Works, as a compact strip here); the VLP category tile (`.cat-tile`, with its feature tile); the FAQ accordion (`.faq-section`); the VCLP trust band (`.vclp-trust-banner`). Every section heading is the shared `.related-heading` (40px Barlow Condensed italic), intros are `.section-intro`. The H1 is the page's lead: 48px on desktop, 32px on phones, above the 40px section headings. **Two page components:** the deal hero (`.pd-hero`) and the package card (`.pd-pack`). Both use the PLP Package Deal banner's language: Package Deal blue (`--rrg-deal`), white rack/accessory slots with the category icons, round + / = operators and the gold saving block. **One deal accent:** Package Deal blue is the only accent on deal elements (hero, step numbers, in-cart ticks, the package cards' deal line and saving, tile CTA text). Brand red stays in the header and footer; gold is for primary buttons and the saving block.

---

## 2. Page layout, top to bottom

1. **Breadcrumb row:** `Home › Package Deals`.
2. **Deal hero** (`.pd-hero`, Package Deal blue, contained like the other page heroes):
   - Left: a small "Package Deals" eyebrow, the H1 benefit headline "Buy a Roof Rack and Accessory Together, Save {rate}" (order-neutral, "Save {rate}" on its own line), one line of copy that follows the cart state (Section 3, `role="status"`), then the button(s):
     - **Empty:** gold "Shop qualifying accessories" (scrolls to the tiles) + outline-white "Find a roof rack set". The second button is only here, so an empty cart has both ways in.
     - **Rack only:** gold "Shop qualifying accessories".
     - **Accessory only:** gold "Find a roof rack set".
     - **Both:** gold "View cart", which opens the mini-cart drawer (`rrgOpenMiniCart()`); the cart page is only the no-JS fallback href.
     - "Find a roof rack set" goes to the session vehicle's VLP, or to Fit My Vehicle when no vehicle is set.
   - Right: one graphic, **[Your roof rack] + [Your accessory] = [Save up to 15%]**. The slots are compact white boxes with the PLP banner's category icons (`icons/roof-racks.png`, `icons/roof-boxes-cargo.png`) and one short label each. They are **not links**: the buttons are the actions.
     - **In the cart:** the slot shows the product cut-out and a blue "In your cart" tick pill.
     - **Saving block:** "Save up to 15%" (`rrgPackageRateMax()`); once both are in the cart, "You're saving {$}" (`deal.discount`).
   - Under 1100px the copy and buttons sit above the graphic. On phones (390px) the eyebrow, headline, sub line and button come first and the button is above the fold; the graphic is then one compact row, [rack] + [accessory] = [saving], icons only (no product photos, no link text), with the in-cart pill reduced to a tick.
3. **Shop Qualifying Accessories:** the main shopping area, straight under the hero. The tile grid (Section 4): Roof Boxes is the VLP feature tile (2 x 2) and the other six fill a 5-column grid, so seven tiles leave no gap. 4 columns (feature 2 wide) under 1100px, 2 columns (feature full width) under 900px. Category name + "Shop package deals ›" in Package Deal blue, the chevron joined to the last word with a no-break space.
4. **How It Works:** once only, as a compact strip in the light deal tint (`--rrg-deal-bg`): the title on the left, three blue-numbered steps (no card borders) across. On phones a simple 3-row list. Steps: 1) add a rack set or a qualifying accessory, either first; 2) add the other; 3) the saving comes off the accessory in the cart, on top of any sale price; the rack set stays at its normal price.
5. **Popular Packages for Your {Model}** (`.pd-pack`, 3 across, 1 column under 900px): a real rack set that fits the shopper's vehicle + a popular qualifying accessory.
   - **Images:** white-background cut-outs only, in equal 4:3 boxes in every card. Where a product's first catalogue image is a lifestyle shot, use its cut-out (the prototype maps these in `PD_CUTOUTS`).
   - **Price hierarchy:** each line shows its price the same way (was price struck, then the price). Under the accessory, a blue Package Deal line: "With Package Deal, save {$}" and the accessory's deal price. Then the **Package price** total (rack + accessory − saving) in the text colour, and straight under it "You save {$} on the {accessory} ({%})" in blue. No red totals.
   - **Layout:** equal-height cards with the total, saving and button aligned along the bottom.
   - One **Add package to cart** button (adds the rack, then the accessory through the normal add, so the mini-cart or the adapter modal opens as usual; skips anything already in the cart). When both are already in the cart the button reads "In your cart" and opens the mini-cart drawer.
   - **No vehicle, or no rack data for it:** "Popular Package Deals": the same cards with a dashed "Any roof rack set" slot, the accessory's "With a roof rack" price as the total (so the blue deal line isn't repeated) and an **Add to cart** for the accessory.
   - **Which packages:** production picks them per vehicle: the best-selling complete rack sets for the vehicle × the best-selling qualifying accessories (3 cards). The prototype uses real live products: Hilux = SmartRack XT + CRUZ Easy 430, SmartRack XT + ProRide 598, Pioneer 6 platform + Dome 1300 awning; Ranger = WingBar Evo with the same three accessories.
6. **Frequently Asked Questions:** 6 questions (Section 7 has the answers as policy), then a "Package Deal terms and conditions" link to the T&Cs CMS page.
7. **Trust band:** the VCLP's, with "36 stores nationwide" (the footer's count) and the Reviews.io badge (4.3 / 5 from 1,914 reviews), fed from the live Reviews.io widget in production.
8. Brands strip, footer.

**Prototype only:** review the cart states with the Site Admin panel's cart dropdown (Empty / Pioneer platform only / Roof box only / Rack + roof box) and the vehicle with its vehicle dropdown (Hilux / Ranger / none), as on every other page.

---

## 3. The four cart states

The page reads the real cart through `rrgPackageDeal()` (`cart.js`), the same function the cart uses, so the page and the cart can never disagree.

| State | Detected when | Hero copy line | Button(s) | Rack slot | Accessory slot | Saving block |
|---|---|---|---|---|---|---|
| **Empty** | no rack set and no qualifying accessory (other products may be in the cart) | "Buy a complete roof rack set and a qualifying accessory in the same order and save {rate} on the accessory. Start with either one." | Shop qualifying accessories + Find a roof rack set | icon | icon | Save up to {%} |
| **Rack only** | `deal.hasRack` and no `deal.accessories` | "Your roof rack set is in the cart. Add a qualifying accessory and save {rate} on it." | Shop qualifying accessories | ✓ in your cart | icon | Save up to {%} |
| **Accessory only** | `deal.accessories.length` and no rack | "Add a complete roof rack set to this order and save {$} on the {accessory} in your cart." `{$}` = `deal.potential` | Find a roof rack set | icon | ✓ in your cart | Save up to {%} |
| **Both** | rack and accessory | "Package Deal applied. You're saving {$} on your {label}." `{$}` = `deal.discount`, the cart's wording | View cart (mini-cart) | ✓ in your cart | ✓ in your cart | You're saving {$} |

- What counts as a rack or a qualifying accessory is `rrgPackageRole()`: `rack`, `rmp` (qualifying accessory) or nothing. In Magento this is the **package category** product attribute already described in `cart.js` (`RRG_PACKAGE_DEAL` comment).
- The page re-renders on `rrg-cart-change` (cart edited in another tab or the mini-cart), on region change and on vehicle change. The hero copy line is `role="status"` so a change is announced.
- On a cached CMS page, render the state, the vehicle and the packages client-side (customer-data section for the quote, the saved vehicle for the rack slot and packages), not server-side.

---

## 4. Category tiles and the filter param

All tiles come from one array, `PD_CATEGORIES`, in the page script:

```js
{ key: 'roof-boxes', label: 'Roof Boxes', pkgCategory: 'roof-box', img: 'category-tiles/roof-boxes.webp', href: 'plp-roof-boxes/index.html' }
```

- Seven tiles, all live: **Roof Boxes, Bike Racks, Cargo Bags, Awnings, Roof Top Tents, Water Sports, Snow Sports.**
- **Adding a category = adding one entry** (or, in Magento, one row in whatever list drives the tiles) and switching on its package category in the qualifying list. Removing one = deleting its row. Nothing else changes.
- Every tile links to the existing category page with **`?package_deal=1`** appended (`&package_deal=1` when the URL already has a query). On the category page this param should filter the listing to products whose package category qualifies, the same as any other layered-navigation filter, and should be a normal removable filter chip. Without the param the category shows everything as today. The prototype PLPs don't apply the filter yet (every roof box in the demo qualifies anyway).
- Bike Racks uses the roof-mounted RockyMounts photo (the PLP package banner's), not the Shop by Category tile, which shows a tow-bar rack. Cargo Bags needs a `cargo-bag` package category in Magento and its category URL (no PLP in the prototype, so its tile links to `#`).

**The live Package Deals category** (currently 5 CRUZ boxes) becomes the Roof Boxes filtered view (`/roof-boxes?package_deal=1`), and the hub takes the **`/package-deals`** URL, with a 301 from the old category URL.

---

## 5. Rate

No % or $ is typed into the page. Everything comes from `RRG_PACKAGE_DEAL` and its helpers in `cart.js`:

- General copy uses `defaultRate` (10%). If any brand rate is higher it reads "up to {highest}%" (`rrgPackageRateMax()`), the same wording as the PLP banner.
- The hero's accessory slot, the package cards and the cart use the product's own rate (`rrgPackageRate()`), so a brand rate shows there.

**Setting the rate:** the 3 Dec meetings agreed a **flat 10%** with a complete rack set, CRUZ roof boxes first. The `cart.js` demo still carries CRUZ at 15% (`brandRates: { CRUZ: 0.15 }`), so the prototype hub reads "up to 15%" and the CRUZ packages show 15%. For the flat 10%, empty `brandRates` (in Magento: leave the accessory rate attribute at the default) and every surface (hub, PDP tag, PLP banner, cart) reads 10% with no other change.

---

## 6. Magento build notes

- **Page type:** a small landing template at `/package-deals`. Steps, tiles, FAQ and trust band are static content; the hero (cart state + vehicle) and the popular packages (vehicle + product data + add to cart) need a script reading the cart and the saved vehicle (Section 3).
- **Attributes:** the two Package Deal product attributes already described in `cart.js`: **package category** (rack / roof-box / roof-bike / awning / rooftop-tent / water-snow / none) on every product, and the **rate** on accessories (brand rates as defaults). The `?package_deal=1` filter filters on package category.
- **Tiles:** one admin-editable list (label, image, category URL, on/off). Adding a category is one row.
- **Copy:** every string is in `PD_COPY` in the page script, per region (`AU`, `NZ`), so NZ reuses the same layout with NZ currency (follows the store view), NZ imagery and NZ store wording. **No UK version yet.**
- **Accessibility:** one H1, H2 per section, H3 per step. Hero buttons and tiles are plain links (the hero slots are decorative, with the product name as the cut-out's alt text), package buttons are `<button>`s, the FAQ is native `<details>`, visible focus rings on everything (white on the blue hero), reduced motion turns off tile hover movement and smooth scrolling. Images below the fold lazy-load.
- **SEO:** `<title>` "Package Deals: Roof Rack + Accessory", canonical `/package-deals`, BreadcrumbList JSON-LD, and FAQPage JSON-LD built from the same FAQ text as the accordion.

---

## 7. How the deal works (the FAQ answers, as policy)

1. **Order:** either order. The saving applies as soon as a complete roof rack set and a qualifying accessory are in the same order.
2. **Complete roof rack set:** a set of roof bars or a platform with everything needed to fit it to the vehicle (package category `rack`). Tracks, brackets, leg packs, fitting kits and spares on their own are never a rack set.
3. **Qualifying accessories:** roof boxes, bike racks, cargo bags, awnings, roof top tents, water and snow sports carriers. Brackets, extensions and spares never qualify.
4. **Other promotions:** stacks on sale prices (the % comes off the accessory's current price). Not combinable with discount codes: when a coupon is applied, the Package Deal discount is dropped from the quote, or the coupon is refused, whichever Magento's rule priority makes simpler.
5. **In store:** same deal at the counter. Store staff apply the same % to the accessory when a rack set is on the same sale.
6. **Rack removed or returned:** removed from the cart = the accessory goes back to its normal price and the cart shows the potential saving (already built in `cart.js`). Rack set returned after the order = the Package Deal saving is deducted from the refund.
7. **NZ:** launches with AU on the same layout, NZ currency and NZ store wording (`PD_COPY.NZ`). No UK version.
