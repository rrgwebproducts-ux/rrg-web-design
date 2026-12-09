# Package Deals Hub: Developer Brief

*Written 2026-12-09, aligned with the rest of the site the same day. Prototype: `prototypes/package-deals/index.html` (Phase 2, like the rest of the Package Deal: opened in Phase 1 it switches itself with `?phase=2`). No screenshots until final handover.*

## 1. Project context

**Audience:** Marc. Same format as the other briefs. The Package Deal logic itself (cart, PDP tag, drawer, PLP banner) is already described in `DEVELOPER-BRIEF.md`, `PLP-DEVELOPER-BRIEF.md` and `spec.md` §19. This brief covers only the new hub page.

**What the deal is:** if the cart has a complete roof rack set and at least one qualifying accessory, the accessory gets the Package Deal discount. The rack set stays at its normal price. It works in either order: rack first, then accessory, or accessory first, then rack. The cart works it out; there are no package SKUs.

**What this page is:** a content landing page like Installation and Fit My Vehicle, **not a product category**. It explains the deal and shows one tile per qualifying category. Each tile links to the existing category page filtered to qualifying products, so the normal category never hides anything.

**Built only from existing components, nothing new:** shared header, footer and breadcrumb row; the contained page hero (`.page-hero`, Installation / Fit My Vehicle); the cart's Package Deal notice card (`rrgNoticeCardHTML()`, `cart.js`); the PLP Package Deal banner (`.plp-pkg-banner`, `plp.css`) and the drawer it opens (`rrgOpenPackageDrawer()`); the numbered steps (`.steps`, Installation's How It Works); the VLP category tile (`.cat-tile`); the drawer's price card (`.pkg-product`); the FAQ accordion (`.faq-section`); the VCLP trust band (`.vclp-trust-banner`). Every section heading is the shared `.related-heading` (40px Barlow Condensed italic), intros are `.section-intro`, the H1 is the site-wide 32px. The only Package Deal blue (`--rrg-deal`) is where those components already use it, plus the step numbers.

---

## 2. Page layout, top to bottom

1. **Breadcrumb row:** `Home › Package Deals`.
2. **Package Deal notice** (Section 3): the cart's own Package Deal card. Hidden when the cart has neither a rack set nor a qualifying accessory.
3. **Hero** (`.page-hero`): H1 "Roof Rack + Accessory Package Deals", one paragraph, the state's button(s) (Section 3) and a "How it works" text link to the How It Works section. Photo on the right (Front Runner lifestyle shot: Prado at sunset with a loaded rack); on phones it drops under the copy.
4. **Package Deal banner:** the PLP banner, unchanged: photo, "Roof rack + accessory / Package Deals / Save {rate} on any qualifying accessory bought with a roof rack set", rack + accessory =, gold saving. Clicking it (or Enter / Space) opens the Package Deal drawer, as on the listings.
5. **How It Works** (`.steps`, numbers in Package Deal blue): 1) add a rack set or a qualifying accessory, either first; 2) add the other; 3) the saving comes off the accessory in the cart, the rack set stays at its normal price.
6. **Shop Qualifying Accessories:** the tile grid (Section 4). 4 columns desktop, 2 under 900px, 1 under 400px. No product counts, no prices. Category name + "Shop package deals" only, styled exactly like the VLP tiles. No Fit Finder in any tile.
7. **What You Could Save:** one real product (CRUZ Easy 430, from the Roof Boxes PLP) in the drawer's price card: RRP, our price, with a roof rack (red, as in the drawer), "You save". The saving is `rrgPackageSaving()`, not typed in.
8. **Frequently Asked Questions:** 6 questions (Section 7 has the answers as policy), then a "Package Deal terms and conditions" link to the T&Cs CMS page.
9. **Trust band:** the VCLP's, with "36 stores nationwide" (the footer's count) and the Reviews.io badge (4.3 / 5 from 1,914 reviews), fed from the live Reviews.io widget in production.
10. Brands strip, footer.

**Prototype only:** review the four cart states with the Site Admin panel's cart dropdown (Empty / Pioneer platform only / Roof box only / Rack + roof box), as on every other page.

---

## 3. The four cart states

The page reads the real cart through `rrgPackageDeal()` (`cart.js`), the same function the cart uses, so the page and the cart can never disagree.

| State | Detected when | Package Deal notice | Hero button |
|---|---|---|---|
| **Empty** | no rack set and no qualifying accessory (other products may be in the cart) | hidden | "Start with a roof rack set" (Fit My Vehicle) + "Start with an accessory" (scrolls to tiles) |
| **Rack only** | `deal.hasRack` and no `deal.accessories` | **Package Deal**: "You've got a roof rack set in your cart. Add any qualifying accessory below and save {rate} on it." | "Shop qualifying accessories" (scrolls to tiles) |
| **Accessory only** | `deal.accessories.length` and no rack | **Package Deal**: "Add a complete roof rack set to this order and save {$} on the {accessory} in your cart." `{$}` = `deal.potential` | "Find a roof rack set" (Fit My Vehicle) |
| **Both** | rack and accessory | **Package Deal applied** (tick icon): "You're saving {$} on your {label} because there's a roof rack set in this order." `{$}` = `deal.discount`, the cart's wording | "View cart" |

- What counts as a rack or a qualifying accessory is `rrgPackageRole()`: `rack`, `rmp` (qualifying accessory) or nothing. In Magento this is the **package category** product attribute already described in `cart.js` (`RRG_PACKAGE_DEAL` comment).
- The page re-renders on `rrg-cart-change` (cart edited in another tab or the mini-cart) and on region change. The notice wrapper is `role="status"` so a change is announced. One action per state, in the hero only, so there is never a second "View cart".
- On a cached CMS page, render the state client-side from the customer's quote (customer-data section), not server-side.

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
- The example card and the cart use the product's own rate (`rrgPackageRate()`), so a brand rate shows there.

**Setting the rate:** the 3 Dec meetings agreed a **flat 10%** with a complete rack set, CRUZ roof boxes first. The `cart.js` demo still carries CRUZ at 15% (`brandRates: { CRUZ: 0.15 }`), so the prototype hub reads "up to 15%" and the CRUZ example shows 15%. For the flat 10%, empty `brandRates` (in Magento: leave the accessory rate attribute at the default) and every surface (hub, PDP tag, PLP banner, cart) reads 10% with no other change.

---

## 6. Magento build notes

- **Page type:** a CMS page (or a small landing template) at `/package-deals`. Hero, banner, steps, tiles, FAQ and trust band are static content; the notice, hero button and example card need a small script reading the cart (Section 3).
- **Attributes:** the two Package Deal product attributes already described in `cart.js`: **package category** (rack / roof-box / roof-bike / awning / rooftop-tent / water-snow / none) on every product, and the **rate** on accessories (brand rates as defaults). The `?package_deal=1` filter filters on package category.
- **Tiles:** one admin-editable list (label, image, category URL, on/off). Adding a category is one row.
- **Copy:** every string is in `PD_COPY` in the page script, per region (`AU`, `NZ`), so NZ reuses the same layout with NZ currency (follows the store view), NZ imagery and NZ store wording. **No UK version yet.**
- **Accessibility:** one H1, H2 per section, H3 per step. Tiles are plain links, the FAQ is native `<details>`, the banner is `role="button"` with Enter / Space, visible focus rings on everything, reduced motion turns off tile hover movement and smooth scrolling. Images below the fold lazy-load.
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
