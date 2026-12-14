// Demo cart, mini-cart drawer and site-wide Add to Cart (docs/checkout/checkout-spec.md, 2026-09-30).
// One cart in localStorage shared by every page: every Add to Cart writes to it and opens the
// mini-cart; the header count reads it; the cart, checkout and confirmation pages render from it.
// Prototype only: no real stock, prices, delivery rates or payments. Load after shared.js (uses
// fmtAud(), RRG_PROTO, currentRegion) and session-state.js (rrgStoreContext(), rrgVehicle()).

const RRG_CART_KEY = 'rrgCart';
const RRG_ORDER_KEY = 'rrgLastOrder';
const RRG_CART_IMG = path => `https://www.roofracksgalore.com.au/marcwatts/theme/cache/media/product/215x190/pub/media/catalog/product/${path}`;

// ---- Region rules (spec Section 6) — follow the live sites ----
// Click & Collect is AU only online. Delivery rates are DEMO flat rates (live quotes by postcode
// and item; no free-shipping threshold is published).
const RRG_REGION_CHECKOUT = {
  AU: {
    collect: true, taxName: 'GST', taxFraction: 1 / 11, bnpl: ['afterpay', 'zip'], express: ['paypal', 'googlepay'],
    delivery: [
      { key: 'standard', label: 'Standard delivery', eta: '1–3 business days metro, 3–5 regional', price: 19.95 },
      { key: 'express', label: 'Express delivery', eta: 'Next business day to metro areas', price: 34.95 }
    ],
    payments: ['card', 'paypal', 'googlepay', 'afterpay', 'zip', 'eft'], cards: ['visa', 'mastercard'],
    regionLabel: 'State', regionOptions: ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'], postcodeLabel: 'Postcode', country: 'Australia'
  },
  NZ: {
    collect: false, taxName: 'GST', taxFraction: 3 / 23, bnpl: [], express: ['paypal'],
    delivery: [{ key: 'standard', label: 'Standard delivery', eta: '2–5 business days', price: 15.00 }],
    payments: ['card', 'paypal', 'eft'], cards: ['visa', 'mastercard'],
    regionLabel: 'Region', regionOptions: ['Auckland', 'Bay of Plenty', 'Canterbury', 'Otago', 'Waikato', 'Wellington', 'Other'], postcodeLabel: 'Postcode', country: 'New Zealand'
  },
  UK: {
    collect: false, taxName: 'VAT', taxFraction: 1 / 6, bnpl: [], express: ['paypal', 'googlepay'],
    delivery: [
      { key: 'standard', label: 'Standard delivery', eta: '2–4 working days, UK mainland', price: 9.95 },
      { key: 'express', label: 'Express delivery', eta: 'Next working day, UK mainland', price: 19.50 }
    ],
    payments: ['card', 'paypal', 'googlepay'], cards: ['visa', 'mastercard', 'amex'],
    regionLabel: 'County (optional)', regionOptions: null, postcodeLabel: 'Postcode', country: 'United Kingdom'
  }
};
const RRG_PAYMENT_LABELS = {
  card: 'Credit or debit card', paypal: 'PayPal', googlepay: 'Google Pay', afterpay: 'Afterpay', zip: 'Zip', eft: 'Bank transfer (EFT)'
};
function rrgRegionCheckout() {
  return RRG_REGION_CHECKOUT[typeof currentRegion === 'undefined' ? 'AU' : currentRegion] || RRG_REGION_CHECKOUT.AU;
}

// ---- Freight (checkout-spec.md §12, Brenton 2026-12-03) ----
// DEMO figures that show the design, not a rate engine: each line has a freight class, and the
// order pays ONE delivery charge at its biggest item's rate. No free-shipping threshold (none
// offered). Production: carrier rates by postcode, weight and size (Marc).
// Express isn't offered for oversized freight (null).
const RRG_FREIGHT = {
  AU: { standard: { parcel: 14.95, bulky: 29.95, oversized: 69.95 }, express: { parcel: 24.95, bulky: 44.95, oversized: null } },
  NZ: { standard: { parcel: 12.00, bulky: 25.00, oversized: 59.00 } },
  UK: { standard: { parcel: 6.95, bulky: 14.95, oversized: 29.95 }, express: { parcel: 12.95, bulky: 24.95, oversized: null } }
};
const RRG_FREIGHT_RANK = { parcel: 0, bulky: 1, oversized: 2 };
const RRG_FREIGHT_LABEL = { parcel: 'Standard parcel', bulky: 'Bulky item', oversized: 'Oversized freight' };
const RRG_FREIGHT_OVERSIZED_RE = /roof box|roof top tent|rooftop tent|\btent\b|platform|awning|canopy|\btub\b|kayak|canoe/i;
const RRG_FREIGHT_BULKY_RE = /rack|\bbars?\b|carrier|ladder|tank|holder|backbone|tracks?\b|basket|tray/i;
function rrgFreightClass(line) {
  if (line.freight) return line.freight;
  const name = `${line.name || ''} ${line.groupName || ''}`;
  if (RRG_FREIGHT_OVERSIZED_RE.test(name)) return 'oversized';
  if (RRG_FREIGHT_BULKY_RE.test(name)) return 'bulky';
  return 'parcel';
}
// The order's freight class = its biggest item's. Returns { cls, line } (line = the item that sets it).
function rrgCartFreight(cart = rrgCartGet()) {
  return cart.lines.reduce((best, l) => {
    const cls = rrgFreightClass(l);
    return !best || RRG_FREIGHT_RANK[cls] > RRG_FREIGHT_RANK[best.cls] ? { cls, line: l } : best;
  }, null) || { cls: 'parcel', line: null };
}
// The region's delivery options priced for this cart: { ...option, price, available, reason }.
function rrgDeliveryOptions(cart = rrgCartGet()) {
  const region = typeof currentRegion === 'undefined' ? 'AU' : currentRegion;
  const rates = RRG_FREIGHT[region] || RRG_FREIGHT.AU;
  const { cls, line } = rrgCartFreight(cart);
  return rrgRegionCheckout().delivery.map(d => {
    const price = rates[d.key] ? rates[d.key][cls] : d.price;
    return price === null || price === undefined
      ? { ...d, price: null, available: false, reason: line ? `Not available for oversized items like the ${rrgEsc(rrgShortName(rrgLineName(line)))}` : 'Not available for oversized items' }
      : { ...d, price, available: true };
  });
}
const rrgDeliveryOption = (key, cart = rrgCartGet()) => rrgDeliveryOptions(cart).find(d => d.key === key && d.available) || rrgDeliveryOptions(cart).find(d => d.available);
// The cheapest available delivery for this cart (the "Delivery from $X" figure).
const rrgDeliveryFrom = (cart = rrgCartGet()) => Math.min(...rrgDeliveryOptions(cart).filter(d => d.available).map(d => d.price));
// One line under the delivery figure saying why it costs what it does (cart, checkout).
function rrgFreightNoteHTML(cart = rrgCartGet()) {
  const { cls, line } = rrgCartFreight(cart);
  if (cls === 'parcel' || !line) return '';
  return `<p class="cart-freight-note">${RRG_FREIGHT_LABEL[cls]} rate for the ${rrgEsc(rrgShortName(rrgLineName(line)))}. One delivery charge per order.</p>`;
}
// Oversized and bulky freight can't go to a PO Box or parcel locker (checkout validation).
const rrgCartNeedsStreetAddress = (cart = rrgCartGet()) => rrgCartFreight(cart).cls !== 'parcel';
const RRG_PO_BOX_RE = /\b(p\.?\s*o\.?\s*box|post\s*office\s*box|locked\s*bag|parcel\s*locker|parcel\s*collect|gpo\s*box)\b/i;

// ---- Buy now, pay later limits (checkout-spec.md §12) ----
// The most a shopper can put through each provider on one order. Over it, the option isn't
// offered (the cart line drops it, the payment step greys it out with the reason) instead of
// declining at the last click. Afterpay = the live cart's own message (2026-12-03): "available for
// orders between $1 - $20,000". Zip shows on every live total checked ($2,578.95, $4,199.95), so no
// cap here. CONFIRM both with the providers' merchant settings before launch.
const RRG_BNPL_LIMITS = { afterpay: 20000 };
const rrgBnplOk = (p, total) => !RRG_BNPL_LIMITS[p] || total <= RRG_BNPL_LIMITS[p];

