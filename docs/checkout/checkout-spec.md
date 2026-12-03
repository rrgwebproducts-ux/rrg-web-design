# Checkout — Engineering Spec

Project: the mini-cart, cart page, checkout and order confirmation. Spec.md §16 item 30 (checkout) and item 6 (the confirmation page pushes fitting). Companion to `docs/installation/installation-spec.md`, where the confirmation page's fitting card goes.

Planning session: 2026-09-30. The decisions in Section 8 were answered by Brenton the same day. **Signed off and built 2026-09-30** (Section 10).

---

## 0. Goal & scope

**In scope:** four new prototype surfaces:
- the **mini-cart** drawer (site-wide, after Add to Cart)
- the **cart page** (`prototypes/cart/`)
- a restyled **Magento 2-step checkout** (`prototypes/checkout/`)
- the **order confirmation** page (`prototypes/order-confirmation/`)

Plus one shared demo cart that every Add to Cart on the site fills.

**Out of scope:**
- real payments, addresses, stock reservation or order creation (the backend)
- the confirmation *email* (described in Section 6 for Marc, not built)
- account pages

## 1. The live flow today (checked 2026-09-30 with one item in the cart; no details entered, no order placed)

| Step | Live | Problem |
|---|---|---|
| Add to Cart | Right-hand slide-out: "Item Added To Your Cart", qty select, remove, subtotal with was-price, **Proceed to Cart** (gold), then a "nationwide expert fitting → Store Finder" promo. | No way to go straight to checkout. The fitting promo appears before the sale is made. |
| Cart `/checkout/cart/` | A table of lines (price, qty ± and total). Summary: Estimate Shipping and Tax, Subtotal, **Tax $27.18**, Order Total, the Afterpay line, Apply Discount Code, **Proceed to Checkout** (gold), **Buy with Google Pay**, the Zip line. | "Tax" as its own line reads like an extra charge when it's GST already included. There's no stock or fitment on the lines. An empty cart is a dead end. |
| Checkout step 1 `#shipping` | Progress bar (Shipping → Review & Payments) and a Sign In link. Fields: email ("You can create an account after checkout"), a marketing opt-in, first and last name, "Ship to Business address", street, country, state, city, postcode, phone. Then a **Click & Collect** section below it: the stores in accordions by state. Next. | **A shopper collecting in store must still fill in the full delivery address first.** The store choice sits under the address as 7 state accordions, with no saved store, distance or ready time. |
| Step 2 `#payment` | Not seen (it needs details entered). Payment methods per the help pages and cart: Visa, Mastercard, PayPal, Google Pay, Afterpay, Zip, bank transfer. | — |

Other live facts:
- Click & Collect is free. SMS when ready, held 14 days, allow about 48 hours if stock moves between stores.
- Delivery takes 1–3 business days to metro areas and 3–5 regional (longer to WA/NT/SA).
- No free-shipping threshold is published.
- Fitting is never booked or paid for online.

---

## 2. Mini-cart drawer (site-wide)

Opens on every Add to Cart: PDPs, product cards on the PLP family and Search, and the Home and store carousels. It replaces today's prototype behaviour of just bumping the cart count. The header cart icon opens it too.

It's the site's standard right-edge drawer (420px, `role="dialog"`, Escape, backdrop).

- **Head:** "✓ Added to your cart" (or "Your cart" when opened from the icon).
- **Lines:** image, brand, name, variant (colour or size), the qty stepper, remove, and line price with the was-price. A bundle shows as one line with its parts listed under it (the risk flagged in spec.md §5).
- **Subtotal:** "Subtotal (3 items) $1,247.00". Then one line for the saved store: "**Free Click & Collect** from North Lakes", or "Delivery calculated at checkout".
- **Actions:** **Checkout** (gold, the one primary), then **View cart** (outline).
- **BNPL line** per region: AU Afterpay and Zip. NZ and UK have none.
- **"Goes well with":** up to 3 small cross-sells from the product's related items, each with a quick add. It's the live "Accessories to suit your cart". Whether a PLP quick-add still shows cross-sells is an open question for Marc (PLP brief item 11).
- **No fitting promo** (decision 4: fitting is pushed on the confirmation page only).