// ---- Demo products (real live products, prices as live 2026-09-29/30) ----
const RRG_DEMO_CART_ITEMS = {
  platformKit: { sku: 'GP01M1TZZ', brand: 'Rhino-Rack', name: 'Rhino Rack Pioneer 6 Platform Kit — Toyota Hilux N80 (2015–2026), Bare Roof', price: 1893.09, wasPrice: 2137.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/e/7/e775e3debebdc8ba3b70b79f87a0a59466cb68e1b3800433f011a483b3fc2679_1_26.jpg', url: 'vehicle-specific/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' },
  // Package Deal demo (2026-10-06): the real CRUZ Easy 430 from the Roof Boxes PLP (was CRUZ 15%; flat 10% since 2026-12-14).
  roofBox: { sku: 'C940-349U', brand: 'CRUZ', name: 'Cruz Easy Gloss Black 430 litre Roof Box - 940-349U', price: 499.00, wasPrice: 699.00, pdp: 'https://www.roofracksgalore.com.au/cruz-roof-box-easy-430n-anthracite-glossy-940-349u',
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/c/r/cruz-easy-gloss-black-430-litre-roof-box-940-349u-view-6.jpg', url: 'plp-roof-boxes/index.html', pkgCategory: 'roof-box' },
  // A Thule bar rack (real live listing, 2026-10-06) — the Thule Motion 3 L shows as compatible
  // with it, against the demo exclusion with the Pioneer platform above.
  thuleRack: { sku: 'GP03U93PK', brand: 'Thule', name: 'Thule WingBar Evo Black 2 Bar Roof Rack for Ford Everest U704 5dr SUV with Raised Roof Rail (2022 onwards)', price: 499.85, wasPrice: 529.95,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/t/h/thule-wingbar-evo-black-2-bar-roof-rack-for-ford-everest-u704-5dr-suv-with-raised-roof-rail-2022-onwards-roof-raised-rail-mount-view-1-90a2a18f9a6e.jpg', url: 'crossbar-kit/index.html', pkgCategory: 'rack' },
  // The Roof Box PDP's product (roof-box/), Gloss Black — Thule, so 10%.
  motionBox: { sku: 'T639700', brand: 'Thule', name: 'Thule Motion 3 L Roof Box', variant: 'Gloss Black', price: 1999.00, wasPrice: 1999.95,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/t/h/thule-motion-3-l-gloss-black-roof-box-639700-f854bc4c2831.jpg', url: 'roof-box/index.html', pkgCategory: 'roof-box' },
  bikeRack: { sku: '922020', brand: 'Thule', name: 'Thule EuroWay G2 3 Bike Tow Ball Mounted Carrier - 922020', price: 799.00, wasPrice: 1199.95,
    image: RRG_CART_IMG('t/h/thule-euroway-g2-3-bike-tow-ball-mounted-carrier-922020.webp'), url: '#' },
  showerBundle: { sku: '8004109PROMO', brand: 'Yakima', name: 'Yakima RoadShower 15L Complete Shower & Hose Bundle', price: 449.00, wasPrice: 846.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/y/a/yakima-8004109-camping-0920c1f78b0b.jpg', url: 'grouped-bundle/index.html',
    parts: ['1× Yakima RoadShower SM 15L (8004109)', '1× Yakima RoadShower On-Off Elbow (8004103)', '1× Yakima RoadShower Extra Long Hose 214cm (8881251)', '1× Yakima RoadShower FlexHead Shower LG 76cm (8004106)'] },
  waterTank: { sku: 'FRWTAN063', brand: 'Front Runner', name: 'Front Runner Pro Water Tank With Strap 42L', price: 299.00, wasPrice: 350.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/F/r/Front-Runner-WTAN063-Platforms--Trays---Accessories._1_1.jpg', url: 'simple/index.html' },
  // Compatibility demos (2026-11-24, Graham: two accessories / two racks in the basket). Real listings.
  proRide: { sku: '598002', brand: 'Thule', name: 'Thule ProRide 598 Black Roof Mounted Bike Carrier', price: 359.96,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/t/h/thule-598002-bike-rack-roof-mount_3.jpg', url: 'plp/index.html?attachment=roof-mounting', pkgCategory: 'roof-bike' },
  vortexRack: { sku: 'RH-VTX2', brand: 'Rhino-Rack', name: 'Rhino Rack Vortex 2 Bar Cross Bar Set for Toyota Hilux N80 - Roof Track Mount', price: 389.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/R/h/Rhino-Rack-RTS556-Tracks._1_6.jpg', url: 'vplp/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' },
  // The Ranger demo (Graham/Scott 2026-11-24): roof bars on the cab + a tub system, both real P703 listings.
  rangerWingBar: { sku: 'GP03QU54E', brand: 'Thule', name: 'Thule WingBar Evo Black 2 Bar Roof Rack for Ford Ranger P703 Wildtrak 4dr Ute with Raised Roof Rail (2022 onwards)', price: 499.85, wasPrice: 529.95,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/t/h/thule-wingbar-evo-black-2-bar-roof-rack-for-ford-ranger-p703-wildtrak-4dr-ute-with-raised-roof-rail-2022-onwards-roof-raised-rail-mount-view-1-90a2a18f9a6e.jpg', url: 'crossbar-kit/index.html', fitsVehicle: 'ranger', pkgCategory: 'rack' },
  // The Reconn-Deck tub system is a GROUP product on the live site (JC-03543, three components). Live, adding it drops the
  // three components into the cart as separate lines; the prototype keeps them as lines (so rack / adapter / deal logic
  // works on the bars) but tags them groupId so the cart draws ONE card (Graham 2026-11-25, spec.md §35).
  // perSet = how many of the component come in one set; the group's quantity multiplies it.
  tubBars: { sku: 'RHRDB165', brand: 'Rhino-Rack', name: 'Rhino Rack 1650mm Reconn Deck Bar Kit - Single - RDB165', price: 223.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/r/h/rhino-rack-1650mm-reconn-deck-bar-kit-single-rdb165-view-1-3537fa5adb94.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: 'rack', perSet: 2,
    groupId: 'GP01V7AE6', groupName: 'Rhino Rack JC-03543 Reconn-Deck 2 Bar Ute Tub System for Ford Ranger P703 4dr Ute with Bare Roof (2022 onwards)', groupBrand: 'Rhino-Rack', groupWasPrice: 780.00,
    groupImage: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/r/h/rhino-rack-jc-03543-reconn-deck-2-bar-ute-tub-system-for-ford-ranger-p703-4dr-ute-with-bare-roof-2022-onwards-ute-tub-custom-point-mount-view-1-9ed4629f623d.jpg' },
  tubBase: { sku: 'RHRCP86-BK', brand: 'Rhino-Rack', name: 'Rhino Rack RCP Base Kit - P703 Ford Ranger Tub Mount Bracket - RCP86-BK', price: 135.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/R/h/Rhino-Rack-RCP86-BK-Roof-Rack---Fitting-Kit-1._1.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: null, perSet: 1, groupId: 'GP01V7AE6' },
  tubLegs: { sku: 'RHRX300H-4', brand: 'Rhino-Rack', name: 'Rhino Rack RX300 High Locking Leg x4 - RX300H-4', price: 159.20, wasPrice: 199.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/r/h/rhino-rack-rx300-high-locking-leg-x4-rx300h-4-9ed4629f623d.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: null, perSet: 1, groupId: 'GP01V7AE6' },
  // Live comparison cart (2026-12-03, the team explainer): the same two items as the screenshots of the live
  // site — the Motion 3 L above + this Ranger rack, a group product live splits into bars, legs and guarantee.
  edgeBars: { sku: '721420', brand: 'Thule', name: 'Thule 721420 Black WingBar Edge, 95cm (1-pack)', price: 115.00, wasPrice: 115.50,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/t/h/thule-wingbar-edge-black-2-bar-roof-rack-229bd8a0bc67_63.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: 'rack', perSet: 2,
    groupId: 'GP0355TKB', groupName: 'Thule 7204 WingBar Edge Black 2 Bar Roof Rack for Ford Ranger P703 Wildtrak 4dr Ute with Raised Roof Rail (2022 onwards)', groupBrand: 'Thule', groupWasPrice: 580.95,
    groupImage: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/t/h/thule-wingbar-edge-black-2-bar-roof-rack-229bd8a0bc67_63.jpg' },
  edgeLegs: { sku: '720400', brand: 'Thule', name: 'Thule Edge Raised Rail legs (4-pack) 720400', price: 349.95,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/t/h/thule-720400-roof-rack-legs-9777ee9d9fa9_135.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: null, perSet: 1, groupId: 'GP0355TKB' },
  smartRack: { sku: '730402', brand: 'Thule', name: 'Thule SmartRack XT Silver 2 Bar Roof Rack for Toyota Hilux N80', price: 379.95,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/T/h/Thule-730402-Roof-Rack---Bars--Legs._1_269.jpg', url: 'vplp/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' },
  wheelHolder: { sku: '547001', brand: 'Thule', name: 'Thule Front Wheel Holder - 547001', price: 199.00, wasPrice: 239.95,
    image: RRG_CART_IMG('T/h/Thule-547001-Bike-Rack---Accessories._1_1.webp'), url: '#' }
};
// "Goes well with" in the mini-cart — DEMO: production uses each product's Magento cross-sells.
const RRG_DEMO_CROSS_SELLS = [
  { sku: '8001118', brand: 'Yakima', name: 'Yakima Locking Blockhead - 8001118', price: 79.00, wasPrice: 99.00, image: RRG_CART_IMG('Y/a/Yakima-8001118-Bike-Rack---Ute._1_1.webp'), url: '#' },
  { sku: '565100', brand: 'Thule', name: 'Thule Thruride 9mm Adapter - 565100', price: 49.00, wasPrice: 85.00, image: RRG_CART_IMG('T/h/Thule-565100-Bike-Rack---Accessories._1_1.webp'), url: '#' },
  { sku: '31130', brand: 'Rhino-Rack', name: 'Rhino Rack Awning Extension 2M - 31130', price: 179.00, image: RRG_CART_IMG('r/h/rhino-rack-awning-extension-31130_1.webp'), url: '#' },
  RRG_DEMO_CART_ITEMS.wheelHolder
];
// Stock + price states in the cart (checkout-spec.md §12, 2026-12-03; Scott's caution rules,
// spec.md §23.6). Real products, DEMO statuses:
//   stock      the shared rrgStockStatus() key (special_order etc.)
//   caution    'tbd' (To Be Discontinued) | 'clearance' (Clearance Line / Overstock Clearance)
//   stockQty   units on hand: the quantity can't go above it (no back-order at a clearance price)
//   stateStock false = none in the shopper's state, so the order can't be Click & Collect
//   addedPrice the price when it went in the cart (a sale ended since)
Object.assign(RRG_DEMO_CART_ITEMS, {
  bikeRackTbd: { ...RRG_DEMO_CART_ITEMS.bikeRack, caution: 'tbd', stockQty: 1 },
  waterTankClearance: { ...RRG_DEMO_CART_ITEMS.waterTank, caution: 'clearance', stateStock: false, stockQty: 2 },
  showerSpecial: { ...RRG_DEMO_CART_ITEMS.showerBundle, stock: 'special_order' },
  bikeRackSaleEnded: { ...RRG_DEMO_CART_ITEMS.bikeRack, price: 1199.95, wasPrice: null, addedPrice: 799.00 },
  waterTankSaleEnded: { ...RRG_DEMO_CART_ITEMS.waterTank, price: 350.00, wasPrice: null, addedPrice: 299.00 }
});
const RRG_DEMO_CARTS = {
  empty: [],
  liveCompare: ['motionBox', 'edgeBars', 'edgeLegs'],    // the team explainer: same items as the live screenshots
  small: ['waterTank'],                                   // under the Afterpay limit, bulky freight
  stockIssues: ['platformKit', 'bikeRackTbd', 'waterTankClearance', 'showerSpecial'], // §12: stock + caution rules
  priceChanged: ['bikeRackSaleEnded', 'waterTankSaleEnded'], // §12: a sale ended while it sat in the cart
  accessories: ['waterTank', 'wheelHolder'],
  full: ['platformKit', 'bikeRack', 'showerBundle', 'waterTank'],
  roofBox: ['roofBox'],                  // Package Deal: accessory, no rack yet (potential saving)
  packageDeal: ['platformKit', 'roofBox'], // Package Deal: rack + accessory (active)
  // Rack only — to view an accessory page against a rack (compatibility, phase 3):
  platformOnly: ['platformKit'],         // Pioneer platform: platforms aren't compared yet, so no compatibility note
  thuleRackOnly: ['thuleRack'],          // Thule WingBar Evo: the Motion 3 L shows the Demo State → Compatibility data result
  twoAccessories: ['thuleRack', 'motionBox', 'proRide'],  // one rack, two accessories (both can need an adapter)
  threeAccessories: ['motionBox', 'proRide', 'roofBox'], // mixed demo: a rack page against three accessories
  threeRacks: ['thuleRack', 'vortexRack', 'smartRack'],
  rangerRoof: ['rangerWingBar'],                    // Ranger: roof bars only (view the ProRide)
  rangerRoofAndTub: ['rangerWingBar', 'tubBars', 'tubBase', 'tubLegs'], // Ranger: roof bars + tub system (the double-rack case)
  rangerProRide: ['rangerWingBar', 'tubBars', 'tubBase', 'tubLegs', 'proRide'], // the same, with a ProRide already in the cart                 // mixed demo: an accessory page against three racks
  twoRacks: ['thuleRack', 'vortexRack', 'motionBox'],     // two racks, one accessory (a different result per rack)
  notCompatible: ['thuleRack', 'motionBox'] // Thule WingBar Evo + Motion 3 L: both lines carry the Compatibility data note
};

// ---- Store ----
function rrgCartGet() {
  try {
    const c = JSON.parse(localStorage.getItem(RRG_CART_KEY) || 'null');
    return c && Array.isArray(c.lines) ? c : { lines: [] };
  } catch (e) { return { lines: [] }; }
}
function rrgCartSave(cart) {
  try { localStorage.setItem(RRG_CART_KEY, JSON.stringify(cart)); } catch (e) {}
  rrgCartSyncBadges();
  document.dispatchEvent(new CustomEvent('rrg-cart-change'));
}
// A set counts once per set, not once per component.
const rrgCartCount = (cart = rrgCartGet()) => cart.lines.reduce((n, l) => n + (l.groupId ? 0 : l.qty), 0)
  + Object.values(rrgCartGroups(cart)).reduce((n, g) => n + rrgGroupQty(g), 0);
// Lines sharing a groupId are ONE group product in the cart: { [groupId]: [lines] }.
function rrgCartGroups(cart = rrgCartGet()) {
  const g = {};
  cart.lines.forEach(l => { if (l.groupId) (g[l.groupId] = g[l.groupId] || []).push(l); });
  return g;
}
const rrgGroupQty = lines => Math.max(0, Math.round(lines[0].qty / (lines[0].perSet || 1)));
const rrgLineName = l => l.groupName || l.name;
function rrgCartSetGroupQty(gid, qty) {
  const cart = rrgCartGet();
  cart.lines = cart.lines.map(l => l.groupId === gid ? { ...l, qty: qty * (l.perSet || 1) } : l).filter(l => l.qty > 0);
  rrgCartSave(cart);
}
// Racks, bars, platforms, boxes, awnings, tents, bike carriers, shutters, ladder racks — what the
// stores fit. Drives the confirmation page's "Book fitting" card (spec Section 5).
const rrgIsFittable = line => /rack|bar\b|bars\b|platform|backbone|roof box|awning|tent|carrier|shutter|ladder|tray/i.test(line.name);

// ---- Package Deal (spec.md §19, 2026-10-06 Roof Box meeting) ----
// Buy any roof rack and any qualifying roof-mounted product (RMP) in the same order and the RMP
// gets a set % off its current price (so it stacks on a sale price). Rack first or accessory
// first, the basket works it out. No package SKUs (the UK store's way) — any rack + any RMP.
// Production: two Magento product attributes — package category (below) and, on accessories, the
// rate — with the brand rates as the defaults. The demo stores the category on each cart line.
const RRG_PACKAGE_DEAL = {
  name: 'Package Deal',     // customer-facing name (may change, Brenton 2026-10-06)
  defaultRate: 0.10,
  // Flat 10% for now (Brenton 2026-12-14: Graham has 10% set in Rackit; the final rate isn't
  // decided). Brand rates go here, e.g. { CRUZ: 0.15 }, and every surface picks them up.
  brandRates: {},
  // Which RMP categories qualify. Roof boxes first (2026-10-06); the rest switched on the same day
  // with their PLPs (Brenton). water-snow = kayak, SUP & surfboard, ski and snowboard carriers.
  // Never: brackets, extensions, accessories, spares, tie-downs, soft racks, load assist.
  qualifying: { 'roof-box': true, 'roof-bike': true, 'rooftop-tent': true, 'awning': true, 'water-snow': true }
};
// Name fallback for lines that don't carry pkgCategory (older demo data, related-product cards).
// Deliberately narrow: tracks, brackets, tub/ladder racks, spares and extensions are neither.
const RRG_PACKAGE_NOT = /\b(tub|ladder|lid roller|bracket|tracks?|mounting system|spine|foot rails?|leg pack|fitting kit|spares?|extension|accessor(y|ies)|cover|bag|lock)\b/i;
const RRG_PACKAGE_CATEGORY_RE = [
  // "Platform" alone also names hitch / tow-bar bike platforms (Thule Arcos, Yakima HoldUp) —
  // anything bike, hitch or tow-bar is never a roof rack (third entry = must NOT match).
  ['rack', /\b(roof racks?|platform|cross ?bars?|roof bars?|bar set|\d bar|rack (kit|system))\b/i, /\b(\d?-?bikes?|hitch|tow ?(bar|ball)|carriers?)\b/i],
  ['roof-box', /\b(roof box|cargo box)\b/i],
  ['roof-bike', /\broof[- ]mount(ed|ing)? bike|bike (carrier|rack)[^,]*roof[- ]mount/i],
  ['rooftop-tent', /\b(roof ?top tent)\b/i],
  ['awning', /\bawning\b/i],
  ['water-snow', /\b(kayak|sup|ski|snowboard) (carrier|rack)\b/i]
];
function rrgPackageCategory(item) {
  if (!item) return null;
  if (item.pkgCategory !== undefined) return item.pkgCategory || null;
  const name = item.name || '';
  if (RRG_PACKAGE_NOT.test(name)) return null;
  const hit = RRG_PACKAGE_CATEGORY_RE.find(([, re, not]) => re.test(name) && !(not && not.test(name)));
  return hit ? hit[0] : null;
}
// Package Deal is Phase 2 (spec.md §23 item 25, 2026-10-15). In Build Phase 1 nothing counts as a
// rack or a qualifying accessory, so every Package Deal surface switches off from this one place:
// the PDP tag + drawer, product-card strips, the cart notice, line savings and the totals row.
// Rack/accessory compatibility notes are Phase 2 too (Brenton, 2026-10-15): rrgPackageCompatInCart
// returns nothing in Phase 1, which clears the PDP banner and the cart-line notes.
const rrgPackageOn = () => typeof rrgPhaseGet !== 'function' || rrgPhaseGet() === 2;
// 'rack' | 'rmp' (a qualifying accessory) | null
function rrgPackageRole(item) {
  if (!rrgPackageOn()) return null;
  const cat = rrgPackageCategory(item);
  if (cat === 'rack') return 'rack';
  return cat && RRG_PACKAGE_DEAL.qualifying[cat] ? 'rmp' : null;
}
function rrgPackageRate(item) {
  if (rrgPackageRole(item) !== 'rmp') return 0;
  const brand = Object.keys(RRG_PACKAGE_DEAL.brandRates).find(b => b.toLowerCase() === String(item.brand || '').toLowerCase());
  return brand ? RRG_PACKAGE_DEAL.brandRates[brand] : RRG_PACKAGE_DEAL.defaultRate;
}
// Per-unit saving on a qualifying accessory, off its current price.
const rrgPackageSaving = item => Math.round((item.price || 0) * rrgPackageRate(item) * 100) / 100;
// The cart's Package Deal state. Every unit of every qualifying accessory saves while at least one
// rack is in the cart — no one-accessory-per-rack cap (Brenton, 2026-10-07).
//   active     a rack and a qualifying accessory are both in the cart
//   discount   what the order saves now (0 unless active)
//   potential  what adding a rack would save: the accessories not yet matched
//   lines      { [line key]: saving for that line (all units) }
//   matched    accessories that save: all of them once any rack is in the cart. Compatibility
//              doesn't affect the discount (Brenton, 2026-10-07: an incompatible pair still gets
//              it; the compatibility note still shows on the PDP and the cart line)
function rrgPackageDeal(cart = rrgCartGet()) {
  const racks = cart.lines.filter(l => rrgPackageRole(l) === 'rack');
  const accessories = cart.lines.filter(l => rrgPackageRole(l) === 'rmp');
  const lines = {};
  accessories.forEach(l => { lines[l.key] = Math.round(rrgPackageSaving(l) * l.qty * 100) / 100; });
  const matched = racks.length ? accessories : [];
  const sum = list => Math.round(list.reduce((n, l) => n + lines[l.key], 0) * 100) / 100;
  const active = matched.length > 0;
  return { racks, accessories, matched, active, hasRack: racks.length > 0,
    discount: sum(matched), potential: sum(accessories.filter(a => !matched.includes(a))), lines };
}

// ---- Package Deal: rack-aware compatibility (spec.md §19 phase 3) ----
// Every roof-mounted accessory works with every rack until merchandising adds an exclusion (the
// meeting: "by default everything's compatible with everything else until we put an exclusion
// in"). Production: an exclusion list maintained per product. Compatibility applies to every
// roof-mounted category, whether or not it qualifies for the Package Deal discount yet.
// Messages show both ways: on an accessory, against the racks in the cart; on a rack, against the
// accessories in the cart. Products are never hidden — the shopper can still add either.
// KNOWN-ONLY (Graham/Scott meeting 2026-11-24, spec.md §34): the rule above is reversed. A product
// only shows compatibility once someone has done the work for it — a definite yes, a definite no, or
// "yes with an adapter" per BAR GROUP (a friendly group above bar range, e.g. "Thule WingBar Evo").
// Nothing done → nothing shown anywhere (no card, no tab, no cart note). Crossbars only for now
// (the UK's case, roof boxes + roof bike racks): a platform in the cart is never compared.
// DEMO DATA — the group rows below are placeholders until Scott's bar/platform-range sheet lands.
// Production: accessory ↔ bar-group table in Magento (yes / no / adapter product).
// Adapters are Scott's real ones (Slack 2026-11-24, for the Thule ProRide 598002).
// Adapter state colour (Graham asked: orange or green?). Default orange with the warning icon;
// Demo State → "Adapter colour" switches it (saved under this key so the cart and drawer follow).
const RRG_ADAPTER_TONE_KEY = 'rrg-adapter-tone';
const rrgAdapterAmber = () => { try { return localStorage.getItem('rrg-adapter-tone') !== 'green'; } catch (e) { return true; } };
const RRG_COMPAT_ADAPTERS = {
  // Live listings, prices as live 2026-11-24. pkgCategory null: an adapter is never a rack/accessory for the Package Deal.
  square: { sku: '889500', brand: 'Thule', name: 'Thule ProRide Square Bar Adapter - 889500', price: 29.95, pkgCategory: null, url: '#',
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/T/h/Thule-889500-Bike-Rack---Accessories._1_1.jpg', pdp: 'https://www.roofracksgalore.com.au/thule-proride-square-bar-adapter-889500' },
  slot21: { sku: 'PR3110', brand: 'Prorack', name: 'Prorack 21mm Slot Adapter Kit - PR3110', price: 21.95, wasPrice: 32.00, pkgCategory: null, url: '#',
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/p/r/prorack-21mm-slot-adapter-kit-pr3110.jpg', pdp: 'https://www.roofracksgalore.com.au/prorack-21mm-slot-adapter-kit' }
};
// The Thule Motion 3 L's rows. `match` reads the rack's name (production: the rack's bar-group id).
// The first row is the "focus" row: its result follows Demo State → Compatibility data, so each
// state can be seen with the Thule WingBar Evo in the demo cart. The rest are fixed.
const RRG_COMPAT_MOTION_3L = {
  product: 'Thule Motion 3 L',
  focusAdapter: 'square',   // the adapter the focus row needs in the "adapter" state
  mixedFocus: 'no',         // the focus row's result in the "Mixed" state (one of each across the products)
  rows: [
    { focus: true, group: 'Thule WingBar Evo', match: /wingbar/i },
    { group: 'Thule SquareBar Evo, Prorack P-Bar & generic square/Euro bars', match: /squarebar|p-bar|square bar|euro bar/i, status: 'adapter', adapter: 'square' },
    { group: 'Rhino-Rack Vortex', match: /vortex/i, status: 'yes' },
    { group: 'Rhino-Rack Heavy Duty', match: /heavy duty/i, status: 'no' },
    { group: 'Prorack / Yakima "T" HD bars (not TrimHD)', match: /\bt-?(16|17|18)\b|t hd/i, status: 'adapter', adapter: 'slot21' },
    { group: 'Thule SmartRack XT', match: /smartrack/i, status: 'adapter', adapter: 'square' }
  ]
};
// ---- Scott's sheet "Crossbar Bar Range New Groups" (2026-11-27): the real results, one tab per product. ----
// The 39 bar range groups, in the sheet's order, with the result per product: Y compatible, N not compatible,
// A = adapter (the sheet's adapter: 1 = Thule ProRide Square Bar Adapter 889500, 2 = Prorack 21mm Slot Adapter
// PR3110), T = "Yet to be confirmed" (treated as unknown: no row, nothing shown, 2026-11-27).
// Production matches a rack to its group by SKU (the sheet's first tab: 617 bar SKUs -> group); the demo
// racks are full kits, so here a rack is matched by its name (the `match` below).
const RRG_BAR_GROUPS = ['Cruz Airo Thru-Bars', 'Cruz Airo Flush Bars', 'Cruz Cargo Thru-Bars', 'Cruz Cargo Square Pro Thru-Bars', 'Cruz Cargo Xpro Thru-Bars', 'Cruz Euro Square Thru-Bars', 'Cruz Euro Lane Thru-Bars', 'Front Runner Dometic Delta Thru-Bars', 'Jaram Red Dirt Aero Thru-Bars', 'Jaram Red Dirt HD Thru-Bars', 'Prorack Tradesman HD Thru-Bars', 'Prorack HD Thru-Bars', 'Prorack Euro Square Thru-Bars', 'Prorack Aero Flush Bars', 'Prorack Aero Rail Flush Bars', 'Prorack Aero Thru-Bars', 'Rhino Rack Euro Square Thru-Bars', 'Rhino Rack HD Thru-Bars', 'Rhino Rack Reconn-Deck Thru-Bars', 'Rhino Rack Vortex Aero Flush Bars', 'Rhino Rack Vortex Aero Thru-Bars', 'Rhino Rack Sportz Aero Thru-Bars', 'Rola HD Thru-Bars', 'Rola Aero Flush Bars', 'Rola Aero Thru-Bars', 'Thule WingBar Edge Aero Flush Bars', 'Thule ProBar Evo Thru-Bars', 'Thule SlideBar Evo Thru-Bars', 'Thule SmartRack XT Aero Thru-Bars', 'Thule SmartRack XT Euro Square Thru-Bars', 'Thule Euro SquareBar Thru-Bars', 'Thule Euro SquareBar Evo Thru-Bars', 'Thule WingBar Evo Aero Thru-Bars', 'Tracklander Bush Rider HD Thru-Bars', 'Tree Frog Aero Thru-Bars', 'Turtle Aero Flush Bars', 'Wedgetail TradeMax HD Thru-Bars', 'Yakima Aero Flush Bars', 'Yakima Aero Rail Flush Bars'];
const RRG_BAR_RESULTS = {
  proride:  'Y Y Y N T A1 A1 T Y T N A2 A1 Y Y Y A1 A2 Y Y Y Y T Y Y Y Y Y Y A1 A1 A1 Y T T Y T Y Y',
  highroad: 'Y Y Y Y Y Y Y T Y N N Y Y Y Y Y Y T N Y Y Y Y Y Y Y T T Y Y Y Y Y N Y Y T Y Y',
  racedark: 'Y Y Y Y Y Y Y T Y Y N N Y Y Y Y Y N Y Y Y Y N Y Y Y Y Y Y Y Y Y Y T Y Y T Y Y'
};
const RRG_BAR_BRANDS = [['Rhino Rack', 'Rhino-Rack'], ['Front Runner', 'Front Runner'], ['Tree Frog', 'Tree Frog'], ['Cruz', 'CRUZ'], ['Jaram', 'Jaram'], ['Prorack', 'Prorack'], ['Rola', 'Rola'], ['Thule', 'Thule'], ['Tracklander', 'Tracklander'], ['Turtle', 'Turtle'], ['Wedgetail', 'Wedgetail'], ['Yakima', 'Yakima']];
// Rack range (2026-11-30, for the Tim demo): Magento gets a hidden select attribute "rack_range" (46 values,
// crossbars and platforms) that cascades to rack sets and vehicle rack sets. Shoppers never see it as a filter:
// it only arrives in a Roof Racks PLP link from an accessory's Compatibility tab (?rack_range=<slug>), and
// plp.js narrows the grid by it. Here: the 39 bar ranges above plus the platform ranges the PLP's mock data uses.
const rrgRackRangeName = group => String(group).replace(/^Rhino Rack\b/, 'Rhino-Rack');
const rrgRackRangeSlug = group => rrgRackRangeName(group).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const RRG_RACK_RANGES = Object.fromEntries([
  ...RRG_BAR_GROUPS.map(g => [g, 'bars']),
  ['Rhino-Rack Pioneer Platform', 'platform'], ['Front Runner Slimline II', 'platform'], ['Front Runner Slimsport', 'platform'],
  ['Yakima LockNLoad Platform', 'platform'], ['Thule Caprock Platform', 'platform']
].map(([g, kind]) => [rrgRackRangeSlug(g), { name: rrgRackRangeName(g), kind }]));
// The Roof Racks PLP filtered to one range, carrying the accessory's name (for the context line), the region and
// the session vehicle when one is set (the PLP then shows only that vehicle's racks in the range).
function rrgRackRangeHref(group, accessory) {
  const q = new URLSearchParams({ rack_range: rrgRackRangeSlug(group) });
  if (accessory) q.set('accessory', accessory);
  q.set('region', (typeof currentRegion !== 'undefined' && currentRegion ? currentRegion : 'AU').toLowerCase());
  const v = typeof rrgVehicleGet === 'function' ? rrgVehicleGet() : 'none';
  if (v && v !== 'none') q.set('vehicle', v);
  return `${typeof RRG_PROTO === 'string' ? RRG_PROTO : '../'}plp-roof-racks/index.html?${q}`;
}
// ---- Compatible-products listings, both ways (Tim walkthrough 2026-12-01, spec.md §34) ----
// Accessory -> racks: the Roof Racks PLP with ?compatible_with=<accessory sku>: every rack whose rack_range the
// accessory fits (yes, or yes with an adapter). Rack -> accessories: the accessory's category PLP with
// ?rack_range=<slug>&rack=<name>: every accessory known to fit that range. Both hidden, like rack_range on the
// Roof Racks PLP: a context line + Clear, never a sidebar filter. Known-only: accessories with no data are left out.
// Bar ranges only; platforms aren't compared yet.
// { status: 'yes' | 'adapter' | 'no', adapter } for an accessory (by SKU) on a rack range, or null (not known).
// demo: follow Demo State → Compatibility data (the product being demoed); otherwise Scott's sheet as it stands,
// so a "not compatible" demo on the ProRide doesn't empty the list of other bike racks.
function rrgCompatForRange(sku, slug, demo = true) {
  const range = RRG_RACK_RANGES[slug];
  if (!range || range.kind !== 'bars') return null;
  const d = RRG_COMPAT_DATA[sku];
  const rows = demo ? rrgCompatRows({ sku }) || [] : d ? d.rows.map(r => r.status ? r : { ...r, status: 'yes' }) : [];
  const row = rows.find(r => rrgRackRangeSlug(r.group) === slug) || rows.find(r => r.match && r.match.test(range.name));
  return row ? { status: row.status, adapter: row.adapter ? RRG_COMPAT_ADAPTERS[row.adapter] : null } : null;
}
const rrgCompatHasData = sku => !!RRG_COMPAT_DATA[sku];
// Is this accessory (or another listing of the same product) in the cart? Then it's the one the demo is about.
const rrgCompatInCart = sku => !!RRG_COMPAT_DATA[sku] && rrgCartGet().lines.some(l => RRG_COMPAT_DATA[l.sku] === RRG_COMPAT_DATA[sku]);
const rrgPlpRegionParam = () => (typeof currentRegion !== 'undefined' && currentRegion ? currentRegion : 'AU').toLowerCase();
function rrgCompatRacksHref(sku) {
  const d = RRG_COMPAT_DATA[sku];
  const q = new URLSearchParams({ compatible_with: sku });
  if (d) q.set('accessory', d.product);
  q.set('region', rrgPlpRegionParam());
  const v = typeof rrgVehicleGet === 'function' ? rrgVehicleGet() : 'none';
  if (v && v !== 'none') q.set('vehicle', v);
  return `${typeof RRG_PROTO === 'string' ? RRG_PROTO : '../'}plp-roof-racks/index.html?${q}`;
}
const RRG_COMPAT_ACCESSORY_PLP = { 'roof-bike': 'plp/index.html', 'roof-box': 'plp-roof-boxes/index.html' };
function rrgCompatAccessoriesHref(cat, rack) {
  const page = RRG_COMPAT_ACCESSORY_PLP[cat];
  if (!page) return '';
  const slug = rrgRackRangeOf(rack);
  const q = new URLSearchParams(slug ? { rack_range: slug } : {});
  q.set('region', rrgPlpRegionParam());
  return `${typeof RRG_PROTO === 'string' ? RRG_PROTO : '../'}${page}?${q}`;
}
// The filtered listing from `item`'s side, against `other` (the clashing product in the cart).
function rrgCompatShopLink(item, other) {
  const cat = rrgPackageCategory(item);
  if (cat === 'rack') {
    const oc = rrgPackageCategory(other), href = rrgCompatAccessoriesHref(oc, item);
    return href ? { href, label: `Show compatible ${RRG_PACKAGE_CATEGORY_LABEL[oc]}s` } : null;
  }
  return rrgCompatHasData(item.sku) ? { href: rrgCompatRacksHref(item.sku), label: 'Show compatible roof racks' } : null;
}
// Demo kits: how a rack's name reads (specific groups first; the first match wins).
const RRG_BAR_MATCH = { 'Rhino Rack Vortex Aero Flush Bars': /vortex.*(flush|track|rail)/i, 'Rhino Rack Vortex Aero Thru-Bars': /vortex/i, 'Rhino Rack Reconn-Deck Thru-Bars': /reconn|\brdb\b|\brcp\b|tub system|tub mount|platform/i,
  'Thule WingBar Edge Aero Flush Bars': /wingbar edge/i, 'Thule WingBar Evo Aero Thru-Bars': /wingbar/i, 'Thule SmartRack XT Euro Square Thru-Bars': /smartrack xt euro/i, 'Thule SmartRack XT Aero Thru-Bars': /smartrack/i,
  'Thule Euro SquareBar Evo Thru-Bars': /squarebar evo/i, 'Thule Euro SquareBar Thru-Bars': /squarebar|square bar/i, 'Rhino Rack HD Thru-Bars': /heavy duty|rhino.*\bhd\b/i, 'Prorack HD Thru-Bars': /prorack.*\bhd\b|\bt-?(16|17|18)\b/i };
// How a rack's name reads for a bar group (demo kits; production: the rack's bar SKU -> group from Scott's first tab).
function rrgBarGroupMatch(group) {
  if (RRG_BAR_MATCH[group]) return RRG_BAR_MATCH[group];
  const brand = RRG_BAR_BRANDS.find(b => group.toLowerCase().startsWith(b[0].toLowerCase()));
  const core = group.replace(/ (Aero )?(Flush|Thru)[- ]Bars?$/i, '$1').trim();
  const words = core.slice(brand[0].length).trim().split(/\s+/).filter(Boolean);
  return new RegExp((brand[0].replace(/ /g, '[ -]?')) + words.map(w => `(?=.*${w})`).join(''), 'i');
}
// The rack_range slug of a rack (a cart line or the rack PDP's item), or null. RRG_BAR_MATCH's specific groups first.
function rrgRackRangeOf(rack) {
  const name = (rack && (rack.name || rack.title)) || '';
  const order = [...Object.keys(RRG_BAR_MATCH), ...RRG_BAR_GROUPS.filter(g => !RRG_BAR_MATCH[g])];
  const g = order.find(gr => rrgBarGroupMatch(gr).test(name));
  return g ? rrgRackRangeSlug(g) : null;
}
function rrgBarRows(key) {
  const codes = RRG_BAR_RESULTS[key].split(' ');
  return RRG_BAR_GROUPS.map((group, i) => {
    const c = codes[i]; if (c === 'T') return null;                       // yet to be confirmed: unknown, no row
    const brand = RRG_BAR_BRANDS.find(b => group.toLowerCase().startsWith(b[0].toLowerCase()));
    const match = rrgBarGroupMatch(group);
    const row = { group, brand: brand[1], label: group.slice(brand[0].length).trim(), match, status: c === 'Y' ? 'yes' : c === 'N' ? 'no' : 'adapter', adapter: c === 'A1' ? 'square' : c === 'A2' ? 'slot21' : null };
    return row;
  }).filter(Boolean);
}
// ProRide 598: the Demo State switch drives two rows so one page shows every state and the double-rack case:
// the roof bars (WingBar Evo) and the ute tub system (Reconn-Deck; "Mixed" = fits the roof, not the tub).
const RRG_COMPAT_PRORIDE = { product: 'Thule ProRide 598', sheet: true, focusAdapter: 'square', mixedFocus: 'yes', rows: rrgBarRows('proride').map(r =>
  r.group === 'Thule WingBar Evo Aero Thru-Bars' ? { ...r, focus: true, mixed: 'yes', adapterKey: 'square' }
  : r.group === 'Rhino Rack Reconn-Deck Thru-Bars' ? { ...r, focus: true, mixed: 'no', adapterKey: 'slot21' } : r) };
// Scott's other two tabs: HighRoad = the Yakima HighRoad (Y8002139); "Race Dark" = the Cruz Race Black (C940-015),
// the closest live listing (to confirm with Scott). The WingBar Evo row follows Demo State, as on the ProRide.
const rrgBarSheet = (product, key) => ({ product, sheet: true, focusAdapter: 'square', mixedFocus: 'yes', rows: rrgBarRows(key).map(r =>
  r.group === 'Thule WingBar Evo Aero Thru-Bars' ? { ...r, focus: true, mixed: 'yes', adapterKey: 'square' } : r) });
const RRG_COMPAT_HIGHROAD = rrgBarSheet('Yakima HighRoad', 'highroad');
const RRG_COMPAT_RACEDARK = rrgBarSheet('Cruz Race Black', 'racedark');
const RRG_COMPAT_CRUZ = { ...RRG_COMPAT_MOTION_3L, product: 'CRUZ Easy 430', focusAdapter: 'square', mixedFocus: 'yes' };
const RRG_COMPAT_DATA = { T639700: RRG_COMPAT_MOTION_3L, T639701: RRG_COMPAT_MOTION_3L, 598002: RRG_COMPAT_PRORIDE, Y8002139: RRG_COMPAT_HIGHROAD, 'C940-015': RRG_COMPAT_RACEDARK, 'C940-349U': RRG_COMPAT_CRUZ,
  // The Bike Racks PLP's SKUs for the same products (the silver ProRide; the HighRoad without the Y prefix).
  598001: RRG_COMPAT_PRORIDE, 8002139: RRG_COMPAT_HIGHROAD };
// Demo State → "Compatibility data" (Roof Box PDP): unknown | compatible | notcompatible | adapter.
const RRG_COMPAT_DEMO_KEY = 'rrg-compat-demo';
function rrgCompatDemoState() {
  try { return localStorage.getItem(RRG_COMPAT_DEMO_KEY) || 'compatible'; } catch (e) { return 'compatible'; }
}
// The accessory's rows with results filled in ([] → none: no data, so nothing shows).
function rrgCompatRows(accessory) {
  const d = accessory && RRG_COMPAT_DATA[accessory.sku];
  const state = rrgCompatDemoState();
  if (!d || state === 'unknown') return null;
  return d.rows.map(r => {
    if (!r.focus) return r;
    const status = state === 'mixed' ? (r.mixed || d.mixedFocus) : { compatible: 'yes', notcompatible: 'no', adapter: 'adapter' }[state] || 'yes';
    return { ...r, status, adapter: status === 'adapter' ? (r.adapterKey || d.focusAdapter) : null };
  });
}
// { status: 'yes' | 'no' | 'adapter', adapter } for this accessory on that rack's bars, or null (not known).
function rrgCompatResult(accessory, rack) {
  if (!accessory || !rack) return null;
  const rows = rrgCompatRows(accessory) || [];
  // DEMO ONLY: a rack that matches no bar group (a platform, say) follows the Demo State switch via
  // the focus row, so every state can be seen with whatever's in the cart. Production: a rack with
  // no group is unknown, so nothing shows (platforms aren't covered yet).
  const row = rows.find(r => r.match.test(rack.name || '')) || rows.find(r => r.focus);
  return row ? { status: row.status, adapter: row.adapter ? RRG_COMPAT_ADAPTERS[row.adapter] : null, group: row.group } : null;
}
const RRG_PACKAGE_CATEGORY_LABEL = { rack: 'roof rack', 'roof-box': 'roof box', 'roof-bike': 'bike rack', 'rooftop-tent': 'rooftop tent', awning: 'awning', 'water-snow': 'carrier' };
const RRG_COMPAT_TIP = "Some roof racks and platforms don't suit some accessories because of the channel size or the way they mount. You can still order both. If you're not sure, contact us and we'll check your setup.";
const rrgIsRoofAccessory = item => { const c = rrgPackageCategory(item); return !!c && c !== 'rack'; };
// Only a definite "no" counts against a pair (unknown is still offered, as before).
function rrgPackageCompatible(accessory, rack) {
  const r = rrgCompatResult(accessory, rack);
  return !(r && r.status === 'no');
}
// The item's KNOWN compatibility with the other kind of product in the cart:
// [{ line, status, adapter, compatible }]. Empty when the item isn't a rack or roof accessory, there's
// nothing to compare it with, or the pair isn't in the data (unknown shows nothing).
function rrgPackageCompatInCart(item, cart = rrgCartGet()) {
  if (!rrgPackageOn()) return [];
  const cat = rrgPackageCategory(item);
  if (!cat) return [];
  const self = item.key || item.sku;
  const others = cart.lines.filter(l => l.key !== self && (cat === 'rack' ? rrgIsRoofAccessory(l) : rrgPackageCategory(l) === 'rack'));
  return others.map(l => {
    const res = cat === 'rack' ? rrgCompatResult(l, item) : rrgCompatResult(item, l);
    return res && { line: l, status: res.status, adapter: res.adapter, compatible: res.status !== 'no' };
  }).filter(Boolean);
}
const rrgAdapterLinkHTML = a => `<a href="${a.pdp}" target="_blank" rel="noopener">${rrgEsc(rrgShortName(a.name))}</a>`;
// Adapters the cart still needs (Brenton, 2026-11-24: adding a product that works "with an adapter"
// prompts for the adapter): [{ adapter, accessory, rack }], one per adapter not yet in the cart.
// ---- Adapters the cart still needs (Graham/Scott follow-up 2026-11-24, spec.md §34) ----
// An accessory is "mounted on" the racks the shopper chose (line.mount = [rack skus], set in the modal
// or the cart card). With exactly one rack in the cart that's assumed. The adapter quantity follows the
// accessory quantity (one per carrier: four ProRides need four adapters). Anything unresolved shows as
// a card in the cart and mini-cart (the second chance) after the modal.
function rrgMountRacks(acc, racks) {
  if (Array.isArray(acc.mount)) return racks.filter(r => acc.mount.includes(r.key));
  return null;          // null = not chosen yet (asked every time, one rack or many: 2026-11-26)
}
// { short: [{ adapter, required, have, shortfall, accessories, racks }], choose: [{ accessory, options }] }
function rrgAdapterTasks(cart = rrgCartGet()) {
  const none = { short: [], choose: [] };
  if (!rrgPackageOn()) return none;
  const racks = cart.lines.filter(l => rrgPackageCategory(l) === 'rack');
  const have = {};
  cart.lines.forEach(l => { have[l.key] = (have[l.key] || 0) + l.qty; });
  const req = {}, choose = [];
  const accs = cart.lines.filter(rrgIsRoofAccessory);
  // One rack in the cart: ask once from the rack's side, "which of these go on it?" (a row per accessory).
  // Several racks: ask per accessory, "which rack is it for?" (a row per rack). Same rows either way.
  if (racks.length === 1) {
    const options = accs.filter(a => !Array.isArray(a.mount)).map(acc => ({ acc, res: rrgCompatResult(acc, racks[0]) })).filter(o => o.res);
    if (options.some(o => o.res.status === 'adapter')) choose.push({ kind: 'rack', rack: racks[0], options });
  }
  accs.forEach(acc => {
    const mounted = rrgMountRacks(acc, racks);
    if (mounted === null) {
      if (racks.length === 1) return;
      const options = racks.map(rack => ({ rack, res: rrgCompatResult(acc, rack) })).filter(o => o.res);
      if (options.some(o => o.res.status === 'adapter')) choose.push({ accessory: acc, options });
      return;
    }
    mounted.forEach(rack => {
      const res = rrgCompatResult(acc, rack);
      if (!res || res.status !== 'adapter' || !res.adapter) return;
      const r = req[res.adapter.sku] || (req[res.adapter.sku] = { adapter: res.adapter, required: 0, accessories: [], racks: [] });
      r.required += acc.qty;
      if (!r.accessories.includes(acc)) r.accessories.push(acc);
      if (!r.racks.includes(rack)) r.racks.push(rack);
    });
  });
  const short = Object.values(req).map(r => ({ ...r, have: have[r.adapter.sku] || 0 }))
    .filter(r => r.have < r.required).map(r => ({ ...r, shortfall: r.required - r.have }));
  return { short, choose };
}
const rrgNeedNames = list => rrgListWords(list.map(l => `<b>${rrgEsc(rrgShortName(rrgLineName(l)))}</b>`), 'and');
const rrgNeedSentence = n => `The ${rrgNeedNames(n.accessories)} ${n.accessories.length > 1 ? 'fit' : 'fits'} the ${rrgNeedNames(n.racks)} with the <b>${rrgAdapterLinkHTML(n.adapter)}</b>.`;
const rrgAdapterTone = () => rrgAdapterAmber() ? 'unknown' : 'fits';
// Is the adapter already in the basket? Then the "adapter required" notes turn into a plain yes (Brenton
// 2026-11-25: the orange note on the line is no longer a warning once the adapter is in the cart).
const rrgAdapterInCart = (adapter, cart = rrgCartGet()) => !!adapter && cart.lines.some(l => l.key === adapter.sku);
// One adapter shortfall (the cart card, and a block in the modal).
function rrgShortageBodyHTML(n) {
  const q = n.required > 1 ? ` You need <b>${n.required}</b> (one per carrier) and have <b>${n.have}</b>.` : '';
  return `${rrgNeedSentence(n)}${q}`;
}
// One row of a choice: a tick box (adapter needed), a green ✓ with no box (already compatible, nothing to
// choose), or a disabled row (not compatible). Same look from the accessory's side and the rack's side.
const RRG_NOT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m8.5 8.5 7 7m0-7-7 7"/></svg>';
function rrgChooseRowHTML(groupKey, value, item, res, qty) {
  const name = rrgEsc(rrgShortName(rrgLineName(item))), img = `<img class="acr-img" src="${rrgEsc(item.image || '')}" alt="">`;
  if (res.status === 'yes') return `<div class="adapter-choose-row is-yes is-static"><span class="acr-tick" aria-hidden="true">${RRG_NOTICE_ICONS.fits}</span>${img}<span><b>${name}</b><span class="acr-note">Already compatible, no adapter needed</span></span></div>`;
  if (res.status === 'no') return `<div class="adapter-choose-row is-no is-static"><span class="acr-tick" aria-hidden="true">${RRG_NOT_ICON}</span>${img}<span><b>${name}</b><span class="acr-note">Not compatible</span></span></div>`;
  const note = `needs the ${rrgAdapterLinkHTML(res.adapter)} · ${rrgMoney(res.adapter.price)}${qty > 1 ? ` × ${qty}` : ''}`;
  return `<label class="adapter-choose-row is-${res.status}"><input type="checkbox" data-adapter-mount="${groupKey}" value="${rrgEsc(value)}" data-adapter-sku="${res.adapter ? rrgEsc(res.adapter.sku) : ''}" data-adapter-price="${res.adapter ? res.adapter.price : 0}" data-adapter-qty="${qty}"${res.status === 'no' ? ' disabled' : ''}>
      ${img}<span><b>${name}</b><span class="acr-note">${note}</span></span></label>`;
}
// "Which rack is it going on?" (a row per rack) or, from the rack's side, "which of these go on it?" (a row per
// accessory), plus "none of these". scope: 'card' | 'modal'.
function rrgChooseHTML(t, scope) {
  const isRack = t.kind === 'rack';
  const owner = isRack ? t.rack : t.accessory, key = rrgEsc(owner.key);
  const rows = t.options.map(o => isRack ? rrgChooseRowHTML(key, o.acc.key, o.acc, o.res, o.acc.qty) : rrgChooseRowHTML(key, o.rack.key, o.rack, o.res, owner.qty)).join('');
  const nm = `<b>${rrgEsc(rrgShortName(rrgLineName(owner)))}</b>`;
  const q = isRack ? (scope === 'modal' ? 'On the' : 'Which of these are going on the') + ` ${nm}${scope === 'modal' ? '' : '?'}`
    : `${scope === 'modal' ? 'For the' : 'Which rack is the'} ${nm}${owner.qty > 1 ? ` (× ${owner.qty})` : ''}${scope === 'modal' ? '' : ' going on?'}`;
  return `<div class="adapter-choose" data-adapter-choose="${key}"${isRack ? ' data-adapter-rack="1"' : ` data-adapter-qty="${owner.qty}"`}>
    <p class="adapter-choose-q">${q}</p>
    ${rows}
    <label class="adapter-choose-row is-none"><input type="checkbox" data-adapter-none="${key}"><span><b>None of these</b><span class="acr-note">${isRack ? 'none of these are going on this rack, no adapter needed' : 'not going on these racks, no adapter needed'}</span></span></label>
    ${scope === 'card' ? `<div class="actions"><button type="button" class="btn btn-outline btn-sm" data-adapter-apply disabled>Add adapter</button></div>` : ''}
  </div>`;
}
// The cart / mini-cart cards: one per unresolved choice, one per adapter shortfall.
function rrgAdapterNoticeHTML(cart = rrgCartGet()) {
  const t = rrgAdapterTasks(cart), tone = rrgAdapterTone();
  // Unresolved choices: one summary band + a button that opens the stepped pop-up (one step per accessory).
  const needAccs = [];
  t.choose.forEach(c => (c.kind === 'rack' ? c.options.filter(o => o.res.status === 'adapter').map(o => o.acc) : [c.accessory]).forEach(a => { if (!needAccs.includes(a)) needAccs.push(a); }));
  const chooseBand = needAccs.length ? rrgNoticeCardHTML(tone, needAccs.length > 1 ? 'Accessories in your cart need adapters' : 'An accessory in your cart needs an adapter',
    `<span class="adapter-notice-body">The ${rrgNeedNames(needAccs)} ${needAccs.length > 1 ? 'need' : 'needs'} an adapter to fit. Choose which rack ${needAccs.length > 1 ? 'each is' : 'it is'} going on.</span>
     <div class="actions"><button type="button" class="btn btn-outline btn-sm" data-adapter-open>Add ${needAccs.length > 1 ? 'adapters' : 'adapter'}</button></div>`, '', 'adapter-notice') : '';
  return chooseBand
    + t.short.map(n => rrgNoticeCardHTML(tone, n.have ? 'Add the missing adapters' : 'Add the adapter',
      `<span class="adapter-notice-body">${rrgShortageBodyHTML(n)}</span>
       <div class="actions"><button type="button" class="btn btn-outline btn-sm" data-add-adapter="${rrgEsc(n.adapter.sku)}" data-qty="${n.shortfall}">Add ${n.shortfall > 1 ? n.shortfall + ' adapters' : 'adapter'} · ${rrgMoney(n.adapter.price * n.shortfall)}</button></div>`,
      '', 'adapter-notice')).join('');
}
const rrgAdapterBySku = sku => Object.values(RRG_COMPAT_ADAPTERS).find(x => x.sku === sku);
// Add qty of an adapter (or raise its line to at least qty), without opening the cart drawer.
function rrgCartEnsureQty(item, qty) {
  const cart = rrgCartGet(), key = item.sku || item.name;
  const line = cart.lines.find(l => l.key === key);
  if (line) line.qty = Math.max(line.qty, qty); else cart.lines.push({ ...item, key, qty });
  rrgCartSave(cart);
}
// Record the shopper's rack choices from every [data-adapter-choose] in scope, then top up the adapters.
// Returns nothing; the cart-change event redraws the drawer / cart page.
function rrgAdapterApply(scope) {
  const cart = rrgCartGet();
  scope.querySelectorAll('[data-adapter-choose]').forEach(box => {
    if (box.dataset.adapterRack) {        // from the rack's side: every accessory in the box gets an answer
      const none = box.querySelector('[data-adapter-none]:checked'), ticked = [...box.querySelectorAll('[data-adapter-mount]:checked')].map(i => i.value);
      rrgAdapterTasks(cart).choose.filter(c => c.kind === 'rack' && c.rack.key === box.dataset.adapterChoose).forEach(c => c.options.forEach(o => {
        const l = cart.lines.find(x => x.key === o.acc.key);
        if (l) l.mount = !none && (ticked.includes(l.key) || o.res.status === 'yes') ? [box.dataset.adapterChoose] : [];
      }));
      return;
    }
    const line = cart.lines.find(l => l.key === box.dataset.adapterChoose);
    if (!line) return;
    line.mount = box.querySelector('[data-adapter-none]:checked') ? [] : [...box.querySelectorAll('[data-adapter-mount]:checked')].map(i => i.value);
  });
  rrgCartSave(cart);
  rrgAdapterTasks().short.forEach(n => rrgCartEnsureQty(n.adapter, n.have + n.shortfall));
}
// Ticks: "None of these" excludes the racks (and back); the button follows the ticked adapters' total.
function rrgAdapterTickChanged(box) {
  const none = box.querySelector('[data-adapter-none]'), racks = [...box.querySelectorAll('[data-adapter-mount]')];
  racks.forEach(i => { if (i.checked && none && none.checked && document.activeElement !== none) none.checked = false; });
  const scope = box.closest('.adapter-modal, .adapter-notice');
  const all = [...scope.querySelectorAll('[data-adapter-choose]')];
  const total = all.reduce((t, b) => t + [...b.querySelectorAll('[data-adapter-mount]:checked')].reduce((n, i) => n + (+i.dataset.adapterPrice || 0) * (+(i.dataset.adapterQty || b.dataset.adapterQty) || 1), 0), 0);
  const anyTick = all.some(b => b.querySelector('[data-adapter-mount]:checked, [data-adapter-none]:checked'));
  const btn = scope.querySelector('[data-adapter-apply], [data-adapter-modal-yes]');
  if (btn) {
    btn.disabled = !anyTick;
    if (btn.hasAttribute('data-adapter-modal-yes')) btn.dataset.base = btn.dataset.base || btn.textContent;
    const base = btn.dataset.base || 'Add adapter';
    btn.textContent = total > 0 ? `Add adapter${all.some(b => b.querySelectorAll('[data-adapter-mount]:checked').length > 1) ? 's' : ''} · ${rrgMoney(total)}` : (anyTick ? 'Continue' : base);
  }
}

// ---- The adapter modal (centre of screen, like the vehicle crossover) ----
// Opens when Add to Cart puts something in the cart that has an unresolved adapter need involving it
// (the accessory, or a rack it could go on), BEFORE the cart drawer. Yes adds the adapters and opens the
// cart drawer; No thanks opens the cart drawer, which keeps the cards as a second chance.
function rrgAdapterTasksFor(key, cart = rrgCartGet()) {
  const t = rrgAdapterTasks(cart);
  return {
    choose: t.choose.filter(c => c.kind === 'rack' ? (c.rack.key === key || c.options.some(o => o.acc.key === key)) : (c.accessory.key === key || c.options.some(o => o.rack.key === key))),
    short: t.short.filter(n => n.accessories.some(a => a.key === key) || n.racks.some(r => r.key === key)),
    // The item just added doesn't fit things already in the cart: a warning, nothing to choose.
    warn: (() => { const item = cart.lines.find(l => l.key === key); if (!item) return null;
      const lines = rrgPackageCompatInCart(item, cart).filter(r => r.status === 'no').map(r => r.line);
      return lines.length ? { item, lines } : null; })()
  };
}
function rrgAdapterModalHTML(t, step) {
  const warnOnly = !!t.warn && !t.choose.length && !t.short.length;
  // Not compatible (Tim 2026-12-01): a "please note", not a warning, with two ways on: carry on (it's for another
  // rack / accessory) or see the ones that do fit (the filtered PLP, rrgCompatShopLink).
  const isRack = t.warn && rrgPackageCategory(t.warn.item) === 'rack';
  const shop = t.warn && rrgCompatShopLink(t.warn.item, t.warn.lines[0]);
  const title = warnOnly ? 'Please note: these may not fit together' : t.choose.length ? (t.choose[0].kind === 'rack' ? 'Which accessories are going on it?' : 'Which rack is it going on?') : (t.short.length > 1 ? 'Add the adapters?' : 'Add the adapter?');
  const card = n => `<div class="adapter-step-card${rrgAdapterAmber() ? ' is-amber' : ''}"><img src="${n.adapter.image}" alt="">
    <div><span class="cart-line-brand">${rrgEsc(n.adapter.brand)}</span><a class="cart-line-name" href="${n.adapter.pdp}" target="_blank" rel="noopener">${rrgEsc(n.adapter.name)}</a>
    <strong>${rrgMoney(n.adapter.price)}</strong>${n.adapter.wasPrice ? ` <s>${rrgMoney(n.adapter.wasPrice)}</s>` : ''}${n.shortfall > 1 ? ` <span class="am-qty">× ${n.shortfall}</span>` : ''}</div></div>`;
  return `<div class="adapter-modal-backdrop" id="adapterModal"><div class="adapter-modal${t.choose.length === 1 ? ' is-single' : ''}${warnOnly ? ' is-warn' : ''}" role="dialog" aria-modal="true" aria-labelledby="amTitle">
    ${step ? `<p class="am-step">Step ${step.i + 1} of ${step.n}</p>` : ''}
    <h2 id="amTitle">${title}</h2>
    <p class="am-lead">${warnOnly ? "You can still order both. If you're not sure, contact us and we'll check your setup." : "Without the right adapter it won't fit. Choose now and we'll add it to your order."}</p>
    ${t.warn ? `<div class="adapter-choose adapter-warn"><p class="adapter-choose-q">${rrgPackageCategory(t.warn.item) === 'rack' ? 'This rack is not compatible with the following accessories in your cart:' : 'This accessory is not compatible with the following racks in your cart:'}</p>${t.warn.lines.map(l => rrgChooseRowHTML('', l.key, l, { status: 'no' }, 1)).join('')}</div>` : ''}
    ${t.choose.map(c => rrgChooseHTML(c, 'modal')).join('')}
    ${t.short.map(n => `<p class="adapter-step-p">${rrgShortageBodyHTML(n)}</p>${card(n)}`).join('')}
    <div class="adapter-modal-actions">
      ${warnOnly ? `<button type="button" class="btn btn-cta btn-block" data-adapter-modal-no>${isRack ? "Got it, they're going on a different rack" : "Got it, I'm using a different rack"}</button>
      ${shop ? `<a class="btn btn-outline btn-block" href="${shop.href}">${shop.label}</a>` : ''}` : `<button type="button" class="btn btn-cta btn-block" data-adapter-modal-yes${t.choose.length ? ' disabled' : ''}>${t.short.length && !t.choose.length ? (t.short.length > 1 ? 'Yes, add the adapters' : 'Yes, add the adapter') : 'Add adapter'}</button>
      <button type="button" class="btn btn-outline btn-block" ${step && step.i < step.n - 1 ? 'data-adapter-modal-skip>Skip this one' : 'data-adapter-modal-no>No thanks, continue'}</button>`}
    </div></div></div>`;
}
function rrgCloseAdapterModal() { document.getElementById('adapterModal')?.remove(); }
// The pop-up runs as a flow: with several choices it steps through them, one accessory (or rack) per page.
// "Add adapter" applies that page's answer straight away and moves on; no confirm page at the end.
let rrgAdapterFlow = null;
const rrgChooseOwner = c => c.kind === 'rack' ? 'r:' + c.rack.key : 'a:' + c.accessory.key;
function rrgOpenAdapterModal(t, opts = {}) {
  rrgAdapterFlow = { t, owners: t.choose.map(rrgChooseOwner), i: 0, openCart: opts.openCart !== false };
  rrgAdapterShowStep();
}
function rrgAdapterShowStep() {
  const f = rrgAdapterFlow; if (!f) return;
  rrgCloseAdapterModal();
  let t = f.t, step = null;
  if (f.owners.length > 1) {
    const cur = rrgAdapterTasks().choose;
    let c = null;
    while (f.i < f.owners.length && !(c = cur.find(x => rrgChooseOwner(x) === f.owners[f.i]))) f.i++;
    if (!c) { rrgAdapterFinish(); return; }
    t = { choose: [c], short: [], warn: f.i === 0 ? f.t.warn : null };
    step = { i: f.i, n: f.owners.length };
  }
  document.body.insertAdjacentHTML('beforeend', rrgAdapterModalHTML(t, step));
  const m = document.getElementById('adapterModal');
  // The usual single-rack case needs no choice: the primary button is live straight away.
  (m.querySelector('[data-adapter-modal-yes]') || m.querySelector('[data-adapter-modal-no]')).focus({ preventScroll: true });
}
function rrgAdapterFinish() {
  const open = rrgAdapterFlow && rrgAdapterFlow.openCart;
  rrgAdapterFlow = null; rrgCloseAdapterModal();
  if (open) rrgOpenMiniCart(true);
}
document.addEventListener('click', e => {
  const add = e.target.closest('[data-add-adapter]');
  if (add) {                                              // a shortfall card: top up to the qty needed
    const a = rrgAdapterBySku(add.dataset.addAdapter);
    if (a) { const cur = (rrgCartGet().lines.find(l => l.key === a.sku) || {}).qty || 0; rrgCartEnsureQty(a, cur + (+add.dataset.qty || 1)); }
    return;
  }
  if (e.target.closest('[data-adapter-open]')) {         // the cart / drawer band: step through the choices
    const t = rrgAdapterTasks();
    if (t.choose.length) rrgOpenAdapterModal({ choose: t.choose, short: [], warn: null }, { openCart: false });
    return;
  }
  const apply = e.target.closest('[data-adapter-apply]');
  if (apply) { rrgAdapterApply(apply.closest('.adapter-notice')); return; }
  if (e.target.closest('[data-adapter-modal-yes]')) {
    rrgAdapterApply(document.getElementById('adapterModal'));
    if (rrgAdapterFlow && rrgAdapterFlow.owners.length > 1) { rrgAdapterFlow.i++; rrgAdapterShowStep(); } else rrgAdapterFinish();
    return;
  }
  if (e.target.closest('[data-adapter-modal-skip]')) { if (rrgAdapterFlow) { rrgAdapterFlow.i++; rrgAdapterShowStep(); } return; }
  if (e.target.closest('[data-adapter-modal-no]') || e.target.id === 'adapterModal') rrgAdapterFinish();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-adapter-none]') && t.checked) t.closest('[data-adapter-choose]').querySelectorAll('[data-adapter-mount]').forEach(i => { i.checked = false; });
  if (t.matches('[data-adapter-mount], [data-adapter-none]')) rrgAdapterTickChanged(t.closest('[data-adapter-choose]'));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('adapterModal')) rrgAdapterFinish(); });
// Chip on a drawer suggestion: only when the pair is a known yes (or yes with an adapter).
function rrgCompatChipHTML(accessory, rack) {
  const r = rrgCompatResult(accessory, rack);
  return !r || r.status === 'no' ? '' : r.status === 'adapter'
    ? `<span class="chip chip-adapter${rrgAdapterAmber() ? ' is-amber' : ''}">${rrgAdapterAmber() ? '' : '✓ '}Adapter required</span>` : '<span class="chip chip-fits">✓ Compatible</span>';
}
// More than one rack / accessory in the cart to compare against (Graham, 2026-11-24): one card, a row
// per item, the worst result sets the colour and label. Never hides a "not compatible" behind a yes.
// cat: the page's own category ('rack' on a rack page). Labels name which side needs the adapter (2026-11-25).
function rrgCompatCombinedHTML(results, cat) {
  const cart = rrgCartGet();
  results = results.map(r => r.status === 'adapter' && rrgAdapterInCart(r.adapter, cart) ? { ...r, status: 'adapter-in-cart' } : r);
  const has = s => results.some(r => r.status === s);
  const adapters = new Set(results.filter(r => r.status === 'adapter').map(r => r.adapter.sku)).size;
  const need = cat === 'rack' ? (adapters > 1 ? 'Accessories compatible with adapters' : 'Accessory compatible with an adapter') : (adapters > 1 ? 'Rack adapters required' : 'Rack adapter required');
  const allNo = results.every(r => r.status === 'no');
  const label = has('no') ? (allNo ? (cat === 'rack' ? 'This rack is not compatible with the accessories in your cart' : 'This accessory is not compatible with the racks in your cart') : 'Heads up: not everything is compatible') : has('adapter') ? need : 'Compatible';
  const state = has('no') ? (allNo ? 'no_fit' : 'unknown') : has('adapter') ? (rrgAdapterAmber() ? 'unknown' : 'fits') : 'fits';
  const rows = results.map(({ line, status, adapter }) => {
    const name = `<b>${rrgEsc(rrgShortName(rrgLineName(line)))}</b>`;
    if (status === 'no') return `<li class="is-no">${name}: not compatible</li>`;
    if (status === 'adapter-in-cart') return `<li class="is-yes">${name}: compatible with the ${rrgAdapterLinkHTML(adapter)} in your cart</li>`;
    if (status === 'adapter') return `<li class="${rrgAdapterAmber() ? 'is-adapter-amber' : 'is-yes'}">${name}: compatible with the ${rrgAdapterLinkHTML(adapter)}</li>`;
    return `<li class="is-yes">${name}: compatible</li>`;
  }).join('');
  return rrgNoticeCardHTML(state, label, `<ul class="compat-multi">${rows}</ul>`, RRG_COMPAT_TIP, 'cart-conflict-banner');
}
// Product names run long ("… for Toyota Hilux N80 (2015–2026), Bare Roof"): the message names
// the product up to its vehicle/SKU suffix.
const rrgShortName = name => String(name || '').split(/ — | - | for /)[0].trim();
const rrgInfoTipHTML = text => `<span class="rrg-info-tip" tabindex="0" role="img" aria-label="${rrgEsc(text)}" data-tooltip="${rrgEsc(text)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/></svg></span>`;
// One message per matching cart line. 'banner' = the PDP banner above Add to Cart (shared.js
// applyCartConflict); 'line' = the small note on a cart line (rrgCartLineHTML).
function rrgPackageCompatHTML(item, mode = 'banner', cart = rrgCartGet()) {
  const cat = rrgPackageCategory(item);
  const results = rrgPackageCompatInCart(item, cart);
  if (mode === 'banner' && results.length > 1) return rrgCompatCombinedHTML(results, cat);
  return results.map(({ line, compatible, status, adapter }) => {
    const swap = RRG_PACKAGE_CATEGORY_LABEL[cat === 'rack' ? rrgPackageCategory(line) : 'rack'];
    if (mode === 'banner') {
      const name = `<b>${rrgEsc(rrgShortName(rrgLineName(line)))}</b>`;
      if (status === 'adapter' && rrgAdapterInCart(adapter, cart)) return rrgNoticeCardHTML('fits', 'Compatible',
        `Works with the ${name} in your cart with the ${rrgAdapterLinkHTML(adapter)} in your cart.`, RRG_COMPAT_TIP, 'cart-conflict-banner');
      if (status === 'adapter') return rrgNoticeCardHTML(rrgAdapterAmber() ? 'unknown' : 'fits', cat === 'rack' ? 'Accessory compatible with an adapter' : 'Rack adapter required',
        `Works with the ${name} in your cart when fitted with the ${rrgAdapterLinkHTML(adapter)}.`, RRG_COMPAT_TIP, 'cart-conflict-banner');
      return rrgNoticeCardHTML(compatible ? 'fits' : 'no_fit', compatible ? 'Compatible' : `This ${cat === 'rack' ? 'rack' : 'accessory'} is not compatible with the ${cat === 'rack' ? 'accessory' : 'rack'} in your cart`,
        compatible ? `Works with the ${name} in your cart.` : (shop => `Not compatible with the ${name} in your cart. ${shop ? `<a href="${shop.href}">${shop.label}</a>` : `Choose a different ${swap}`}, or contact us and we'll help.`)(rrgCompatShopLink(item, line)),
        RRG_COMPAT_TIP, 'cart-conflict-banner');
    }
    const name = `<strong>${rrgEsc(rrgShortName(rrgLineName(line)))}</strong>`;
    const have = status === 'adapter' && rrgAdapterInCart(adapter, cart);
    const msg = have ? `✓ Fits the ${name} in your cart with the ${rrgAdapterLinkHTML(adapter)} in your cart`
      : status === 'adapter' ? `${rrgAdapterAmber() ? '' : '✓ '}${cat === 'rack' ? 'Compatible with an adapter' : 'Rack adapter required'} for the ${name} in your cart: ${rrgAdapterLinkHTML(adapter)}`
      : compatible ? `✓ Compatible with the ${name} in your cart` : `Heads up: not compatible with the ${name} in your cart.`;
    return `<div class="cart-line-compat ${compatible && (have || !(status === 'adapter' && rrgAdapterAmber())) ? 'is-ok' : status === 'no' ? 'is-no' : 'is-warn'}"><span>${msg}</span>${rrgInfoTipHTML(RRG_COMPAT_TIP)}</div>`;
  }).join('');
}
// Decision-panel notice in the PDP's fitment-card style (Brenton, 2026-10-06: the compatibility
// note should match the "Fits your vehicle" message, not a tinted box) — it reuses the .fitment
// classes: white card, 3px state-colour left edge, state-coloured icon + uppercase label, grey
// body. state: 'fits' (green) | 'unknown' (amber) | 'deal' (--rrg-deal, the Package Deal tag) |
// 'deal-applied' (the same Package Deal card with a ✓ icon: applied / in your cart).
// Names in the body use <b>: .fitment strong is the label style.
const RRG_NOTICE_ICONS = {
  fits: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m7.5 12.5 3 3 6-6.5"/></svg>',
  no_fit: null,
  unknown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>'
};
function rrgNoticeCardHTML(state, label, body, tip, extraClass = '') {
  const icon = RRG_NOTICE_ICONS[state === 'deal-applied' ? 'fits' : state === 'no_fit' ? 'unknown' : state] || (typeof RRG_PACKAGE_ICON !== 'undefined' ? RRG_PACKAGE_ICON : '');
  return `<div class="fitment ${state === 'deal-applied' ? 'deal' : state} rrg-notice ${extraClass}">
    <span class="dot">${icon}</span>
    <div class="rrg-notice-text"><strong>${label}${tip ? ' ' + rrgInfoTipHTML(tip) : ''}</strong>${body}</div>
  </div>`;
}

function rrgCartAdd(item, { open = true } = {}) {
  const cart = rrgCartGet();
  const key = item.sku || item.name;
  const line = cart.lines.find(l => l.key === key);
  if (line) line.qty += 1;
  else cart.lines.push({ ...item, key, qty: 1 });
  rrgCartSave(cart);
  if (!open) return;
  // The drawer's "focus" layout leads with what was just added (a set: its group).
  try { sessionStorage.setItem('rrgLastAdded', item.groupId || key); } catch (e) {}
  // A product with an unresolved adapter need opens the adapter modal first, then the cart drawer.
  const t = rrgAdapterTasksFor(key);
  if (t.choose.length || t.short.length || t.warn) rrgOpenAdapterModal(t); else rrgOpenMiniCart(true);
}
function rrgCartSetQty(key, qty) {
  const cart = rrgCartGet();
  cart.lines = cart.lines.map(l => l.key === key ? { ...l, qty } : l).filter(l => l.qty > 0);
  rrgCartSave(cart);
}
function rrgCartLoadPreset(name) {
  rrgCartSave({ lines: (RRG_DEMO_CARTS[name] || []).map(k => { const it = RRG_DEMO_CART_ITEMS[k]; return { ...it, key: it.groupId ? it.groupId + ':' + it.sku : it.sku, qty: it.perSet || 1 }; }) });
}
function rrgCartPresetName(cart = rrgCartGet()) {
  const keys = cart.lines.map(l => l.key).sort().join();
  const hit = Object.entries(RRG_DEMO_CARTS).find(([, items]) => items.map(k => { const it = RRG_DEMO_CART_ITEMS[k]; return it.groupId ? it.groupId + ':' + it.sku : it.sku; }).sort().join() === keys && cart.lines.every(l => l.qty === (l.perSet || 1)));
  return hit ? hit[0] : 'custom';
}

// Totals. method: 'collect' (free) | a delivery key | null (not chosen yet). Prices include tax.
// fullSubtotal is before savings (every line at its was-price): the cart, checkout and order
// confirmation summaries show it as Subtotal, so Subtotal − You're saving + delivery = Total adds up
// on the page (2026-10-02, Brenton — it showed the already-discounted subtotal, then subtracted the
// saving again, so the Total looked wrong). `subtotal` stays the amount payable (mini-cart, BNPL).
function rrgCartTotals(cart = rrgCartGet(), method = null) {
  const rc = rrgRegionCheckout();
  const lines = cart.lines.reduce((n, l) => n + l.price * l.qty, 0);
  const was = cart.lines.reduce((n, l) => n + (l.wasPrice || l.price) * l.qty, 0);
  // Package Deal (spec.md §19 phase 5): taken off the amount payable, shown as its own summary
  // line after the sale savings, so Subtotal − savings − Package Deal + delivery = Total adds up.
  // packagePotential = what adding a rack would save (shown, not counted).
  const deal = rrgPackageDeal(cart);
  const packageDiscount = Math.round(deal.discount * 100) / 100;
  const subtotal = lines - packageDiscount;
  const opt = method && method !== 'collect' ? rrgDeliveryOption(method, cart) : null;
  const delivery = method === 'collect' ? 0 : opt ? opt.price : null;
  const total = subtotal + (delivery || 0);
  return { count: rrgCartCount(cart), subtotal, fullSubtotal: Math.max(was, lines), savings: Math.max(0, was - lines), delivery, total, tax: total * rc.taxFraction, taxName: rc.taxName,
    packageDiscount, packagePotential: deal.potential, packageHasRack: deal.hasRack };
}
// Summary rows for the Package Deal (cart, checkout, order confirmation — after the savings row):
// the applied discount, or the potential one (greyed, not in the total). paid = confirmation wording.
function rrgPackageTotalsRowHTML(t, { paid = false } = {}) {
  if (t.packageDiscount > 0) return `<div class="cart-totals-package"><dt>${RRG_PACKAGE_DEAL.name}${paid ? ' saving' : ''}</dt><dd>−${rrgMoney(t.packageDiscount)}</dd></div>`;
  if (!paid && t.packagePotential > 0) return `<div class="cart-totals-package is-potential"><dt>${RRG_PACKAGE_DEAL.name} available<small>Add a roof rack to this order</small></dt><dd>save ${rrgMoney(t.packagePotential)}</dd></div>`;
  return '';
}
// The cart-level Package Deal card (cart page above the lines; mini-cart under the lines), in the
// PDP fitment-card style. Three states (Brenton, 2026-10-07: the cart drawer needs a CTA both ways):
//   applied     rack + accessory: green, what's being saved
//   accessory   no rack yet: red, "Choose a rack" opens the drawer at the rack list for it
//   rack        no accessory yet: red, "Add an accessory" opens the drawer at suggested accessories
function rrgPackageCartNoticeHTML(cart = rrgCartGet()) {
  const deal = rrgPackageDeal(cart);
  const btn = (label, step, item) => `<div class="actions"><button type="button" class="btn btn-outline-deal btn-sm" data-package-open data-package-step="${step}" data-package-item="${rrgEsc(JSON.stringify(item))}">${label}</button></div>`;
  if (!deal.accessories.length) {
    if (!deal.racks.length) return '';
    return rrgNoticeCardHTML('deal', RRG_PACKAGE_DEAL.name,
      `<span class="adapter-notice-body">Add a roof-mounted accessory to this order and save a further <b>${rrgPackageRateRange()}</b> on it. That covers ${rrgPackageQualifyingShort()}.</span>${btn('Add an accessory', 'accessories', deal.racks[0])}`, '', 'pkg-cart-notice');
  }
  const acc = deal.accessories.find(a => !deal.matched.includes(a)) || deal.accessories[0];
  const label = deal.active ? rrgPackageLinesLabel(deal.matched) : RRG_PACKAGE_CATEGORY_LABEL[rrgPackageCategory(acc)];
  return deal.active
    ? rrgNoticeCardHTML('deal-applied', `${RRG_PACKAGE_DEAL.name} applied`, `You're saving <b>${rrgMoney(deal.discount)}</b> on your ${label} because there's a roof rack in this order.`, '', 'pkg-cart-notice')
    : rrgNoticeCardHTML('deal', RRG_PACKAGE_DEAL.name, `<span class="adapter-notice-body">Add any roof rack to this order and save <b>${rrgMoney(deal.potential)}</b> on your ${label}.</span>${btn('Choose a rack', 'racks', acc)}`, '', 'pkg-cart-notice');
}
const rrgMoney = n => fmtAud(Math.round(n * 100) / 100);
const rrgPath = rel => rel === '#' ? '#' : RRG_PROTO + rel;
const rrgEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Header cart count (main + sticky header), from the cart.
function rrgCartSyncBadges() {
  const n = rrgCartCount();
  document.querySelectorAll('.cart-badge').forEach(el => { el.textContent = String(n); });
}

// ---- Shared line markup (mini-cart, cart page, order summaries) ----
// deal / paid: the order's Package Deal (default: the live cart's) and past-tense wording, for the
// order confirmation, whose lines aren't in the live cart any more.
// One part of a kit / bundle (a single-SKU product made of several items): thumbnail, name + SKU, quantity.
// Old string parts ('1× Name (SKU)') still draw, without a thumbnail.
function rrgPartRowHTML(p) {
  if (typeof p === 'string') { const m = /^(\d+)×\s*(.*)$/.exec(p); p = { qty: m ? +m[1] : 1, name: m ? m[2] : p }; }
  return `<li>${p.image ? `<img src="${rrgEsc(p.image)}" alt="" loading="lazy">` : '<span></span>'}<span class="cgi-name">${rrgEsc(p.name)}${p.sku ? `<span class="cgi-sku">SKU ${rrgEsc(p.sku)}</span>` : ''}</span><span class="cgi-qty">× ${p.qty}</span></li>`;
}
// Vehicle-specific products come with the Standard Rack Guarantee (DIY): free, added to the cart as its own line
// on the live site (Brenton, 2026-11-26), so here it's the last row of the set's list, with the Gold upgrade.
// The Rack Guarantee pop-up: the Upgrade to Gold link, the (i) next to it and "Learn more" all open it (live site copy).
function rrgGuaranteeModalHTML() {
  return `<div class="adapter-modal-backdrop" id="guaranteeModal"><div class="adapter-modal guarantee-modal" role="dialog" aria-modal="true" aria-labelledby="gmTitle">
    <button type="button" class="gm-close" data-guarantee-close aria-label="Close">×</button>
    <h2 id="gmTitle">Standard Rack Guarantee – Fit Confidence, Always Free</h2>
    <p>Our Standard Rack Guarantee comes automatically with every roof rack purchase. It ensures your rack fits your vehicle and performs as it should — giving you the confidence that your setup is right from day one.</p>
    <h3>Gold Rack Guarantee – Book Fitting, Get Total Confidence</h3>
    <p>When you book your roof racks to be professionally fitted at Roof Racks Galore, you're automatically covered by our Gold Rack Guarantee — the most comprehensive protection for your gear and your journey.</p>
    <h4>Your fitting charge includes:</h4>
    <h5>Professional Installation</h5>
    <p>Enjoy complete confidence with a professional fit by our experienced Fit Technicians. With 37 stores nationwide, we ensure your setup is correct, secure, and safe for the long haul — whether you're carrying bikes, boxes, awnings, or kayaks.</p>
    <h5>Rack Check – Yearly Peace of Mind</h5>
    <p>We don't just fit it and forget it. With the Gold Rack Guarantee, you'll receive:</p>
    <ul><li>A full safety check at time of install</li><li>Annual Rack Health Checks in Year 2 and Year 3</li></ul>
    <p>So you can travel with peace of mind, year after year.</p>
    <h5>Key Cover – 3 Years of Nationwide Support</h5>
    <p>Lost your rack keys on the road? No problem. Your Gold Guarantee includes Key Cover for 3 years, with up to 2 replacement keys per year. With stores across Australia, help is never far away.</p>
    <h5>Free Basic Accessory Fitting</h5>
    <p>When your racks are fitted by us, we'll also fit your eligible accessories for free — giving you the reassurance that everything is compatible and fitted safely, no matter the brand.</p>
    <p>Eligible accessories include:</p>
    <ul><li>Roof boxes</li><li>Roof-mounted bike racks *</li><li>Cargo baskets *</li><li>Kayak carriers</li><li>Fishing rod holders</li><li>Ski carriers</li><li>Platform accessories (eye bolts, load stops, shovel holders, jerry can holders)</li></ul>
    <p class="gm-note">* Please note: Rooftop tents, Awnings, ladder slide systems, and other technical accessories are excluded. All items must be on the same invoice and fitted at the same time as the roof racks.</p>
    <h5>90-Day Exchanges and Hassle-Free Returns</h5>
    <p>Not quite right? Changed your mind? With the Gold Rack Guarantee, you're covered for up to 90 days to exchange your racks if they're not the perfect fit for your needs. Returns are simple and supported at any of our locations nationwide.</p>
    <p class="gm-note">Note: Fitting charges apply and will be confirmed in-store before installation.</p>
    <a class="btn btn-cta btn-block" href="${rrgPath('installation/index.html')}">Book a fitting</a>
  </div></div>`;
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-guarantee-open]')) { document.getElementById('guaranteeModal')?.remove(); document.body.insertAdjacentHTML('beforeend', rrgGuaranteeModalHTML()); return; }
  if (e.target.closest('[data-guarantee-close]') || e.target.id === 'guaranteeModal') document.getElementById('guaranteeModal')?.remove();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.getElementById('guaranteeModal')?.remove(); });
const rrgGuaranteeGold = () => { try { return rrgCartGet().guarantee === 'gold'; } catch (e) { return false; } };
function rrgGuaranteeRowHTML(url, editable = true) {
  const img = rrgPath('_shared/fitgaurantee.svg'), info = '<button type="button" class="cgi-info" data-guarantee-open aria-label="About the Standard and Gold Rack Guarantee">i</button>';
  if (rrgGuaranteeGold()) return `<li class="cgi-guarantee is-gold"><img src="${img}" alt="">
    <span class="cgi-name">Gold Rack Guarantee<span class="cgi-sku">Expert fitting, a satisfaction guarantee and more. This is a paid upgrade: our team will contact you to discuss installation costs. <button type="button" class="link-btn" data-guarantee-open>Learn more</button></span>
      ${editable ? `<span class="cgi-gact"><button type="button" class="btn btn-outline btn-sm" data-guarantee-set="standard">Revert to Standard</button>${info}</span>` : ''}</span><span class="cgi-free is-quote">Quoted</span></li>`;
  return `<li class="cgi-guarantee"><img class="is-standard" src="${img}" alt="">
    <span class="cgi-name">Standard Rack Guarantee (DIY)<span class="cgi-sku">Included free with this rack. Covers rack compatibility.</span>
      ${editable ? `<span class="cgi-gact"><button type="button" class="btn btn-sm btn-gold" data-guarantee-set="gold">Upgrade to Gold</button>${info}</span>` : ''}</span><span class="cgi-free">Free</span></li>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-guarantee-set]');
  if (!b) return;
  const cart = rrgCartGet();
  if (b.dataset.guaranteeSet === 'gold') cart.guarantee = 'gold'; else delete cart.guarantee;
  rrgCartSave(cart);
});
function rrgCartLineHTML(line, { editable = true, compact = false, deal = rrgPackageDeal(), paid = false, stockFn = null } = {}) {
  const vehicle = typeof rrgVehicle === 'function' ? rrgVehicle() : null;
  const fit = line.fitsVehicle
    ? (vehicle && typeof rrgVehicleGet === 'function' && rrgVehicleGet() === line.fitsVehicle
      ? `<span class="cart-line-fit fits">✓ Fits your ${vehicle.label}</span>`
      : `<span class="cart-line-fit check">Check fit: made for the ${RRG_VEHICLES[line.fitsVehicle].label}</span>`)
    : '';
  return `
    <li class="cart-line${compact ? ' is-compact' : ''}" data-cart-key="${rrgEsc(line.key)}">
      <a class="cart-line-img" href="${rrgPath(line.url || '#')}"><img src="${line.image}" alt="" loading="lazy"></a>
      <div class="cart-line-info">
        <span class="cart-line-brand">${rrgEsc(line.brand || '')}</span>
        <a class="cart-line-name" href="${rrgPath(line.url || '#')}">${rrgEsc(line.name)}</a>
        ${line.variant ? `<span class="cart-line-meta">${rrgEsc(line.variant)}</span>` : ''}
        ${line.parts ? `<span class="cart-group-tag">Product set · ${line.parts.length} items</span><ul class="cart-group-items" aria-label="Included in this set">${line.parts.map(rrgPartRowHTML).join('')}${line.fitsVehicle ? rrgGuaranteeRowHTML(line.url, editable) : ''}</ul>` : ''}
        ${fit}
        ${stockFn ? stockFn(line) : '' /* the cart page's stock line, above any stock warning */}
        ${rrgCartLineStockNoteHTML(line, !!stockFn)}
        ${rrgIsRoofAccessory(line) ? rrgPackageCompatHTML(line, 'line') : '' /* Package Deal compatibility — on the accessory's line only, so each pairing shows once */}
        ${compact ? '' : `<span class="cart-line-meta">SKU ${rrgEsc(line.sku || '')}</span>`}
        ${editable ? `
          <div class="cart-line-controls">
            <div class="qty-stepper" role="group" aria-label="Quantity">
              <button type="button" data-cart-qty="-1" aria-label="Decrease quantity">−</button>
              <span aria-live="polite">${line.qty}</span>
              <button type="button" data-cart-qty="1" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="cart-line-remove" data-cart-remove>Remove</button>
          </div>` : `<span class="cart-line-meta">Qty ${line.qty}</span>`}
      </div>
      ${rrgPackageLineHTML(line, deal, paid) || `
      <div class="cart-line-price">
        <strong>${rrgMoney(line.price * line.qty)}</strong>
        ${line.wasPrice && line.wasPrice > line.price ? `<s>${rrgMoney(line.wasPrice * line.qty)}</s>` : ''}
      </div>`}
    </li>`;
}
// ---- Group products (Graham 2026-11-25, spec.md §35) ----
// One card for the set, its parts listed underneath. The live site splits a group product into its
// components in the cart; this is what the customer should see instead: one thing they added, made up
// of N items. Quantity and Remove belong to the whole set (parts can't be taken out one by one); a
// part that's in two sets is two sets, so the same component can appear under both.
function rrgCartGroupHTML(gid, lines, { editable = true, compact = false, deal = rrgPackageDeal(), paid = false } = {}, stockFn) {
  const head = lines[0], gq = rrgGroupQty(lines);
  const items = lines.reduce((n, l) => n + (l.perSet || 1), 0);
  const total = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const was = head.groupWasPrice ? head.groupWasPrice * gq : lines.reduce((n, l) => n + (l.wasPrice || l.price) * l.qty, 0);
  const save = lines.reduce((n, l) => n + (deal.matched.some(m => m.key === l.key) ? (deal.lines[l.key] || 0) : 0), 0);
  const name = rrgEsc(head.groupName || head.name);
  const rows = lines.map(l => `<li><img src="${l.image}" alt="" loading="lazy">
      <span class="cgi-name"><a href="${rrgPath(l.url || '#')}">${rrgEsc(l.name)}</a>${stockFn ? stockFn(l) : ''}</span>
      <span class="cgi-qty">× ${l.qty}</span><span class="cgi-price">${rrgMoney(l.price * l.qty)}</span></li>`).join('');
  return `
    <li class="cart-line cart-group${compact ? ' is-compact' : ''}" data-cart-group="${rrgEsc(gid)}">
      <a class="cart-line-img" href="${rrgPath(head.url || '#')}"><img src="${head.groupImage || head.image}" alt="" loading="lazy"></a>
      <div class="cart-line-info">
        <span class="cart-line-brand">${rrgEsc(head.groupBrand || head.brand || '')}</span>
        <a class="cart-line-name" href="${rrgPath(head.url || '#')}">${name}</a>
        <span class="cart-group-tag">Product set · ${items} items</span>
        <ul class="cart-group-items" aria-label="Included in this set">${rows}${head.fitsVehicle ? rrgGuaranteeRowHTML(head.url, editable) : ''}</ul>
        ${head.fitsVehicle ? '' : ''}
        ${lines.filter(rrgIsRoofAccessory).map(l => rrgPackageCompatHTML(l, 'line')).join('')}
        ${editable ? `
          <div class="cart-line-controls">
            <div class="qty-stepper" role="group" aria-label="Set quantity">
              <button type="button" data-cart-group-qty="-1" aria-label="Decrease quantity">−</button>
              <span aria-live="polite">${gq}</span>
              <button type="button" data-cart-group-qty="1" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="cart-line-remove" data-cart-group-remove>Remove set</button>
          </div>` : `<span class="cart-line-meta">Qty ${gq}</span>`}
      </div>
      <div class="cart-line-price">
        <strong>${rrgMoney(total)}</strong>
        ${was > total ? `<s>${rrgMoney(was)}</s>` : ''}
        ${save > 0 ? `<span class="cart-group-save">${RRG_PACKAGE_DEAL.name} −${rrgMoney(save)}</span>` : ''}
      </div>
    </li>`;
}
// A list of cart lines, with group products drawn as one card each (first appearance sets the position).
// decorate(line, html): the cart page adds its stock line to a single product's markup.
function rrgCartLinesHTML(lines, opts = {}, decorate, stockFn) {
  const done = new Set();
  return lines.map(l => {
    if (!l.groupId) { const h = rrgCartLineHTML(l, opts); return decorate ? decorate(l, h) : h; }
    if (done.has(l.groupId)) return '';
    done.add(l.groupId);
    return rrgCartGroupHTML(l.groupId, lines.filter(x => x.groupId === l.groupId), opts, stockFn);
  }).join('');
}
// Package Deal price breakdown on a qualifying accessory's line, in place of the price column
// (2026-10-08, Brenton: with the sale and the deal folded into one struck-through gap, a near-RRP
// sale price — Thule Motion 3 L, $1,999.00 vs $1,999.95 — read as "10% off RRP"). Each step on
// its own row: RRP (only when on sale) → Our price → Package Deal (N%) → You pay. No rack yet:
// the deal row is greyed "with a roof rack" and Our price is what they pay. Line totals (× qty).
// Mini-cart, cart, checkout summary and order confirmation all draw lines here.
function rrgPackageLineHTML(line, deal = rrgPackageDeal(), paid = false) {
  if (rrgPackageRole(line) !== 'rmp') return '';
  if (!(line.key in deal.lines)) return '';
  const save = deal.lines[line.key];
  const pct = rrgPctLabel(rrgPackageRate(line));
  const ours = line.price * line.qty;
  const active = deal.matched.some(l => l.key === line.key);
  if (paid && !active) return ''; // a placed order without a rack: the plain price, no "with a roof rack"
  const rrp = line.wasPrice && line.wasPrice > line.price
    ? `<dt>RRP</dt><dd><s>${rrgMoney(line.wasPrice * line.qty)}</s></dd>` : '';
  const rows = active
    ? `${rrp}<dt>Our price</dt><dd>${rrgMoney(ours)}</dd>
       <dt class="is-deal">${RRG_PACKAGE_DEAL.name} (${pct})</dt><dd class="is-deal">−${rrgMoney(save)}</dd>
       <dt class="is-total">${paid ? 'You paid' : 'You pay'}</dt><dd class="is-total">${rrgMoney(ours - save)}</dd>`
    : `${rrp}<dt class="is-total">Our price</dt><dd class="is-total is-plain">${rrgMoney(ours)}</dd>
       <dt class="is-potential">${RRG_PACKAGE_DEAL.name} (${pct})<small>with a roof rack</small></dt><dd class="is-potential">−${rrgMoney(save)}</dd>`;
  return `<dl class="cart-line-breakdown${active ? ' is-active' : ''}" aria-label="${RRG_PACKAGE_DEAL.name} price breakdown">${rows}</dl>`;
}
// BNPL line per region (AU: Afterpay 4 payments, Zip from $10/week). NZ/UK have none on live.
// The instalment line, offering only the providers that will take this total (RRG_BNPL_LIMITS).
function rrgBnplHTML(total) {
  const rc = rrgRegionCheckout();
  if (!rc.bnpl.length || !total) return '';
  const after = rc.bnpl.includes('afterpay') && rrgBnplOk('afterpay', total);
  const zip = rc.bnpl.includes('zip') && rrgBnplOk('zip', total);
  const parts = [
    after ? `or 4 interest-free payments of <strong>${rrgMoney(total / 4)}</strong> with <b>Afterpay</b>` : '',
    zip ? `${after ? '' : 'or '}from $10/week with <b>Zip</b>` : ''
  ].filter(Boolean);
  if (!parts.length) return '';
  return `<p class="cart-bnpl">${parts.join(' · or ')}</p>`;
}

// ---- Express pay (PayPal / Google Pay per region): cart, mini-cart, checkout step 1 ----
function rrgExpressPayHTML(label = 'or pay with') {
  const ex = rrgRegionCheckout().express;
  if (!ex.length) return '';
  return `<div class="express-pay">${label ? `<span class="express-pay-label">${label}</span>` : ''}<div>${ex.map(p =>
    `<button type="button" class="express-btn express-${p}" data-express="${p}" aria-label="Pay with ${RRG_PAYMENT_LABELS[p]}">${p === 'paypal' ? '<b>Pay</b>Pal' : '<b>G</b> Pay'}</button>`).join('')}</div>
    <p class="express-pay-msg" role="status"></p></div>`;
}
document.addEventListener('click', e => {
  const x = e.target.closest('[data-express]');
  if (!x) return;
  const msg = x.closest('.express-pay')?.querySelector('.express-pay-msg');
  if (msg) msg.textContent = `Prototype: ${RRG_PAYMENT_LABELS[x.dataset.express]} opens its own payment window here, with the delivery address and contact details from your ${RRG_PAYMENT_LABELS[x.dataset.express]} account.`;
});

// ---- Stores: nearest to a postcode (cart + checkout share the Store Finder's approach) ----
const rrgCartStores = () => RRG_STORE_NETWORK.flatMap(g => g.stores.map(st => ({ ...st, state: g.state })));
function rrgNearestStores(postcode, from, n = 5) {
  const stores = rrgCartStores();
  let origin = stores.find(x => x.name === from);
  const state = postcode && typeof postcodeToState === 'function' ? postcodeToState(postcode) : null;
  if (state) origin = stores.find(x => x.state === state) || origin;
  if (!origin) origin = stores.find(x => x.name === 'North Lakes');
  return stores.map(x => ({ x, km: rrgKmBetween(origin, x) })).sort((a, b) => a.km - b.km).slice(0, n).map(r => r.x.name);
}
const rrgCheckoutSaved = () => { try { return JSON.parse(localStorage.getItem('rrgCheckout') || '{}'); } catch (e) { return {}; } };
// The shopper's state for the caution-stock rules: their chosen collect store, else the saved store.
function rrgShopperState() {
  const name = rrgCheckoutSaved().store || (typeof rrgStoreContext === 'function' ? rrgStoreContext().store : 'North Lakes');
  const st = rrgCartStores().find(x => x.name === name);
  return st ? RRG_STATE_ABBR[st.state] : 'your state';
}

// ---- Stock + price notes on a cart line (spec.md §23.6, checkout-spec.md §12) ----
// hasStockLine: the cart page already shows the stock status (incl. Special Order), so skip that note.
function rrgCartLineStockNoteHTML(line, hasStockLine = false) {
  const notes = [];
  if (line.stock === 'special_order' && !hasStockLine) notes.push('<span class="cart-line-fit check">⏱ Special order: ready in 5–7 business days</span>');
  if (line.stateStock === false) notes.push(`<span class="cart-line-fit check">Shipping only: none in stock at ${rrgShopperState()} stores</span>`);
  if (line.caution && line.stockQty && line.qty >= line.stockQty) {
    notes.push(`<span class="cart-line-fit check">${line.caution === 'tbd'
      ? `Only ${line.stockQty} left. This item is being discontinued, so no more are coming.`
      : `Only ${line.stockQty} left at this clearance price.`}</span>`);
  }
  if (line.addedPrice && line.addedPrice !== line.price) notes.push(`<span class="cart-line-note">Was ${rrgMoney(line.addedPrice)} when you added it</span>`);
  return notes.join('');
}
// Click & Collect can't be chosen when any caution item has no stock in the shopper's state.
const rrgCollectBlockedBy = (cart = rrgCartGet()) => cart.lines.find(l => l.stateStock === false) || null;
const rrgCollectBlockedReason = line => `The ${rrgEsc(rrgShortName(rrgLineName(line)))} isn't in stock at ${rrgShopperState()} stores, so this order ships from our warehouse.`;
// A sale ended while items sat in the cart: say so once, above the lines.
function rrgPriceChangeNoticeHTML(cart = rrgCartGet()) {
  const changed = cart.lines.filter(l => l.addedPrice && l.addedPrice !== l.price);
  if (!changed.length) return '';
  return rrgNoticeCardHTML('unknown', 'Prices have changed',
    `${changed.length === 1 ? '1 item' : `${changed.length} items`} in your cart ${changed.length === 1 ? 'has' : 'have'} a new price since you added ${changed.length === 1 ? 'it' : 'them'}, because a sale has ended. The prices below are today's.`, '', 'cart-price-notice');
}
// Qty / remove buttons, delegated — works in the mini-cart and on the cart page.
document.addEventListener('click', e => {
  const grp = e.target.closest('[data-cart-group]');
  if (grp) {
    const gid = grp.dataset.cartGroup, lines = rrgCartGet().lines.filter(l => l.groupId === gid);
    if (!lines.length) return;
    if (e.target.closest('[data-cart-group-remove]')) rrgCartSetGroupQty(gid, 0);
    const gs = e.target.closest('[data-cart-group-qty]');
    if (gs) rrgCartSetGroupQty(gid, Math.max(0, rrgGroupQty(lines) + Number(gs.dataset.cartGroupQty)));
    return;
  }
  const line = e.target.closest('[data-cart-key]');
  if (!line) return;
  const key = line.dataset.cartKey;
  const current = rrgCartGet().lines.find(l => l.key === key);
  if (!current) return;
  if (e.target.closest('[data-cart-remove]')) rrgCartSetQty(key, 0);
  const step = e.target.closest('[data-cart-qty]');
  // Caution stock (spec.md §23.6 items 6–7): never more than we hold — no back-order at a clearance
  // price, nothing more to come on a discontinued line. The line's note says why.
  if (step) rrgCartSetQty(key, Math.max(0, Math.min(current.qty + Number(step.dataset.cartQty), current.caution && current.stockQty ? current.stockQty : Infinity)));
});

// ---- Mini-cart drawer (spec Section 2) ----
function rrgBuildMiniCart() {
  if (document.getElementById('miniCartBackdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'store-slideout-backdrop mini-cart-backdrop';
  backdrop.id = 'miniCartBackdrop';
  backdrop.innerHTML = `
    <div class="store-slideout mini-cart" role="dialog" aria-modal="true" aria-labelledby="miniCartTitle">
      <div class="store-slideout-head">
        <h2 id="miniCartTitle"></h2>
        <button type="button" class="store-slideout-close" aria-label="Close">&times;</button>
      </div>
      <div class="mini-cart-body" id="miniCartBody"></div>
      <div class="mini-cart-foot" id="miniCartFoot"></div>
    </div>`;
  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) rrgCloseMiniCart(); });
  backdrop.querySelector('.store-slideout-close').addEventListener('click', rrgCloseMiniCart);
  backdrop.addEventListener('click', e => {
    const add = e.target.closest('[data-cross-sell]');
    if (add) rrgCartAdd(RRG_DEMO_CROSS_SELLS.find(p => p.sku === add.dataset.crossSell), { open: false });
  });
}
let rrgMiniCartJustAdded = false;
function rrgRenderMiniCart() {
  const body = document.getElementById('miniCartBody');
  if (!body) return;
  const cart = rrgCartGet();
  const t = rrgCartTotals(cart);
  const rc = rrgRegionCheckout();
  document.getElementById('miniCartTitle').innerHTML = rrgMiniCartJustAdded && cart.lines.length
    ? '<span class="mini-cart-added">✓</span> Added to your cart' : `Your cart${t.count ? ` (${t.count})` : ''}`;
  if (!cart.lines.length) {
    body.innerHTML = `<div class="cart-empty-mini"><p>Your cart is empty.</p><a class="btn btn-outline btn-sm" href="${RRG_PROTO}home/index.html#shop-by-category">Shop by category</a></div>`;
    document.getElementById('miniCartFoot').innerHTML = '';
    return;
  }
  const inCart = new Set(cart.lines.map(l => l.key));
  const layout = rrgDrawerLayout();
  const cross = RRG_DEMO_CROSS_SELLS.filter(p => !inCart.has(p.sku)).slice(0, layout === 'focus' ? 2 : 3);
  body.classList.toggle('is-dw', layout !== 'current');
  if (layout !== 'current') { body.innerHTML = rrgDrawerBodyHTML(cart, layout, cross); rrgRenderMiniCartFoot(cart, t, rc, layout); return; }
  body.innerHTML = `
    ${rrgPriceChangeNoticeHTML(cart)}
    <ul class="cart-lines">${rrgCartLinesHTML(cart.lines, { compact: true })}</ul>
    ${rrgAdapterNoticeHTML(cart)}
    ${rrgPackageCartNoticeHTML(cart)}
    ${cross.length ? `
      <div class="mini-cart-cross">
        <h3>Goes well with</h3>
        <ul>${cross.map(p => `
          <li><img src="${p.image}" alt="" loading="lazy"><span><a href="${rrgPath(p.url)}">${rrgEsc(p.name)}</a><strong>${rrgMoney(p.price)}</strong></span>
            <button type="button" class="btn btn-outline btn-sm" data-cross-sell="${p.sku}" aria-label="Add ${rrgEsc(p.name)} to cart">Add</button></li>`).join('')}
        </ul>
      </div>` : ''}`;
  rrgRenderMiniCartFoot(cart, t, rc, layout);
}
function rrgRenderMiniCartFoot(cart, t, rc, layout) {
  const ctx = typeof rrgStoreContext === 'function' ? rrgStoreContext() : { storeSet: false };
  // Delivery is priced up front (checkout-spec.md §12): the cheapest option for this cart, so
  // freight never first appears at checkout. Click & Collect stays free where it's allowed.
  const deliveryFrom = `Delivery from ${rrgMoney(rrgDeliveryFrom(cart))}`;
  const fulfil = rc.collect && !rrgCollectBlockedBy(cart)
    ? `<span class="mini-cart-collect"><strong>Free Click &amp; Collect</strong> ${ctx.storeSet ? `from ${ctx.store}` : 'from any store'} · or ${deliveryFrom.toLowerCase()}</span>`
    : `<span class="mini-cart-collect">${deliveryFrom}</span>`;
  // The saving includes the Package Deal (it used to show only sale savings: $1.95 of $201.85).
  const saving = t.savings + (t.packageDiscount || 0);
  document.getElementById('miniCartFoot').innerHTML = `
    <div class="mini-cart-subtotal"><span>Subtotal (${t.count} item${t.count === 1 ? '' : 's'})</span><strong>${rrgMoney(t.subtotal)}</strong></div>
    ${saving > 0 ? `<p class="mini-cart-savings">${typeof rrgSavingsLabel === 'function' ? rrgSavingsLabel() : "You're saving"} ${rrgMoney(saving)}</p>` : ''}
    ${fulfil}
    ${layout === 'current' ? `
    <a class="btn btn-cta btn-block" href="${RRG_PROTO}checkout/index.html">Checkout</a>
    ${rrgExpressPayHTML('')}
    <a class="btn btn-outline btn-block" href="${RRG_PROTO}cart/index.html">View cart</a>` : `
    <a class="btn btn-cta btn-block" href="${RRG_PROTO}checkout/index.html">Checkout · ${rrgMoney(t.subtotal)}</a>
    <div class="dw-foot-row">${rrgExpressPayHTML('')}</div>
    <a class="dw-viewcart" href="${RRG_PROTO}cart/index.html">View cart and delivery options ›</a>`}
    ${rrgBnplHTML(t.subtotal)}`;
}
// ---- Drawer layouts (Brenton, 2026-12-03: the drawer "isn't very clear") ----
// Site Admin → Drawer layout: 'focus' (A: the item just added first, then "Also in your cart"),
// 'tidy' (B: every item as an equal compact row) or 'current' (as built 2026-09-30).
// Both new layouts: the Package Deal / adapter notices sit ABOVE the products, a set is one row
// with a plain "Set of N items" list that opens, the guarantee is a line in that list (Upgrade
// to Gold is a text link, not a red button), one price per item with the deal as one blue line,
// a short compatibility line, and a lighter footer (View cart becomes a text link).
const RRG_DRAWER_LAYOUT_KEY = 'rrgDrawerLayout';
const rrgDrawerLayout = () => { try { return localStorage.getItem(RRG_DRAWER_LAYOUT_KEY) || 'focus'; } catch (e) { return 'focus'; } };
function rrgSetDrawerLayout(v) {
  try { localStorage.setItem(RRG_DRAWER_LAYOUT_KEY, v); } catch (e) {}
  rrgRenderMiniCart();
}
window.rrgSetDrawerLayout = rrgSetDrawerLayout;
// The cart as drawer entries in cart order: a single product, or one group product (its parts).
function rrgDrawerEntries(cart) {
  const seen = new Set();
  return cart.lines.reduce((out, l) => {
    if (!l.groupId) out.push({ id: l.key, lines: [l], group: false });
    else if (!seen.has(l.groupId)) { seen.add(l.groupId); out.push({ id: l.groupId, lines: cart.lines.filter(x => x.groupId === l.groupId), group: true }); }
    return out;
  }, []);
}
// A short compatibility line for a roof accessory (the full sentence lives on the cart page).
function rrgDrawerCompatHTML(line, cart) {
  if (!rrgIsRoofAccessory(line) || !rrgPackageOn()) return '';
  const r = rrgPackageCompatInCart(line, cart)[0];
  if (!r) return '';
  const have = r.status === 'adapter' && rrgAdapterInCart(r.adapter, cart);
  if (r.status === 'adapter' && !have) return `<span class="dw-note is-warn">Needs a rack adapter</span>`;
  return r.compatible ? `<span class="dw-note is-ok">✓ Fits the rack in your cart</span>` : `<span class="dw-note is-no">Not compatible with the rack in your cart</span>`;
}
function rrgDrawerItemHTML(entry, cart, deal, hero = false) {
  const head = entry.lines[0];
  const qty = entry.group ? rrgGroupQty(entry.lines) : head.qty;
  const ours = entry.lines.reduce((n, l) => n + l.price * l.qty, 0);
  const was = entry.group
    ? (head.groupWasPrice ? head.groupWasPrice * qty : entry.lines.reduce((n, l) => n + (l.wasPrice || l.price) * l.qty, 0))
    : (head.wasPrice || head.price) * head.qty;
  const save = rrgPackageOn() ? entry.lines.reduce((n, l) => n + (deal.matched.some(m => m.key === l.key) ? (deal.lines[l.key] || 0) : 0), 0) : 0;
  const potential = rrgPackageOn() && !save ? entry.lines.reduce((n, l) => n + (rrgPackageRole(l) === 'rmp' && (l.key in deal.lines) ? deal.lines[l.key] : 0), 0) : 0;
  const pay = ours - save;
  const struck = Math.max(was, ours) > pay + 0.004 ? Math.max(was, ours) : 0;
  const vehicle = typeof rrgVehicle === 'function' ? rrgVehicle() : null;
  const fit = head.fitsVehicle
    ? (vehicle && typeof rrgVehicleGet === 'function' && rrgVehicleGet() === head.fitsVehicle
      ? `<span class="dw-note is-ok">✓ Fits your ${vehicle.label}</span>`
      : `<span class="dw-note is-warn">Check fit: made for the ${RRG_VEHICLES[head.fitsVehicle].label}</span>`)
    : '';
  const parts = entry.group ? `
    <details class="dw-set"${hero ? ' open' : ''}>
      <summary>Set of ${entry.lines.reduce((n, l) => n + (l.perSet || 1), 0)} items</summary>
      <ul>
        ${entry.lines.map(l => `<li><span class="dw-set-qty">${l.perSet || 1}×</span><span>${rrgEsc(l.name)}</span></li>`).join('')}
        ${head.fitsVehicle ? (rrgGuaranteeGold()
          ? `<li class="dw-set-guarantee"><span class="dw-set-qty">+</span><span>Gold Rack Guarantee: our team will quote fitting. <button type="button" class="link-btn" data-guarantee-set="standard">Revert to Standard</button></span></li>`
          : `<li class="dw-set-guarantee"><span class="dw-set-qty">+</span><span>Free Standard Rack Guarantee (DIY) · <button type="button" class="link-btn" data-guarantee-set="gold">Upgrade to Gold</button> <button type="button" class="link-btn dw-ginfo" data-guarantee-open aria-label="About the Rack Guarantee">ⓘ</button></span></li>`) : ''}
      </ul>
    </details>` : '';
  const dataAttr = entry.group ? `data-cart-group="${rrgEsc(entry.id)}"` : `data-cart-key="${rrgEsc(head.key)}"`;
  return `
    <li class="dw-item${hero ? ' is-hero' : ''}" ${dataAttr}>
      <a class="dw-img" href="${rrgPath(head.url || '#')}"><img src="${entry.group ? (head.groupImage || head.image) : head.image}" alt="" loading="lazy"></a>
      <div class="dw-info">
        <a class="dw-name" href="${rrgPath(head.url || '#')}">${rrgEsc(entry.group ? (head.groupName || head.name) : head.name)}</a>
        <span class="dw-price-inline"><strong>${rrgMoney(pay)}</strong>${struck ? ` <s>${rrgMoney(struck)}</s>` : ''}</span>
        ${head.variant ? `<span class="dw-meta">${rrgEsc(head.variant)}</span>` : ''}
        ${parts}
        ${fit}
        ${entry.group ? '' : rrgCartLineStockNoteHTML(head)}
        ${entry.lines.map(l => rrgDrawerCompatHTML(l, cart)).join('')}
        ${save > 0 ? `<span class="dw-deal">${RRG_PACKAGE_DEAL.name} −${rrgMoney(save)}</span>` : potential > 0 ? `<span class="dw-deal is-potential">Save ${rrgMoney(potential)} with a roof rack</span>` : ''}
        <div class="dw-controls">
          <div class="qty-stepper qty-stepper--sm" role="group" aria-label="Quantity">
            <button type="button" ${entry.group ? 'data-cart-group-qty' : 'data-cart-qty'}="-1" aria-label="Decrease quantity">−</button>
            <span aria-live="polite">${qty}</span>
            <button type="button" ${entry.group ? 'data-cart-group-qty' : 'data-cart-qty'}="1" aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="cart-line-remove" ${entry.group ? 'data-cart-group-remove' : 'data-cart-remove'}>Remove</button>
        </div>
      </div>
      <div class="dw-price"><strong>${rrgMoney(pay)}</strong>${struck ? `<s>${rrgMoney(struck)}</s>` : ''}</div>
    </li>`;
}
function rrgDrawerBodyHTML(cart, layout, cross) {
  const deal = rrgPackageDeal(cart);
  const entries = rrgDrawerEntries(cart);
  let lastId = null;
  try { lastId = sessionStorage.getItem('rrgLastAdded'); } catch (e) {}
  const hero = layout === 'focus' && rrgMiniCartJustAdded
    ? (entries.find(e => e.id === lastId) || entries[entries.length - 1]) : null;
  const rest = entries.filter(e => e !== hero);
  const notices = `${rrgPriceChangeNoticeHTML(cart)}${rrgAdapterNoticeHTML(cart)}${rrgPackageCartNoticeHTML(cart)}`;
  return `
    ${notices ? `<div class="dw-notices">${notices}</div>` : ''}
    ${hero ? `<ul class="dw-list">${rrgDrawerItemHTML(hero, cart, deal, true)}</ul>` : ''}
    ${rest.length ? `
      ${hero ? `<h3 class="dw-heading">Also in your cart (${rest.length})</h3>` : ''}
      <ul class="dw-list">${rest.map(e => rrgDrawerItemHTML(e, cart, deal)).join('')}</ul>` : ''}
    ${cross.length ? `
      <div class="mini-cart-cross dw-cross">
        <h3>Goes well with</h3>
        <ul>${cross.map(p => `
          <li><img src="${p.image}" alt="" loading="lazy"><span><a href="${rrgPath(p.url)}">${rrgEsc(p.name)}</a><strong>${rrgMoney(p.price)}</strong></span>
            <button type="button" class="btn btn-outline btn-sm" data-cross-sell="${p.sku}" aria-label="Add ${rrgEsc(p.name)} to cart">Add</button></li>`).join('')}
        </ul>
      </div>` : ''}`;
}
function rrgOpenMiniCart(justAdded = false) {
  rrgBuildMiniCart();
  rrgMiniCartJustAdded = justAdded;
  rrgRenderMiniCart();
  const backdrop = document.getElementById('miniCartBackdrop');
  backdrop.classList.add('open');
  backdrop.querySelector('.store-slideout-close').focus({ preventScroll: true });
}
function rrgCloseMiniCart() {
  const backdrop = document.getElementById('miniCartBackdrop');
  if (backdrop) backdrop.classList.remove('open');
}
document.addEventListener('rrg-cart-change', () => {
  if (document.getElementById('miniCartBackdrop')?.classList.contains('open')) rrgRenderMiniCart();
});
document.addEventListener('rrg-region-change', () => {
  if (document.getElementById('miniCartBackdrop')?.classList.contains('open')) rrgRenderMiniCart();
});

// ---- Package Deal: PDP tag + drawer (spec.md §19 phase 4, 2026-10-06) ----
// A tag under the price on rack and qualifying-accessory product pages (any page whose .cta-col
// has data-pkg-category). It never shows a third price on the page (RRP and sale price are already
// there); the saving is a "Save $X" amount, and the drawer it opens is where the with-a-rack price
// lives. The drawer: explains the deal → "Add to cart & choose your rack" adds this product, then
// lists racks for the session vehicle (each with its compatibility) → "Package Deal applied".
// Racks per vehicle — DEMO: real live listings already scraped for the two demo vehicles (header
// search data / VPLP, prices as scraped; the Wedgetail and Yakima listings have no captured SKU, so
// they key by name). Production: the vehicle's roof racks, best sellers first.
const RRG_PACKAGE_RACKS = {
  hilux: [
    RRG_DEMO_CART_ITEMS.platformKit,
    { sku: 'RH62112', brand: 'Rhino-Rack', name: 'Rhino Rack 62112 Pioneer Platform (1500mm x 1240mm) for Toyota Hilux N80 - Heavy Duty Trade', price: 1750.00,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/R/h/Rhino-Rack-62112-Platforms--Trays._1.jpg', url: 'vplp/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' },
    { sku: 'RH-VTX2', brand: 'Rhino-Rack', name: 'Rhino Rack Vortex 2 Bar Cross Bar Set for Toyota Hilux N80 - Roof Track Mount', price: 389.00,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/R/h/Rhino-Rack-RTS556-Tracks._1_6.jpg', url: 'vplp/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' },
    { sku: '730402', brand: 'Thule', name: 'Thule SmartRack XT Silver 2 Bar Roof Rack for Toyota Hilux N80', price: 379.95,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/T/h/Thule-730402-Roof-Rack---Bars--Legs._1_269.jpg', url: 'vplp/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' },
    { sku: 'KRTH011T', brand: 'Front Runner', name: 'Front Runner Slimline II Flush Bar Kit for Toyota Hilux N80 - Roof Track Mount', price: 409.00,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/F/r/Front-Runner-KRTH011T_1.jpg', url: 'vplp/index.html', fitsVehicle: 'hilux', pkgCategory: 'rack' }
  ],
  ranger: [
    { sku: 'JC-01605', brand: 'Rhino-Rack', name: 'Rhino Rack JC-01605 Pioneer 6 Platform for Ford Ranger P703', price: 597.52,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/e/7/e775e3debebdc8ba3b70b79f87a0a59466cb68e1b3800433f011a483b3fc2679_1_20.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: 'rack' },
    { brand: 'Wedgetail', name: 'Wedgetail Adventure Platform Roof Rack for Ford Ranger P703', price: 399.00,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/p/l/platform_and_mounting_4_1.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: 'rack' },
    { brand: 'Yakima', name: 'Yakima LockNLoad Platform with RuggedLine HD for Ford Ranger P703', price: 467.50,
      image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/p/r/primary-image-8005080-1-8005201-1-c68025f9f4f7.jpg', url: '#', fitsVehicle: 'ranger', pkgCategory: 'rack' }
  ]
};

// Accessories suggested once a rack is in the cart (drawer "accessories" step, opened from the
// cart / mini-cart card or a rack PDP). The first compatible one per qualifying category is shown,
// so each category lists a fallback (the Motion 3 L is a demo exclusion with the Pioneer platforms).
// DEMO: real listings from the category PLPs (2026-10-06). Production: best sellers per category.
const RRG_PACKAGE_ACCESSORIES = [
  RRG_DEMO_CART_ITEMS.motionBox,
  RRG_DEMO_CART_ITEMS.roofBox,
  { sku: '532002', pdp: 'https://www.roofracksgalore.com.au/thule-freeride-532002', brand: 'Thule', name: 'Thule FreeRide 532 Silver Roof Mounted Bike Carrier x1', price: 218.45, wasPrice: 229.95,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/cache/7523b1877f1a63c7cb82ba8541af57bb/T/h/Thule-532002-Bike-Rack---Roof-Mount._1_2.jpg', url: 'plp/index.html?attachment=roof-mounting', pkgCategory: 'roof-bike' },
  { sku: 'RH32141', pdp: 'https://www.roofracksgalore.com.au/rhino-rack-dome-1300-awning-cpai-84-32141', brand: 'Rhino-Rack', name: 'Rhino Rack Dome 1300 Awning - 32141', price: 299.00, wasPrice: 427.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/R/h/Rhino-Rack-32141-Awnings-6._1.jpg', url: 'plp-awnings/index.html', pkgCategory: 'awning' },
  { sku: 'RH61052', pdp: 'https://www.roofracksgalore.com.au/rhino-rack-low-profile-roof-top-tent-61052', brand: 'Rhino-Rack', name: 'Rhino Rack Low Profile Roof Top Tent - 61052', price: 4300.00,
    image: 'https://www.roofracksgalore.com.au/marcwatts/theme/cache/media/product/240x240/pub/media/catalog/product/r/h/rhino-rack-low-profile-roof-top-tent-61052.webp' /* the .jpg original returns the placeholder; this is the live listing thumbnail */, url: 'plp-roof-top-tents/index.html', pkgCategory: 'rooftop-tent' },
  { sku: 'Y8004052', pdp: 'https://www.roofracksgalore.com.au/evenkeel-8004052', brand: 'Yakima', name: 'Yakima Evenkeel Kayak Carrier - 8004052', price: 99.00, wasPrice: 199.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/y/a/yakima-evenkeel-kayak-carrier-8004052.jpg', url: 'plp-water-carriers/index.html', pkgCategory: 'water-snow', kind: 'kayak carrier' },
  { sku: 'C940-222', pdp: 'https://www.roofracksgalore.com.au/cruz-ski-carrier-black-fishing-rod-holder-4-row-940-222', brand: 'CRUZ', name: 'Cruz Ski Carrier Black / Fishing Rod Holder 4 Row - 940-222', price: 191.20, wasPrice: 239.00,
    image: 'https://www.roofracksgalore.com.au/pub/media/catalog/product/C/R/CRUZ-940-222-Ski--Fishing-Rod-Holders._1_1.jpg', url: 'plp-snow-carriers/index.html', pkgCategory: 'water-snow', kind: 'ski carrier' }
];
// One suggestion per category for this rack: compatible only (as with racks), qualifying categories
// only, nothing already in the cart. Kayak and ski carriers share 'water-snow', so key by PLP url.
// The product page a drawer suggestion links to (2026-10-07, Brenton: shoppers need to open a $4,000
// tent before adding it). pdp = the live product page (DEMO: the prototype has no page for most of
// these, so it opens roofracksgalore.com.au in a new tab); else the prototype page in url.
function rrgPackageProductLink(p) {
  if (p.pdp) return { href: p.pdp, attrs: ' target="_blank" rel="noopener"' };
  return p.url && p.url !== '#' ? { href: rrgPath(p.url), attrs: '' } : null;
}
// Image + name of a drawer suggestion row, linked to its product page when it has one.
function rrgPackageRowLinkHTML(p, nameHTML) {
  const link = rrgPackageProductLink(p);
  const img = `<img src="${p.image}" alt="" loading="lazy">`;
  if (!link) return { img, name: `<span class="pkg-rack-name">${nameHTML}</span>` };
  return { img: `<a class="pkg-rack-img" href="${link.href}"${link.attrs} tabindex="-1" aria-hidden="true">${img}</a>`,
    name: `<a class="pkg-rack-name" href="${link.href}"${link.attrs}>${nameHTML}</a>` };
}
function rrgPackageAccessoriesFor(rack, cart = rrgCartGet()) {
  const inCart = new Set(cart.lines.map(l => l.key));
  const seen = new Set();
  return RRG_PACKAGE_ACCESSORIES.filter(a => {
    const group = a.pkgCategory === 'water-snow' ? a.url : a.pkgCategory;
    if (!RRG_PACKAGE_DEAL.qualifying[a.pkgCategory] || inCart.has(a.sku) || seen.has(group) || !rrgPackageCompatible(a, rack)) return false;
    seen.add(group);
    return true;
  });
}

const rrgPctLabel = r => `${Math.round(r * 100)}%`;
// Words for the qualifying categories. On an accessory the copy names that product's own category
// ("this awning"); on a rack it lists them all, or a short version on cards/tags.
const RRG_PACKAGE_CATEGORY_PLURAL = { 'roof-box': 'roof boxes', 'roof-bike': 'roof-mounted bike racks', 'rooftop-tent': 'rooftop tents', awning: 'awnings', 'water-snow': 'water and snow carriers' };
// Singular words for an "any …" list ("any roof box, bike rack, … or water/snow carrier").
const RRG_PACKAGE_CATEGORY_ANY = { 'roof-box': 'roof box', 'roof-bike': 'roof-mounted bike rack', 'rooftop-tent': 'rooftop tent', awning: 'awning', 'water-snow': 'water/snow carrier' };
const rrgPackageQualifyingAny = () => rrgListWords(rrgPackageQualifyingKeys().map(k => RRG_PACKAGE_CATEGORY_ANY[k]), 'or');
// Where to shop each qualifying category in the demo (rack drawer links).
// [label, listing page, lifestyle photo in _shared/category-tiles/ (the Shop by Category tiles')].
// roof-bike uses bike-racks.webp, which shows a tow-bar rack — swap it for a roof-mounted shot.
const RRG_PACKAGE_CATEGORY_PLP = {
  'roof-box': [['Roof boxes', 'plp-roof-boxes/index.html', 'roof-boxes']], awning: [['Awnings', 'plp-awnings/index.html', 'awnings']], 'rooftop-tent': [['Rooftop tents', 'plp-roof-top-tents/index.html', 'roof-top-tents']],
  'water-snow': [['Kayak & SUP carriers', 'plp-water-carriers/index.html', 'water-sports'], ['Ski & snowboard carriers', 'plp-snow-carriers/index.html', 'snow-sports']],
  'roof-bike': [['Roof-mounted bike racks', 'plp/index.html?attachment=roof-mounting', 'bike-racks']]
};
// Category banners in the rack drawer (2026-10-07, Brenton: text links didn't sell the adventure):
// short landscape lifestyle banners, title over a dark gradient like the Shop by Category tiles.
function rrgPackageShopBannersHTML() {
  const links = rrgPackageQualifyingKeys().flatMap(k => RRG_PACKAGE_CATEGORY_PLP[k] || []);
  return `<ul class="pkg-shop-banners">${links.map(([label, href, img]) => `<li><a class="pkg-shop-banner" href="${RRG_PROTO}${href}">
    <img src="${RRG_PROTO}_shared/category-tiles/${img}.webp" alt="" loading="lazy">
    <span class="pkg-shop-banner-title">${label}</span><span class="pkg-shop-banner-cta">Shop ›</span></a></li>`).join('')}</ul>`;
}
const rrgPackageQualifyingKeys = () => Object.keys(RRG_PACKAGE_DEAL.qualifying).filter(k => RRG_PACKAGE_DEAL.qualifying[k]);
const rrgListWords = (words, joiner = 'and') => words.length < 2 ? (words[0] || '') : `${words.slice(0, -1).join(', ')} ${joiner} ${words[words.length - 1]}`;
// Every qualifying category, e.g. "roof boxes, awnings, rooftop tents, … and kayak, SUP and snow carriers".
const rrgPackageQualifyingLabel = (joiner = 'and') => rrgListWords(rrgPackageQualifyingKeys().map(k => RRG_PACKAGE_CATEGORY_PLURAL[k]), joiner);
// Short form for tags and cards: the first two, then "and more".
const rrgPackageQualifyingShort = () => { const w = rrgPackageQualifyingKeys().map(k => RRG_PACKAGE_CATEGORY_PLURAL[k]); return w.length > 2 ? `${w.slice(0, 2).join(', ')} and more` : rrgListWords(w); };
// One product's category word ("roof box", "awning"…); "accessory" when unknown or mixed.
const rrgPackageItemLabel = item => RRG_PACKAGE_CATEGORY_LABEL[rrgPackageCategory(item)] || 'accessory';
const rrgPackageLinesLabel = lines => { const labels = [...new Set(lines.map(rrgPackageItemLabel))]; return labels.length === 1 && lines.length === 1 ? labels[0] : 'qualifying accessories'; };
// The rate range across brands ("10–15%"), for a rack page where the accessory isn't known yet.
// Highest rate on offer ("up to 15%"), for one-line copy like the PLP card strip.
function rrgPackageRateMax() {
  return rrgPctLabel(Math.max(RRG_PACKAGE_DEAL.defaultRate, ...Object.values(RRG_PACKAGE_DEAL.brandRates)));
}
function rrgPackageRateRange() {
  const rates = [RRG_PACKAGE_DEAL.defaultRate, ...Object.values(RRG_PACKAGE_DEAL.brandRates)];
  const lo = Math.min(...rates), hi = Math.max(...rates);
  return lo === hi ? rrgPctLabel(lo) : `${Math.round(lo * 100)}–${rrgPctLabel(hi)}`;
}
const RRG_PACKAGE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>';

function rrgPackagePageItem() {
  return document.querySelector('.cta-col[data-pkg-category]') && typeof rrgPdpCartItem === 'function' ? rrgPdpCartItem() : null;
}
// The tag under the price block. Re-drawn with the compatibility banner (load, cart change,
// colour swap) and on a region change.
function rrgRenderPackageTag() {
  document.querySelectorAll('.pkg-deal-tag').forEach(el => el.remove());
  const item = rrgPackagePageItem();
  const role = item && rrgPackageRole(item);
  const block = document.querySelector('.decision-panel .price-block');
  if (!role || !block) return;
  // Not offered alongside a compatibility warning (Brenton, 2026-10-06): if this product doesn't
  // work with something in the cart, the "Heads up" card shows and the Package Deal tag doesn't.
  if (rrgPackageCompatInCart(item).some(c => !c.compatible)) return;
  const deal = rrgPackageDeal();
  let body, active = false;
  if (role === 'rmp') {
    const save = rrgMoney(rrgPackageSaving(item));
    const rack = deal.racks.find(r => rrgPackageCompatible(item, r)) || deal.racks[0];
    active = !!rack;
    body = rack
      ? `You'll save a further <b>${save}</b> on this ${RRG_PACKAGE_CATEGORY_LABEL[rrgPackageCategory(item)]} with the <b>${rrgEsc(rrgShortName(rrgLineName(rack)))}</b> in your cart.`
      : `Save a further <b>${rrgPctLabel(rrgPackageRate(item))} (${save})</b> on this ${RRG_PACKAGE_CATEGORY_LABEL[rrgPackageCategory(item)]} when you buy it with any roof rack.`;
  } else {
    const acc = deal.accessories;
    const inCart = deal.racks.some(l => l.key === item.sku);
    active = acc.length > 0 && inCart;
    const accSave = rrgMoney(acc.reduce((n, l) => n + (deal.lines[l.key] || 0), 0));
    body = acc.length
      ? (inCart ? `You're saving a further <b>${accSave}</b> on the ${rrgPackageLinesLabel(acc)} in your cart with this rack.`
        : `Add this rack and save <b>${accSave}</b> on the <b>${rrgEsc(rrgShortName(acc[0].name))}</b> in your cart.`)
      : `Save a further <b>${rrgPackageRateRange()}</b> on qualifying accessories, like ${rrgPackageQualifyingShort()}, when you buy them with this rack.`;
  }
  // Same fitment-card style as the compatibility notice, in the Package Deal colour; ✓ once active.
  block.insertAdjacentHTML('afterend', rrgNoticeCardHTML(active ? 'deal-applied' : 'deal',
    active ? `${RRG_PACKAGE_DEAL.name} applied` : RRG_PACKAGE_DEAL.name,
    `${body} <button type="button" class="link-btn" data-package-open>How it works</button>`, '', 'pkg-deal-tag'));
}
document.addEventListener('rrg-region-change', rrgRenderPackageTag);

// ---- Drawer ----
// "In your cart" confirmation at the top of a drawer step: the Package Deal notice card, same as the
// PDP tag (Brenton, 2026-10-07: was a green-tinted box).
const rrgPackageAddedHTML = item => rrgNoticeCardHTML('deal-applied', 'In your cart', rrgEsc(rrgShortName(item.name)), '', 'pkg-added');
let rrgPackageStep = 'intro'; // 'pick' | 'intro' | 'racks' | 'accessories' | 'done'
// Opened from a listing's Package Deal banner (2026-10-29, Brenton): step 1 picks one of the
// category's accessories, step 2 is the usual racks step. { label: 'bike rack', items: [cart lines] }.
let rrgPackagePick = null;
// The product the drawer is about: set when opened from a cart nudge or a product card (phase 5/6),
// otherwise (null) the product page's own product.
let rrgPackageItem = null;
const rrgPackageDrawerItem = () => rrgPackageItem || rrgPackagePageItem();
function rrgBuildPackageDrawer() {
  if (document.getElementById('pkgDrawerBackdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'store-slideout-backdrop pkg-drawer-backdrop';
  backdrop.id = 'pkgDrawerBackdrop';
  backdrop.innerHTML = `
    <div class="store-slideout pkg-drawer" role="dialog" aria-modal="true" aria-labelledby="pkgDrawerTitle">
      <div class="store-slideout-head">
        <h2 id="pkgDrawerTitle">${RRG_PACKAGE_DEAL.name}</h2>
        <button type="button" class="store-slideout-close" aria-label="Close">&times;</button>
      </div>
      <div class="pkg-drawer-body" id="pkgDrawerBody"></div>
      <div class="pkg-drawer-foot" id="pkgDrawerFoot"></div>
    </div>`;
  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) rrgClosePackageDrawer(); });
  backdrop.querySelector('.store-slideout-close').addEventListener('click', rrgClosePackageDrawer);
  backdrop.addEventListener('click', e => {
    const item = rrgPackageDrawerItem();
    if (e.target.closest('[data-pkg-add-choose]')) { rrgCartAdd(item, { open: false }); rrgPackageStep = rrgPackageRole(item) === 'rack' ? 'accessories' : 'racks'; rrgRenderPackageDrawer(); }
    if (e.target.closest('[data-pkg-choose-acc]')) { rrgPackageStep = 'accessories'; rrgRenderPackageDrawer(); }
    const pickBtn = e.target.closest('[data-pkg-pick]');
    if (pickBtn && rrgPackagePick) {
      const p = rrgPackagePick.items.find(x => x.sku === pickBtn.dataset.pkgPick);
      if (p) {
        rrgPackageItem = p;
        rrgCartAdd(p, { open: false });
        // A rack already in the cart: the deal is done; otherwise step 2, choose a rack.
        rrgPackageStep = rrgPackageDeal().racks.length ? 'done' : 'racks';
        rrgRenderPackageDrawer();
      }
    }
    const accBtn = e.target.closest('[data-pkg-add-acc]');
    if (accBtn) {
      const a = RRG_PACKAGE_ACCESSORIES.find(x => x.sku === accBtn.dataset.pkgAddAcc);
      if (a) { rrgCartAdd(a, { open: false }); rrgPackageStep = 'done'; rrgRenderPackageDrawer(); }
    }
    if (e.target.closest('[data-pkg-add-only]')) { rrgClosePackageDrawer(); rrgCartAdd(item); }
    const rack = e.target.closest('[data-pkg-add-rack]');
    if (rack) {
      const r = (RRG_PACKAGE_RACKS[rrgVehicleGet()] || []).find(x => (x.sku || x.name) === rack.dataset.pkgAddRack);
      if (r) { rrgCartAdd(r, { open: false }); rrgPackageStep = 'done'; rrgRenderPackageDrawer(); }
    }
    if (e.target.closest('[data-pkg-view-cart]')) { rrgClosePackageDrawer(); rrgOpenMiniCart(false); }
    if (e.target.closest('[data-pkg-close]')) rrgClosePackageDrawer();
  });
}
function rrgPackageSteps(role, item) {
  const acc = role === 'rmp' ? rrgPackageItemLabel(item) : 'roof-mounted accessory';
  const steps = role === 'rmp'
    ? ['Add this ' + acc + ' to your cart.', 'Add any roof rack for your vehicle (we\'ll show you the ones that fit).', 'The saving comes off in your cart. Either order works.']
    : ['Add this roof rack to your cart.', `Add any ${rrgPackageQualifyingAny()}, any brand.`, `${rrgPackageRateRange()} comes off the accessory in your cart. Either order works.`];
  return `<ol class="pkg-steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>`;
}
function rrgRenderPackageDrawer() {
  const body = document.getElementById('pkgDrawerBody');
  const foot = document.getElementById('pkgDrawerFoot');
  if (!body) return;
  if (rrgPackageStep === 'pick' && rrgPackagePick) {
    const { label, items } = rrgPackagePick;
    const rates = items.map(rrgPackageRate);
    const hi = Math.max(...rates);
    // A rack already in the cart: one step only, the saving applies as soon as they pick.
    const rack = rrgPackageDeal().racks[0];
    body.innerHTML = `
      ${rack ? rrgNoticeCardHTML('deal-applied', 'Rack in your cart', `You already have the <b>${rrgEsc(rrgShortName(rrgLineName(rack)))}</b> in your cart, so the saving applies as soon as you add a ${label}.`, '', 'pkg-added') : ''}
      <p class="pkg-lead">Buy any ${label} here with any roof rack in the same order and the ${label} is <strong>${Math.min(...rates) < hi ? 'up to ' : ''}${rrgPctLabel(hi)} off</strong>. It stacks on sale prices.</p>
      <h3 class="pkg-h3">${rack ? '' : '<span class="pkg-step-num">Step 1 of 2</span>'}Choose your ${label}</h3>
      <ul class="pkg-racks">${items.map(p => {
        const save = rrgPackageSaving(p);
        const row = rrgPackageRowLinkHTML(p, rrgEsc(rrgShortName(p.name)));
        return `<li class="pkg-rack">
          ${row.img}
          <div class="pkg-rack-info">
            <span class="cart-line-brand">${rrgEsc(p.brand)}</span>
            ${row.name}
            <span class="pkg-acc-price"><strong>${rrgMoney(p.price - save)}</strong> <s>${rrgMoney(p.price)}</s> <span class="pkg-acc-save">Save ${rrgPctLabel(rrgPackageRate(p))}</span></span>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-pkg-pick="${rrgEsc(p.sku)}">Choose</button>
        </li>`;
      }).join('')}</ul>
      <p class="pkg-acc-note">Prices shown with a roof rack.</p>`;
    foot.innerHTML = `<button type="button" class="btn btn-outline btn-block" data-pkg-close>Keep browsing</button>`;
    return;
  }
  const item = rrgPackageDrawerItem();
  const role = item && rrgPackageRole(item);
  if (!role) { body.innerHTML = ''; foot.innerHTML = ''; return; }
  const deal = rrgPackageDeal();
  const acc = rrgPackageItemLabel(item);
  const intro = role === 'rmp'
    ? `<p class="pkg-lead">Buy any roof rack and this ${acc} in the same order and the ${acc} is <strong>${rrgPctLabel(rrgPackageRate(item))} off</strong>. It stacks on sale prices.</p>`
    : `<p class="pkg-lead">Buy this rack and a roof-mounted accessory in the same order and the accessory is <strong>${rrgPackageRateRange()} off</strong>. That covers ${rrgPackageQualifyingLabel()}. It stacks on sale prices.</p>`;

  if (rrgPackageStep === 'done') {
    const now = rrgPackageDeal();
    body.innerHTML = `
      <div class="pkg-done">
        <span class="mini-cart-added">✓</span>
        <h3>${RRG_PACKAGE_DEAL.name} applied</h3>
        <p>You're saving <strong>${rrgMoney(now.discount)}</strong> on your ${rrgPackageLinesLabel(now.matched)} in this order.</p>
      </div>
      <ul class="cart-lines">${[...now.racks, ...now.accessories].map(l => rrgCartLineHTML(l, { editable: false, compact: true })).join('')}</ul>`;
    foot.innerHTML = `<button type="button" class="btn btn-cta btn-block" data-pkg-view-cart>View cart</button>
      <button type="button" class="btn btn-outline btn-block" data-pkg-close>Keep shopping</button>`;
    return;
  }

  if (role === 'rack') {
    const shopLinks = rrgPackageShopBannersHTML();
    const rackInCart = rrgCartGet().lines.some(l => l.key === (item.key || item.sku));
    if (rrgPackageStep === 'accessories') {
      // Mirrors the racks step: one compatible suggestion per qualifying category, each with its
      // saving, then the category links for the full range.
      const accs = rrgPackageAccessoriesFor(item);
      body.innerHTML = `
        ${rackInCart ? rrgPackageAddedHTML(item) : ''}
        <h3 class="pkg-h3">Add an accessory and save</h3>
        <ul class="pkg-racks">${accs.map(a => {
          const aSave = rrgPackageSaving(a);
          const row = rrgPackageRowLinkHTML(a, rrgEsc(rrgShortName(a.name)));
          return `<li class="pkg-rack">
            ${row.img}
            <div class="pkg-rack-info">
              <span class="cart-line-brand">${rrgEsc(a.brand)} · ${rrgEsc(a.kind || RRG_PACKAGE_CATEGORY_LABEL[a.pkgCategory])}</span>
              ${row.name}
              ${rrgCompatChipHTML(a, item)}
              <span class="pkg-acc-price"><strong>${rrgMoney(a.price - aSave)}</strong> <s>${rrgMoney(a.price)}</s> <span class="pkg-acc-save">Save ${rrgPctLabel(rrgPackageRate(a))}</span></span>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-pkg-add-acc="${rrgEsc(a.sku)}">Add</button>
          </li>`;
        }).join('')}</ul>
        <p class="pkg-acc-note">Prices shown with your rack. Shop the full range:</p>
        ${shopLinks}`;
      foot.innerHTML = `<button type="button" class="btn btn-outline btn-block" data-pkg-close>I'll add one later</button>`;
      return;
    }
    body.innerHTML = `${intro}${rrgPackageSteps('rack', item)}<h3 class="pkg-h3">Shop roof accessories</h3>${shopLinks}`;
    foot.innerHTML = rackInCart
      ? `<button type="button" class="btn btn-cta btn-block" data-pkg-choose-acc>Choose an accessory</button>`
      : `<button type="button" class="btn btn-cta btn-block" data-pkg-add-choose>Add to cart &amp; choose an accessory</button>
         <button type="button" class="btn btn-outline btn-block" data-pkg-add-only>Add to cart only</button>`;
    return;
  }

  const price = item.price || 0;
  const save = rrgPackageSaving(item);
  const card = `
    <div class="pkg-product">
      <img src="${item.image}" alt="">
      <div>
        <span class="cart-line-brand">${rrgEsc(item.brand || '')}</span>
        <strong class="pkg-product-name">${rrgEsc(item.name)}</strong>
        <dl class="pkg-prices">
          ${item.wasPrice && item.wasPrice > price ? `<dt>RRP</dt><dd class="pkg-price-rrp"><s>${rrgMoney(item.wasPrice)}</s></dd>` : '' /* on sale: the RRP too, so the deal reads as off our price (2026-10-08) */}
          <dt>Our price</dt><dd>${rrgMoney(price)}</dd>
          <dt>With a roof rack</dt><dd class="pkg-price-deal">${rrgMoney(price - save)}</dd>
        </dl>
        <span class="pkg-save">You save ${rrgMoney(save)} (${rrgPctLabel(rrgPackageRate(item))} off our price)</span>
      </div>
    </div>`;
  const vehicle = rrgVehicle();

  if (rrgPackageStep === 'racks') {
    // Only racks that work with this product are suggested (Brenton, 2026-10-06). The full range,
    // incompatible ones included, is still a click away in "See every roof rack".
    const racks = (vehicle ? (RRG_PACKAGE_RACKS[rrgVehicleGet()] || []) : []).filter(r => rrgPackageCompatible(item, r));
    body.innerHTML = `
      ${rrgPackageAddedHTML(item)}
      <div class="pkg-h3-row">
        <h3 class="pkg-h3">${rrgPackagePick ? '<span class="pkg-step-num">Step 2 of 2</span>' : ''}${vehicle ? `Choose a roof rack for your ${vehicle.label}` : 'Which vehicle is it for?'}</h3>
        ${vehicle ? `<button type="button" class="link-btn pkg-change-vehicle" data-open-fit-finder>Change vehicle</button>` : ''}
      </div>
      ${vehicle ? `
        ${racks.length ? '' : `<p>None of our suggested racks for your ${vehicle.label} suit this ${acc}. See the full range below, or contact us and we'll find one that does.</p>`}
        <ul class="pkg-racks">${racks.map(r => {
          const row = rrgPackageRowLinkHTML(r, rrgEsc(rrgShortName(r.name)));
          return `<li class="pkg-rack">
            ${row.img}
            <div class="pkg-rack-info">
              <span class="cart-line-brand">${rrgEsc(r.brand)}</span>
              ${row.name}
              ${rrgCompatChipHTML(item, r)}
              <strong>${rrgMoney(r.price)}</strong>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-pkg-add-rack="${rrgEsc(r.sku || r.name)}">Add</button>
          </li>`;
        }).join('')}</ul>
        <a class="pkg-shop-link" href="${rrgVehicleGet() === 'hilux' ? RRG_PROTO + 'vplp/index.html' : RRG_PROTO + 'fit-my-vehicle/index.html'}">See every roof rack for your ${vehicle.label} ›</a>`
      : `<p>Set your vehicle and we'll show you the roof racks that fit it.</p>
         <button type="button" class="btn btn-cta btn-block" data-open-fit-finder>Set your vehicle</button>`}`;
    foot.innerHTML = `<button type="button" class="btn btn-outline btn-block" data-pkg-close>I'll choose a rack later</button>`;
    return;
  }

  // intro
  const rackInCart = deal.racks.find(r => rrgPackageCompatible(item, r)) || deal.racks[0];
  body.innerHTML = `${intro}${card}${rrgPackageSteps('rmp', item)}
    ${rackInCart ? rrgNoticeCardHTML('deal-applied', 'Rack in your cart', `You already have the <b>${rrgEsc(rrgShortName(rackInCart.name))}</b> in your cart, so the saving applies as soon as you add this ${acc}.`, '', 'pkg-added') : ''}`;
  foot.innerHTML = rackInCart
    ? `<button type="button" class="btn btn-cta btn-block" data-pkg-add-only>Add to cart</button>`
    : `<button type="button" class="btn btn-cta btn-block" data-pkg-add-choose>Add to cart &amp; choose your rack</button>
       <button type="button" class="btn btn-outline btn-block" data-pkg-add-only>Add to cart only</button>`;
}
// item: a cart-line-shaped product (default: this product page's); step: 'intro' | 'racks' (for an
// accessory) | 'accessories' (for a rack).
// 'pick' (with pick = { label, items }) starts from a listing banner: choose the accessory first.
function rrgOpenPackageDrawer(item = null, step = 'intro', pick = null) {
  rrgBuildPackageDrawer();
  rrgPackageItem = item && typeof item === 'object' ? item : null;
  rrgPackagePick = step === 'pick' && pick && pick.items.length ? pick : null;
  rrgPackageStep = ['racks', 'accessories'].includes(step) ? step : rrgPackagePick ? 'pick' : 'intro';
  rrgCloseMiniCart(); // opened from the mini-cart's nudge: one drawer at a time
  rrgRenderPackageDrawer();
  const backdrop = document.getElementById('pkgDrawerBackdrop');
  backdrop.classList.add('open');
  backdrop.querySelector('.store-slideout-close').focus({ preventScroll: true });
}
function rrgClosePackageDrawer() {
  document.getElementById('pkgDrawerBackdrop')?.classList.remove('open');
}
// [data-package-open] opens the drawer: for this page's product, or for the item in its
// data-package-item (JSON, a cart line), at data-package-step ('racks' skips the intro).
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-package-open]');
  if (!btn) return;
  e.preventDefault();
  let item = null;
  try { item = btn.dataset.packageItem ? JSON.parse(btn.dataset.packageItem) : null; } catch (err) {}
  rrgOpenPackageDrawer(item, btn.dataset.packageStep);
});
// Vehicle set from inside the drawer (Fit Finder) or region switched: redraw the open drawer.
['rrg-session-change', 'rrg-region-change'].forEach(evt => document.addEventListener(evt, () => {
  if (document.getElementById('pkgDrawerBackdrop')?.classList.contains('open')) rrgRenderPackageDrawer();
}));

// ---- Add to Cart, everywhere (one delegated handler) ----
// 1. Product cards (plpCardHTML — PLP family, Search, Home, VLP, store page): the button carries
//    its line as data-cart-item. If the PLP's "different vehicle" notice opened for it (plp.js runs
//    first, on the button), the item is still added but the notice stays in front.
// 2. PDP Add To Cart ([data-cta-label]: panel, sticky and persistent bars): read from the page.
// 3. PDP related-product cards (.product-card .btn-cta): read from the card.
function rrgPdpCartItem() {
  const panel = document.querySelector('.decision-panel') || document;
  const num = el => el ? Number(el.textContent.replace(/[^0-9.]/g, '')) || 0 : 0;
  const was = panel.querySelector('.price-was');
  const brandImg = panel.querySelector('.brand-logo');
  const parts = [...document.querySelectorAll('.package-items .package-item')].map(p => ({
    qty: parseInt(p.querySelector('.pi-qty')?.textContent, 10) || 1, name: p.querySelector('.pi-name')?.textContent.trim(),
    sku: p.querySelector('.pi-sku')?.textContent.trim(), image: p.dataset.itemImg || ''
  }));
  const img = document.getElementById('mainImg') || document.querySelector('.gallery-main img');
  return {
    sku: document.getElementById('skuValue')?.textContent.trim() || document.querySelector('h1').textContent.trim(),
    brand: brandImg ? brandImg.alt : (panel.querySelector('.brand-logo-text')?.textContent.trim() || ''),
    name: document.querySelector('h1').textContent.trim(),
    price: num(panel.querySelector('.price-now')),
    wasPrice: was && was.offsetParent ? num(was) : null,
    image: img ? img.src : '',
    url: location.pathname.split('/prototypes/')[1] || '#',
    parts: parts.length ? parts : undefined,
    fitsVehicle: document.querySelector('[data-fitment-slot]') ? 'hilux' : undefined,
    // Package Deal category, set per template on .cta-col (cart.js rrgPackageCategory); falls back to the name
    pkgCategory: document.querySelector('.cta-col[data-pkg-category]')?.dataset.pkgCategory
  };
}
document.addEventListener('click', e => {
  const card = e.target.closest('[data-cart-item]');
  if (card) {
    let item;
    try { item = JSON.parse(card.dataset.cartItem); } catch (err) { return; }
    const notice = document.getElementById('plpVehicleNotice');
    rrgCartAdd(item, { open: !(notice && !notice.hidden) });
    return;
  }
  const pdp = e.target.closest('[data-cta-label]');
  if (pdp) {
    if (pdp.disabled || !/add to cart/i.test(pdp.textContent)) return;
    rrgCartAdd(rrgPdpCartItem());
    return;
  }
  const related = e.target.closest('.product-card .btn-cta');
  if (related) {
    const c = related.closest('.product-card');
    const name = c.querySelector('h3')?.textContent.trim() || 'Product';
    rrgCartAdd({ sku: name, brand: '', name, price: Number((c.querySelector('.price')?.textContent || '0').replace(/[^0-9.]/g, '').split('.').slice(0, 2).join('.')) || 0,
      image: c.querySelector('img')?.src || '', url: '#' });
  }
});

// Header cart icon opens the mini-cart.
document.addEventListener('click', e => {
  const icon = e.target.closest('.rrg-cart');
  if (!icon) return;
  e.preventDefault();
  rrgOpenMiniCart(false);
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.rrg-cart')) { e.preventDefault(); rrgOpenMiniCart(false); }
});
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.rrg-cart').forEach(el => {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', 'Open cart');
  });
  rrgCartSyncBadges();
});
// Another tab changed the cart.
window.addEventListener('storage', e => { if (e.key === RRG_CART_KEY) { rrgCartSyncBadges(); document.dispatchEvent(new CustomEvent('rrg-cart-change')); } });