## 3. Cart page (`/checkout/cart/`)

Two columns: lines on the left, a sticky summary on the right. It stacks on mobile, with the summary below and a sticky "Checkout · $1,247.00" bar.

**Lines:**
- image, brand, name (links to the PDP), SKU and variant
- **fitment** on vehicle-specific products ("✓ Fits your 2015–2023 Toyota Hilux", or a soft warning when it doesn't match the session vehicle)
- **stock and collect time** in the shared stock wording (`rrgStockStatus()`), e.g. "In Stock · Collect from North Lakes today"
- qty stepper, remove and line total with the was-price

Bundles show as a parent line with their parts indented under it.

**Summary:**
1. **How do you want it?** Two small toggles: **Click & Collect** (free, the saved store with a Change link, or "Choose a store") or **Delivery** (postcode → estimated cost and time). This reuses the PDP's Delivery / Click & Collect widget. AU only; NZ and UK show Delivery only.
2. Subtotal, delivery ("Free" or "$19.95" or "Calculated at checkout"), **Total**, then "Includes GST of $113.36" as a small note under the total. It is **not** a separate tax line. When anything is discounted, a **"You're saving −$X"** line sits under Subtotal (also in the mini-cart, checkout and order confirmation as "You saved"). It is **green** (`--rrg-saving`, the "fits" green #1E7A34), not red, since red read as a mistake or a charge (2026-10-02, Brenton). The UK keeps its brand blue. **Subtotal is the full price before savings** (every line at its was-price), so the rows add up on the page: Subtotal $4,532.95 − You're saving $1,092.86 + delivery = Total $3,440.09 (2026-10-02, Brenton — it used to show the already-discounted subtotal, so the saving looked subtracted twice). The mini-cart keeps the amount payable as its subtotal, with "You're saving $X" (no minus) under it.
3. **Discount or gift card code**, collapsed.
4. **Checkout** (gold). Express pay under it per region: **AU** PayPal and Google Pay; **UK** PayPal and Google Pay; **NZ** PayPal.
5. BNPL line (AU: Afterpay, Zip).
6. Trust row: Secure checkout · 90 Day Exchange · Price Guarantee · Help on 1300 071 264.

**Below the lines:** "You might also need" (a product carousel of compatible accessories).

**Empty cart:** "Your cart is empty", the vehicle finder, Shop by Category tiles, and Recently viewed if there are any.

## 4. Checkout: Magento 2-step, restyled (decision 2)

A **distraction-free shell**: logo, "Secure checkout", help phone number, **no mega menu, search or promos**, and a short footer (legal and help only). The progress bar reads **1 Details & delivery → 2 Payment**. The order summary is on the right (collapsed to "Show order summary · $1,247.00" on mobile), with an "Edit cart" link.

### Step 1 — Details & delivery (`#shipping`)
1. **Email** first, **guest by default** (decision 3): "Check out as a guest. You can create an account after your order." Then "Already have an account? Sign in", which shows a password field inline. The marketing opt-in is **unticked**.
2. **How do you want to get it?** Two large choice cards, **before** any address (this fixes the live problem):
   - **Click & Collect — Free** (AU only): the saved store preselected as a card (name, address, open now, **ready time** from stock, e.g. "Ready today" or "Ready within 2 business days"). **Change store** opens a list sorted by the postcode's nearest store (the Store Finder logic), not 7 state accordions. "We'll SMS you when it's ready. Orders are held for 14 days."
   - **Delivery:** an address with autocomplete (one search box, "Enter address manually" as the fallback), plus the "Business address" tickbox. Then the shipping methods as radio rows with price and time ("Standard · 1–3 business days · $19.95").
3. **Contact:** first name, last name and mobile ("for your SMS when it's ready" / "for the courier"). Click & Collect asks for **no address** here; billing is taken at payment.
4. **Continue to payment** (gold). Errors show inline and focus moves to the first one.

### Step 2 — Payment (`#payment`)
- A summary of step 1 with **Change** links ("Collecting from North Lakes · Ready today", or the delivery address and method).
- **Billing address:** "Same as delivery" ticked by default. For Click & Collect it's a short billing address form, or it's taken by the wallet or BNPL provider.
- **Payment method** radio cards, per region:
  - **AU:** Card (Visa, Mastercard), PayPal, Google Pay, Afterpay, Zip, Bank transfer
  - **NZ:** Card, PayPal, Bank transfer
  - **UK:** Card (Visa, Mastercard, Amex), PayPal, Google Pay

  Card fields show inline (the prototype uses dummy fields; in production they're the gateway's hosted fields). The BNPL options show the instalment amount.
- Terms tickbox if Legal needs one (live has none visible at step 1), then **Place order · $1,247.00** (gold).
- The prototype places a fake order, saves it to the session and goes to the confirmation page.

## 5. Order confirmation (`/checkout/onepage/success/`)
1. **"Thanks, Brenton. Your order is confirmed."** Order #100045678 and "We've emailed your receipt to b…@…".
2. **What happens next:** a short timeline per method.
   - Click & Collect: "We're getting it ready → SMS when ready → collect from North Lakes within 14 days (bring your order number)", with the store card (map, hours, Directions).
   - Delivery: "Dispatched next business day → tracking email → delivered in 1–3 business days".
3. **Book fitting at {store}** (item 6, the one prominent secondary action):
   - "Your products are locked in, now let's get them fitted."
   - The store card plus the fittable items from the order.
   - **Book a Fitting** expands the card **in place** into a short booking form (Brenton, 2026-09-30: don't re-ask what the order already knows):
     - **Booking for:** the order's name, mobile and email, shown and not asked again
     - **Store:** the one named on the button, with Change
     - **What needs fitting:** the order's fittable items, all ticked
     - **Vehicle:** prefilled from the session vehicle and its year/body/roof, editable
     - **Preferred date and time:** the Installation form's rules: no Sundays, Saturday mornings only, and **no public holidays** for that store's state
     - **Anything else:** optional

     Send turns the card into "Fitting request sent to Kedron…" with the order number and the store's inbox. Cancel collapses it again. NZ books by phone (the form lists AU stores only).
   - ~~The Installation page still accepts `?store=&order=#book`, and now also fills in the order's **name, phone and email**.~~ The Installation page's form is out of Phase 1 (2026-10-26, `docs/installation/installation-spec.md` Section 5). This inline card needs the same backend, so it is also a Phase 2 question.
   - It only shows when the order contains something fittable (racks, bike racks, boxes, awnings and so on). The store is the Click & Collect store, or the saved or nearest store for a delivery.
   - No fitting prices (stores confirm them).
4. **Order summary** (lines, delivery, payment method, total with GST noted).
5. **Create an account** (guests only): a password field only, since the email is already known. "Track this order and check out faster next time."
6. Help: the order-enquiries phone and email.

**Confirmation email (for Marc, not built):** the same order summary, the same "what happens next" steps, and the same **Book fitting at {store}** card.

## 6. Regions (decision 5: follow the live sites)

| | AU | NZ | UK |
|---|---|---|---|
| Fulfilment | Delivery **or** Click & Collect | Delivery only | Delivery only |
| Express pay | PayPal, Google Pay | PayPal | PayPal, Google Pay |
| Payment methods | Visa, Mastercard, PayPal, Google Pay, Afterpay, Zip, bank transfer | Visa, Mastercard, PayPal, bank transfer | Visa, Mastercard, Amex, PayPal, Google Pay |
| BNPL line | Afterpay, Zip | — | — |
| Tax note | Includes GST | Includes GST | Includes VAT |
| Address | State + postcode | Region + postcode | County (optional) + postcode |
| Fitting card on confirmation | Yes | Yes (Auckland) | No (not offered online) |

**Also fixed with this work:**
- The prototype footer's payment logos were wrong for two regions: NZ showed Afterpay, and the UK showed Clearpay and Klarna. **Fixed:** `REGION_FOOTER_PAYMENTS` (shared.js) follows the live sites, with an Amex mark added (`payment-logos/amex-dark.svg`, Simple Icons, CC0).
- The PDP instalment badges now show in **AU only**: the live NZ site has no BNPL, and the live UK site shows Google Pay, Visa, Mastercard, Amex and PayPal.

## 7. Prototype mechanics
- **One demo cart** in localStorage (`rrgCart`), shared by every page. Every existing Add to Cart writes to it and opens the mini-cart; the header count reads from it.
- **Site Admin → Shopper session:** a **Demo cart** option: Empty · Accessories (2 items) · Roof rack + bike rack + bundle (for review).
- Totals are worked out from the cart. Delivery is a flat demo rate by method; GST is 1/11 of the total. The currency follows the region.
- The steps use the URL hash (`#shipping`, `#payment`), as Magento does. Browser Back works between them.
- No real payment: Place order validates the form, saves a fake order and goes to the confirmation page.

## 8. Decisions log (2026-09-30)

| # | Question | Answer |
|---|---|---|
| 1 | Screens | Mini-cart, cart, checkout, order confirmation. |
| 2 | Structure | **Magento 2-step, restyled**, not a one-page checkout. |
| 3 | Accounts | **Guest first**; create an account after the order. |
| 4 | Fitting | **Confirmation page only.** Nothing in the mini-cart, cart or checkout. |
| 5 | Regions | Follow the live sites (Section 6). |

## 9. Open items (for sign-off, then Marc)
- **Click & Collect before the address:** it needs a Magento checkout customisation. Confirm with Marc that it's feasible (the store-pickup module or custom layout).
- **Address autocomplete provider** (e.g. Google Places, Loqate or AddressFinder): a cost and privacy decision.
- **Ready times at checkout** need the per-store stock feed (spec.md §14.1 Phase 2); Phase 1 says "Ready within 2 business days".
- **Cross-sells in the mini-cart:** the source (Magento related or cross-sell products) and the PLP quick-add behaviour.
- **Terms tickbox:** does Legal need one?
- **Bank transfer (EFT):** keep it as an online payment method?

---

## 10. Build notes — built 2026-09-30, Playwright-verified

**Files:**
- `prototypes/_shared/cart.js`: the shared demo cart (`rrgCart` in localStorage), region checkout rules (`RRG_REGION_CHECKOUT`), demo products and presets, the shared cart-line markup, the mini-cart drawer, and one delegated Add to Cart handler. It's loaded on every template after shared.js.
- `prototypes/cart/`, `prototypes/checkout/` and `prototypes/order-confirmation/`: the three pages.
- CSS in `shared.css` (the Cart, Cart page, Checkout and Order confirmation blocks).

**Add to Cart everywhere:**
- the PDP panel, sticky and persistent bars (read from the page, including bundle parts and the vehicle fit)
- product cards: each button carries its line as `data-cart-item` (PLP family, Search, Home, VLP, store page, the cart's own "You Might Also Need")
- PDP related-product cards

The PLP's "different vehicle" notice still wins: the item is added, but the mini-cart stays closed behind the notice. The header cart icon opens the mini-cart.

**Checkout state:** `rrgCheckout` in localStorage holds the method, store, postcode and what was typed, shared with the cart page's choices. Placing an order saves `rrgLastOrder` and empties the cart. The confirmation page's Book a Fitting opens the Installation form with `?store=&order=`, which fills in the notes with the order number and its fittable items, and sets "Bought from us" to "Yes, online".

**Site Admin:**
- Shopper session → **Demo cart** (Empty · Accessories · Rack, bike rack, bundle + tank)
- Pages → **Cart & checkout**

**Fixed along the way:** pages without a region switcher (the distraction-free checkout) now still apply the saved region (`initRegionSwitcher()`).

**Verified:**
- 1440 + 390px
- add from a PLP card, a PDP, a bundle and a vehicle-specific PDP (with the fit line)
- qty, remove and cross-sell add
- cart in AU (Click & Collect, delivery estimate) and NZ (delivery only, PayPal only, GST 3/23)
- empty cart
- checkout validation, store search by postcode, guest → payment → card validation → order
- UK checkout (delivery only, County optional, The Roof Box Company brand, £ and VAT)
- confirmation with the fitting card → prefilled Installation form
- footer marks and PDP badges per region
- no horizontal overflow and zero console errors


## 11. Package Deal in the cart (2026-10-06, spec.md §19 phase 5)

> **Phase 2 — not in Rack Friday Phase 1** (Brenton, 2026-10-15, spec.md §23 item 25). Hidden in the prototype while Site Admin's Build Phase is 1: no tag, drawer, card strip, cart notice, line saving, totals row or Package Deal sidebar promo. Rack/accessory compatibility notes are hidden in Phase 1 too.

A roof rack + a qualifying roof-mounted accessory (roof boxes, roof-mounted bike racks, rooftop tents, awnings, water and snow carriers) in the same order takes 10% off the accessory (15% CRUZ — example rates; the real ones come from the inventory system), off its current price. **Compatible or not** — an incompatible pair still gets it and keeps the compatibility note (Brenton, 2026-10-07; this replaced the 2026-10-06 compatible-only rule). Code: `rrgPackageDeal`, `rrgCartTotals`, `rrgPackageTotalsRowHTML`, `rrgPackageCartNoticeHTML`, `rrgPackageLineHTML` (cart.js).

- **Totals:** the discount comes off the amount payable and shows as its own row after the sale savings: Subtotal − savings − **Package Deal** + delivery = Total. Cart, checkout summary and order confirmation ("Package Deal saving").
- **Not yet qualified** (accessory, no rack): a greyed "Package Deal available — Add a roof rack to this order — save $X" row, **not counted** in the total.
- **Cart page notice** above the lines. Since 2026-10-07 it's the cart panel's own **top band** (edge to edge, Package Deal colour along the top edge, a divider above the first line), not a card inside the panel; its button (**Choose a rack** / **Add an accessory**) is a Package Deal-blue outline (`.btn-outline-deal`). Wording, in the PDP fitment-card voice: "PACKAGE DEAL — Add any roof rack to this order and save $X on your roof box [Choose a rack]", or "PACKAGE DEAL APPLIED — You're saving $X…" (✓ icon). Both in the Package Deal colour, blue `--rrg-deal` (spec.md §19.2, 2026-10-07; was red, then green once applied). *Choose a rack* opens the Package Deal drawer straight at the rack list for that accessory (compatible racks only).
- **Mini-cart (2026-10-07, Brenton: the drawer needs a CTA both ways):** the same card as the cart page, directly under the cart lines (above "Goes well with"), replacing the old one-line footer note:
  - Accessory, no rack → PACKAGE DEAL card, "Add any roof rack to this order and save $X on your roof box." **Choose a rack** (drawer at the rack list).
  - Rack, no accessory → PACKAGE DEAL card, "Add a roof-mounted accessory to this order and save 10–15% on it. That covers roof boxes, roof-mounted bike racks and more." **Add an accessory** (drawer at the suggested accessories, PDP brief 4.19a).
  - Both → PACKAGE DEAL APPLIED card (✓), "You're saving $X on your roof box because there's a roof rack in this order."
- The cart page's notice has the same rack-only state (it showed nothing before).
- **Cart lines:** a qualifying accessory's price column is a **price breakdown** (2026-10-08, Brenton: a near-RRP sale price made "after-deal price over RRP struck" read as % off RRP). Applied: **RRP** (struck, only when on sale) / **Our price** / **Package Deal (10%)** −$X in the Package Deal colour / **You pay** in sale red ("You paid" on the order confirmation). No rack yet: RRP / **Our price** / greyed "Package Deal (10%) with a roof rack −$X". The deal is always worked out on our (sale) price. Compact lines (mini-cart, checkout, confirmation) run it full width under the line details. Spec.md §19.2 #12. All cart-line notes (compatibility, fit, stock) are 13px, plus the compatibility note (PDP brief 4.19).
- **Unlike roofbox.co.uk:** no package SKUs, nothing blocks checkout, and either item can be removed on its own (the saving recalculates).
- Demo presets (Site Admin → Demo cart): Roof box only · Rack + roof box · Platform + Motion 3 L (not compatible — still gets the discount, both lines carry the note).

---

## 12. Leak review: where the cart and checkout lose orders (Brenton, 2026-12-03; spec.md §36)

Brenton asked for a pass over the cart and checkout for the gaps where we'd expect abandoned checkouts and lost conversions, then for all of them to be fixed in the design. Built and Playwright-checked the same day.

### 12.1 Decisions (Brenton, 2026-12-03)

| # | Leak | Decision |
|---|---|---|
| 1 | Freight first appeared at checkout, as a flat $19.95 that real oversized freight would never be | **Believable demo figures only, no postcode rate engine** ("it's just to show the designed mark"). **No free-shipping threshold**: we don't offer free shipping. |
| 2 | Afterpay and Zip offered on any total, so a big order is declined at the last click | **Cap them at each provider's order limit.** |
| 3 | Shoppers who leave checkout are gone for good | **Save the email as soon as it's typed**, before anything is submitted. Abandoned-checkout flow in Klaviyo. |
| 4 | No way to see where people drop off | **Funnel events per step**: for the dev brief (12.4). |
| 5 | Click & Collect skipped the address at step 1, then a card payment asked for a full billing address at step 2 | **A postcode, not an address.** The store is already chosen by postcode at step 1. |
| 6 | Express pay only on the cart page; the mini-cart's Checkout skips it | **Express pay in the mini-cart too** (and at the top of checkout step 1). |
| 7 | An open "Discount or gift card code" field sends shoppers off-site hunting for codes | Hide it when no code campaign is running. **But lifetime codes still exist** (Brenton unsure), so for now it's a quiet **"Have a code?"** link, collapsed. *Open: list the live codes; if none are lifetime, show the field only while a code campaign runs.* |
| 8 | The cart's store picker was a 7-state dropdown | **Fix**: the checkout's postcode search. |
| 9 | Everything else on the list (stock, caution rules, fitting, payment errors, price changes, PO boxes) | **Fix all of it.** |

### 12.2 What changed

**Freight (cart.js `RRG_FREIGHT`, `rrgFreightClass`, `rrgDeliveryOptions`).** Every line has a freight class worked out from its name (or a `freight` field): **parcel**, **bulky** (racks, bars, bike carriers, ladders, tanks) or **oversized** (roof boxes, rooftop tents, platforms, awnings, tubs). The order pays **one** delivery charge at its biggest item's rate.

| | Parcel | Bulky | Oversized |
|---|---|---|---|
| AU Standard (1–3 metro, 3–5 regional) | $14.95 | $29.95 | $69.95 |
| AU Express (next business day, metro) | $24.95 | $44.95 | not offered |
| NZ Standard (2–5 business days) | $12.00 | $25.00 | $59.00 |
| UK Standard (2–4 working days) | £6.95 | £14.95 | £29.95 |
| UK Express (next working day) | £12.95 | £24.95 | not offered |

DEMO figures that show the design. **Production (Marc):** carrier rates by postcode, weight and size.

Where it shows:
- **Mini-cart:** "Free Click & Collect from North Lakes · or delivery from $69.95" (AU), or "Delivery from $X". It replaces "Delivery calculated at checkout".
- **Cart:** the Delivery choice says "From $X". The postcode field (**Get rates**) lists the options with their prices. Express is greyed out for oversized items, with the reason ("Not available for oversized items like the Rhino-Rack Pioneer 6 Platform Kit"). One line under the options explains the rate ("Oversized freight rate for the … One delivery charge per order."). Before a postcode, the Delivery row reads "From $X" and the total is labelled **Total before delivery**.
- **Checkout step 1:** the same priced options, the same greyed Express and the same freight line.

**Afterpay / Zip limits (`RRG_BNPL_LIMITS`).** *Corrected 2026-12-03 from a live check:* the live cart says Afterpay is "available for orders between $1 - $20,000", and Zip shows on every total checked ($2,578.95 and $4,199.95). So the limits are Afterpay $20,000 and no Zip cap (it was $2,000 / $5,000, a guess). Confirm both with the providers.
- The instalment line (mini-cart, cart) only names a provider that will take the total.
- At step 2, an over-limit option is greyed out: "Available on orders up to $2,000".
- A previously picked over-limit option falls back to card.

**Express pay (`rrgExpressPayHTML`).**
- Mini-cart: under Checkout.
- Cart: as before, now shared code.
- Checkout step 1: a new **Express checkout** section above Contact, with "or check out below".
- Per region: AU and UK have PayPal and Google Pay, NZ has PayPal only.
- The prototype shows a one-line note on click instead of the old browser alert.

**Click & Collect billing.** A card payment on a Click & Collect order asks for the **billing postcode only** ("As on your card statement"). Delivery orders keep "Same as delivery address".

**Store picker in the cart.** The chosen store shows with **Change**. Change opens a postcode search that lists the 3 nearest stores (`rrgNearestStores`, shared with checkout).

**Stock on cart lines.**
- Each line shows its own status. The cart used to say In Stock for every line.
- Scott's caution rules (spec.md §23.6) are in:
  - **Shipping only:** a caution item with no stock in the shopper's state says "Shipping only: none in stock at QLD stores". Click & Collect is then **greyed out in the cart and at checkout**, with the reason.
  - **No back-order at a clearance price / nothing more to come:** the quantity can't go above stock on hand, and the line says why:
    - "Only 1 left. This item is being discontinued, so no more are coming."
    - "Only 2 left at this clearance price."
  - **Special order** says "ready in 5–7 business days".
- The shopper's state comes from their chosen collect store, else the saved store.
- *Not built:* splitting one SKU into a clearance line and a full-price line (§23.6 item 7). The quantity cap covers it for now.

**Price changed since it went in the cart.** When a sale ends while items sit in the cart:
- the cart and mini-cart show a "Prices have changed" notice card
- each affected line says "Was $799.00 when you added it"

**PO boxes.** With bulky or oversized freight in the order, a PO Box, locked bag or parcel locker in the street field is an inline error: "We can't deliver oversized freight to a PO Box or parcel locker. Use a street address, or choose Click & Collect."

**Payment errors (step 2).** Each is a notice card at the top of step 2, nothing typed is lost, and the card fields are cleared:
- **Payment declined:** "Your card was declined, so no money has been taken…"
- **Payment not finished:** "You left PayPal before paying, so your order hasn't been placed…"

**Fitting reassurance.** The cart's trust row adds **Fitting at our stores** (links to Installation; AU and NZ only). Fitting is still booked on the confirmation page (decision 4). This only answers "can I get it fitted?" before they buy.

**Discount code.** **Have a code?** as a quiet underlined link that opens the field (see 12.1 #7).

### 12.3 Abandoned checkout: save the email early (for Marc)

- **When:** on blur of the email field, as soon as it holds a valid address, before Continue is pressed. Not on every keystroke.
- **What:**
  - Save it to the Magento quote, as the guest email.
  - Identify the shopper in Klaviyo with the cart: the **Started Checkout** event, carrying the cart lines, total and a checkout link that restores the cart.
- **Flow:** Klaviyo's abandoned-checkout flow, with a cart-restore link. It ends when the order is placed.
- **Consent:** abandoned-checkout emails are commercial messages. Check that they meet the Spam Act (AU), the Unsolicited Electronic Messages Act (NZ) and PECR (UK). The marketing opt-in stays unticked and is separate from this. Every email carries an unsubscribe. *Open: Brenton to confirm with whoever owns compliance.*
- The prototype saves the email (and `emailCaptured`) on blur. There's nothing to see.

### 12.4 Funnel events (for Marc; dev brief)

Fire GA4 ecommerce events at each step, with items and value, so drop-off can be measured per step and per device:

| Step | Event |
|---|---|
| Mini-cart opened / cart page viewed | `view_cart` |
| Checkout started (step 1 shown) | `begin_checkout` |
| Delivery or Click & Collect chosen + Continue | `add_shipping_info` (`shipping_tier`: collect / standard / express) |
| Payment method chosen + Place order pressed | `add_payment_info` (`payment_type`) |
| Express pay button pressed (any page) | `add_payment_info` with `payment_type` paypal / googlepay and a `location` param (minicart / cart / checkout) |
| Payment declined / returned unpaid | custom `payment_failed` (`reason`: declined / cancelled, `payment_type`) |
| Order placed | `purchase` |
| Email captured on blur | custom `checkout_email_captured` (no email in the payload) |

### 12.5 Demo controls

- **Site Admin → Demo cart:**
  - **Motion 3 L + Ranger WingBar Edge (live comparison)**: the same items as the live screenshots in the team explainer doc
  - **Water tank only**
  - **Stock issues (discontinued, clearance, special order)**
  - **Prices changed (sale ended)**
- **Payment results:** `checkout/index.html?payresult=declined` (card) or `?payresult=cancelled` (PayPal, Google Pay, Afterpay, Zip). Each shows once, then the order goes through.
- **Component Library:**
  - new **Checkout — Payment** widget (over the Afterpay limit, Click & Collect billing postcode, card declined, back from PayPal unpaid)
  - new variants on Cart Line (stock issues, prices changed), Cart Summary (delivery rates, under the Afterpay limit, Click & Collect blocked, choosing a store), Checkout — Details (blocked + oversized) and the Mini-cart (prices changed, NZ)

### 12.6 Still open

- **Bank transfer (EFT):** keep it as an online method? Orders sit unpaid until the money clears (Section 9).
- **Afterpay and Zip limits:** confirm the real figures (live: Afterpay $1–$20,000; Zip on every total).
- **Large Item note:** the live drawer shows "Please Note: This is a Large Item" with length and weight (e.g. Motion 3 L 1.97m, 26kg). The new design doesn't have it yet. Add it?
- **Lifetime discount codes:** which exist (12.1 #7).
- **Abandoned-checkout consent:** confirm (12.3).

---

## 13. Phase split + cart drawer layouts (Brenton + Graham, 2026-12-03)

**Phase split:** **Phase 1** = the updated cart drawer (mini-cart) and the cart page. **Phase 2** = the checkout steps and the order confirmation. So the drawer and cart need to be right first.

**Drawer review (Brenton):** the drawer "isn't very clear". The set card's parts list doesn't look professional, and the Package Deal card belongs above the products, not under them. Also found:
- nothing shows which item was just added
- a two-item cart is about twice the drawer's height
- the Package Deal is shown twice: a 4-row price breakdown on the line and a card under the products
- a bug: the footer's "You're saving" left out the Package Deal ($1.95 shown, $201.85 real). **Fixed in every layout.**

**Two new layouts to compare** (Site Admin → **Drawer layout**; `rrgDrawerLayout` in cart.js; default A):
- **A: Just added first.** The item just added is at the top, bigger. Under it, "Also in your cart (N)" as compact rows. "Goes well with" shows 2 items. Opened from the header icon, there's no hero: every item is a compact row.
- **B: Tidy list.** Every item is an equal compact row. "Goes well with" shows 3 items.
- **Current:** the September 2026 build, for comparison.

**Both A and B:**
- The Package Deal, adapter and price-change notices sit above the products.
- Each item is one row:
  - one price (what they pay, with the struck price)
  - the deal as one blue line ("Package Deal −$199.90")
  - a short compatibility line ("✓ Fits the rack in your cart")
  - fit and stock notes
  - a small qty stepper and Remove
- A set is one row with "Set of N items ▾". It opens to a plain list ("2× …", "1× …") ending with the free Standard Rack Guarantee, where **Upgrade to Gold** is a text link. On phones the price moves under the name so the list gets the full width.
- Footer: Checkout · $total, then PayPal / G Pay, then a "View cart and delivery options ›" text link, then the BNPL line.

Component Library: Mini-cart Drawer → Layout A / Layout B / Current (rack + roof box, Package Deal on).
