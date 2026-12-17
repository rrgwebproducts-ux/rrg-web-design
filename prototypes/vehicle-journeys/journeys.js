// ==== Vehicle journeys prototype (docs/vehicle-journeys/vehicle-journeys-spec.md) ====================
// Graham + Brenton, 2026-12-17. A self-contained copy of the vehicle pages served at their real URLs
// (vercel.json rewrites), so Marc can see the URL, breadcrumbs and indexing of every step:
//
//   /vehicles/roof-racks/                          every make we have roof racks for   noindex, follow
//   /vehicles/{make}/roof-racks                    make page (MCLP)                    index
//   /vehicles/{make}/{model}/roof-racks            model page (VCLP) + its results      index, canonical to itself
//   /vehicles/{make}/{model}/roof-racks#{fitment}  the same page, filtered to one vehicle
//   /vehicles/{make}/{model}/hub#{fitment}         the vehicle hub (VLP)               noindex, follow
//
// Not linked from the main prototype. Loaded after the shared scripts and journeys-data.js.
// Every page has <base href="/prototypes/vehicle-journeys/">, so the shared scripts' relative links
// (../_shared/…, ../home/…) resolve the way they do on every other prototype page.

const VJ_LIVE = 'https://www.roofracksgalore.com.au';

// ---- Makes and models with pages in this prototype ------------------------------------------------
const VJ_MODELS = {
  'toyota/hilux': {
    make: 'toyota', makeName: 'Toyota', model: 'hilux', modelName: 'Hilux',
    image: '../_shared/vehicle-toyota-hilux.webp', badge: '../_shared/brand-toyota-badge.png'
  },
  'ford/ranger': {
    make: 'ford', makeName: 'Ford', model: 'ranger', modelName: 'Ranger',
    image: '../_shared/vehicle-ford-ranger.webp', badge: '../_shared/brand-ford-badge.png'
  }
};
// The demo model for each make: an unbuilt model's link lands here (the Store Finder's convention for
// unbuilt store pages), and an unbuilt make lands on Toyota.
const VJ_DEMO_MODEL = { toyota: 'toyota/hilux', ford: 'ford/ranger' };

// ---- URLs ------------------------------------------------------------------------------------------
const vjSlug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const VJ_HREF = {
  makes: () => '/vehicles/roof-racks/',
  make: make => `/vehicles/${make}/roof-racks`,
  page: (make, model, category, fitment) => `/vehicles/${make}/${model}/${category}${fitment ? '#' + fitment : ''}`,
  roofRacks: (key, fitment) => { const m = VJ_MODELS[key]; return VJ_HREF.page(m.make, m.model, 'roof-racks', fitment); },
  hub: (key, fitment) => { const m = VJ_MODELS[key]; return VJ_HREF.page(m.make, m.model, 'hub', fitment); }
};
const vjLive = path => VJ_LIVE + path;

// The page's make / model / category, from the path (/vehicles/ford/ranger/roof-racks). Falls back to
// ?make=&model= so the files still open without the rewrites.
function vjRoute() {
  const parts = location.pathname.split('/').filter(Boolean);
  const q = new URLSearchParams(location.search);
  if (parts[0] === 'vehicles') {
    if (parts.length === 3 && parts[2] === 'roof-racks') return { make: parts[1] };
    if (parts.length === 4) return { make: parts[1], model: parts[2], category: parts[3] };
    return {};
  }
  return { make: q.get('make') || undefined, model: q.get('model') || undefined };
}
const vjFitmentHash = () => decodeURIComponent(location.hash.replace(/^#/, ''));

// ---- Master vehicles (journeys-data.js, from Rackit) ----------------------------------------------
const vjVehicles = key => VJ_RACKIT[key] || [];
const vjFindVehicle = (key, fitment) => vjVehicles(key).find(v => v.fitment === fitment) || null;
const vjYears = v => v.endYear ? `${v.startYear}–${v.endYear}` : `${v.startYear} onwards`;
// "Ford Ranger P703 Wildtrak 4dr Ute", "Raised Roof Rail, 2022 onwards"
const vjVehicleTitle = (key, v) => { const m = VJ_MODELS[key]; return [m.makeName, m.modelName, v.series, v.body].filter(Boolean).join(' '); };
const vjVehicleSpec = v => `${v.roofType}, ${vjYears(v)}`;
const vjVehicleShort = (key, v) => { const m = VJ_MODELS[key]; return [m.makeName, m.modelName, v.series].filter(Boolean).join(' '); };

// Group order and row order: the same rule as the VCLP's table (spec.md §26 item 1).
function vjGroups(key) {
  const groups = {};
  vjVehicles(key).forEach(v => (groups[v.body] = groups[v.body] || []).push(v));
  return Object.entries(groups)
    .sort(([a, ra], [b, rb]) => rb.length - ra.length || (VJ_BODY_SITEWIDE[b] || 0) - (VJ_BODY_SITEWIDE[a] || 0) || a.localeCompare(b))
    .map(([body, list]) => [body, list.slice().sort((x, y) => y.startYear - x.startYear || (y.important - x.important) || x.name.localeCompare(y.name))]);
}

// ---- Hash links under <base> -------------------------------------------------------------------------
// With <base href="/prototypes/vehicle-journeys/">, href="#x" would leave the page for the base URL. Keep
// placeholder "#" links inert and in-page anchors in place (capture phase, so it runs first; other
// handlers still run).
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  const id = a.getAttribute('href').slice(1);
  const target = id && document.getElementById(id);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}, true);

// ---- Breadcrumbs ----------------------------------------------------------------------------------
// trail: [{ label, href }] — the last item is the current page (no link). JSON-LD mirrors it with
// live absolute URLs.
function vjRenderCrumbs(el, ldEl, trail) {
  el.innerHTML = trail.map((s, i) => (i ? ' &gt; ' : '') +
    (s.href && i < trail.length - 1 ? `<a href="${s.href}">${s.label}</a>` : `<span>${s.label}</span>`)).join('');
  if (ldEl) ldEl.textContent = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: trail.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.label,
      ...(s.href ? { item: s.href.startsWith('/') ? vjLive(s.href) : s.href } : {}) }))
  });
}
const VJ_HOME = { label: 'Home', href: '../home/index.html' };

// ---- Fit Finder (Rackit cascade) -----------------------------------------------------------------
// The shared widget's markup (rrgWidgetVehicleFinderHTML) with this prototype's own cascade over the
// Rackit rows: Make → Model → Year (series and years, so two series with the same years, like the
// N70 and N70 SR5, are separate options) → Body Style → Roof Type. The pick is one master vehicle,
// and submit hands its fitment to onSubmit(modelKey, vehicle). Only the Hilux and Ranger have rows.
const VJ_FF_MAKES = [['ford', 'Ford'], ['toyota', 'Toyota']];
const vjOpt = (pairs, placeholder) => `<option value="" selected disabled>${placeholder}</option>` + pairs.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
const vjYearKey = v => `${v.series}|${v.startYear}|${v.endYear || ''}`;
const vjYearLabel = v => `${vjYears(v)}${v.series ? ` (${v.series})` : ''}`;

function vjWireFinder(widget, { make, model, onSubmit }) {
  // A fresh copy drops any listeners the shared scripts attached (the drawer's own cascade).
  const root = widget.cloneNode(true);
  widget.replaceWith(root);
  // The shared widget's light/dark style (Site Admin → Design options), same as the VCLP's. The
  // attribute only opts into the style; the shared cascade is wired by [data-fit-finder-inline], which
  // these widgets don't have.
  root.setAttribute('data-vehicle-finder', '');
  root.dataset.vfStyle = typeof rrgVehicleFinderStyle === 'function' ? rrgVehicleFinderStyle() : 'light';
  const q = sel => root.querySelector(sel);
  const f = { make: q('[data-ff-make]'), model: q('[data-ff-model]'), year: q('[data-ff-field="years"]'),
    body: q('[data-ff-field="bodies"]'), roof: q('[data-ff-field="roofs"]'), submit: q('[data-ff-submit]') };
  const reset = (sel, ph) => { sel.innerHTML = vjOpt([], ph); sel.disabled = true; };
  const key = () => f.make.value && f.model.value ? `${f.make.value}/${f.model.value}` : '';
  const rows = () => vjVehicles(key());
  const match = () => rows().filter(v => vjYearKey(v) === f.year.value && v.body === f.body.value && v.roofType === f.roof.value)[0];
  const sync = () => { f.submit.disabled = !match(); };
  f.make.innerHTML = vjOpt(VJ_FF_MAKES, 'Make');
  f.make.disabled = false;
  f.make.addEventListener('change', () => {
    const models = Object.values(VJ_MODELS).filter(m => m.make === f.make.value).map(m => [m.model, m.modelName]);
    f.model.innerHTML = vjOpt(models, 'Model'); f.model.disabled = false;
    reset(f.year, 'Year'); reset(f.body, 'Body Style'); reset(f.roof, 'Roof Type'); sync();
  });
  f.model.addEventListener('change', () => {
    const seen = new Map();
    rows().slice().sort((a, b) => b.startYear - a.startYear || a.series.localeCompare(b.series))
      .forEach(v => { if (!seen.has(vjYearKey(v))) seen.set(vjYearKey(v), vjYearLabel(v)); });
    f.year.innerHTML = vjOpt([...seen], 'Year'); f.year.disabled = false;
    reset(f.body, 'Body Style'); reset(f.roof, 'Roof Type'); sync();
  });
  f.year.addEventListener('change', () => {
    const bodies = [...new Set(rows().filter(v => vjYearKey(v) === f.year.value).map(v => v.body))];
    f.body.innerHTML = vjOpt(bodies.map(b => [b, b]), 'Body Style'); f.body.disabled = false;
    if (bodies.length === 1) f.body.value = bodies[0];
    f.body.dispatchEvent(new Event('change'));
  });
  f.body.addEventListener('change', () => {
    const roofs = [...new Set(rows().filter(v => vjYearKey(v) === f.year.value && v.body === f.body.value).map(v => v.roofType))];
    f.roof.innerHTML = vjOpt(roofs.map(r => [r, r]), 'Roof Type'); f.roof.disabled = !f.body.value;
    if (roofs.length === 1) f.roof.value = roofs[0];
    sync();
  });
  f.roof.addEventListener('change', sync);
  f.submit.addEventListener('click', () => { const v = match(); if (v) onSubmit(key(), v); });
  if (make) { f.make.value = make; f.make.dispatchEvent(new Event('change')); }
  if (make && model) { f.model.value = model; f.model.dispatchEvent(new Event('change')); }
  return root;
}

// The header's Fit My Vehicle drawer (shared.js) on these pages runs the same Rackit cascade, and
// submits to this page's own rule: roof rack pages → roof rack results, every other page → the hub.
function vjTakeOverDrawer(onSubmit, preset = {}) {
  if (typeof buildFitFinderDrawer !== 'function') return;
  buildFitFinderDrawer();
  const backdrop = document.getElementById('fitFinderDrawerBackdrop');
  const widget = backdrop && backdrop.querySelector('.fit-finder-widget');
  if (!widget) return;
  vjWireFinder(widget, { ...preset, onSubmit: (key, v) => { closeFitFinderDrawer(); onSubmit(key, v); } });
}

// ---- Fitment card (the "Fits your vehicle" card, rrgNoticeCardHTML in cart.js) ----------------------
function vjNoticeHTML(state, label, body, actions = '') {
  const html = rrgNoticeCardHTML(state, label, body, '', 'vj-notice');
  return actions ? html.replace(/<\/div>\s*$/, `<div class="actions">${actions}</div></div>`) : html;
}

// ---- Products per model (demo data) ---------------------------------------------------------------
// fitments = the master vehicles a product fits (Rackit's fitment data in production). Hilux = the
// VPLP's 25 demo products, all N80 4dr Ute Bare Roof (the Backbone spine also fits the N70). Ranger =
// real P703 listings already used elsewhere in the prototype (Roof Racks PLP, cart demos, search).
// A vehicle with nothing tagged shows the no-racks card. url → the Vehicle Specific PDP prototype, so
// every card is a real link in the HTML.
const VJ_PDP = '../vehicle-specific/index.html';
const VJ_IMG = 'https://www.roofracksgalore.com.au/pub/media/catalog/product/';
VJ_HILUX_PRODUCTS.forEach(p => {
  p.url = VJ_PDP;
  p.fitments = ['4dr-ute-n80-bare-roof-2015'].concat(p.id === 'v11' ? ['4dr-ute-n70-bare-roof-2005'] : []);
});
const vjBars = (brand, profile, loadRating, colour, fit) => ({ crossBarQty: 2, vehicleFitType: fit, barProfile: profile, loadRating, colour, brand });
const vjBarSpecs = (weight, profile) => [{ icon: '📏', label: 'Cross Bar Qty', value: '2 Bars' }, { icon: '⚖️', label: 'Product Weight', value: weight }, { icon: '🧱', label: 'Bar Profile', value: profile }];
const VJ_RANGER_BARE = ['4dr-ute-p703-bare-roof-2022'];
const VJ_RANGER_WILDTRAK = ['4dr-ute-p703-wildtrak-raised-roof-rail-2022'];
const VJ_RANGER_PRODUCTS = [
  { id: 'fr1', sku: 'GP01VCF5U', brand: 'Rhino-Rack', brandLogo: '../_shared/brand-rhino-rack.webp', fitments: VJ_RANGER_BARE, url: VJ_PDP,
    name: 'Rhino Rack JC-03225 Heavy Duty RX300H Black 2 Bar Roof Rack for Ford Ranger P703 4dr Ute with Bare Roof (2022 onwards) - Roof Track Mount',
    image: VJ_IMG + 'r/h/rhino-rack-jc-03225-heavy-duty-rx300h-black-2-bar-roof-rack-31af317c6f28_4.jpg',
    price: 549.00, wasPrice: null, rating: 4.7, reviews: 61, ribbon: null, stock: 'in_stock',
    subcategories: ['thru-bars'], vrs: true, fitmentCount: 74, facets: vjBars('Rhino-Rack', 'square', 100, 'black', 'track'),
    specs: vjBarSpecs('9.6kg', 'Heavy Duty'), usps: ['Heavy duty steel-core bars rated to 100kg', 'Track mount to the Ranger factory roof points', 'Takes Rhino-Rack and most third-party accessories'],
    packageItems: [{ qty: '2x', name: 'Rhino Rack Heavy Duty Bar 1500mm' }, { qty: '1x', name: 'Rhino Rack RX300H Leg Kit' }], relevanceRank: 80, newnessRank: 50, salesRank: 82 },
  { id: 'fr2', sku: 'GP02YJR79', brand: 'Yakima', brandLogo: '../_shared/brand-yakima.webp', fitments: VJ_RANGER_BARE, url: VJ_PDP,
    name: 'Yakima LockNLoad Platform A (1240 x 1530 mm) for Ford Ranger P703 4dr Ute with Bare Roof (2022 onwards) - Roof Track Mount',
    image: VJ_IMG + 'y/a/yakima-lnl-platform-a-1240mm-x-1530mm-black-bar-roof-rack-292ec349e70d_14.jpg',
    price: 1649.00, wasPrice: null, rating: 4.7, reviews: 19, ribbon: null, stock: 'in_stock',
    subcategories: ['platform-trays'], vrs: true, fitmentCount: 27,
    facets: { platformStyle: 'flat', vehicleFitType: 'track', plankDirection: 'east-west', barProfile: 'platform', loadRating: 100, colour: 'black', brand: 'Yakima' },
    specs: [{ icon: '📐', label: 'Platform Size (L x W)', value: '1530 x 1240mm' }, { icon: '🧱', label: 'Platform Material', value: 'Aluminium' }, { icon: '🛡️', label: 'Warranty', value: 'Limited Lifetime' }],
    usps: ['LockNLoad modular platform', 'Track mount to the Ranger factory roof points', 'Rated to 100kg on road'],
    packageItems: [{ qty: '1x', name: 'Yakima LockNLoad Platform A 1240 x 1530mm' }, { qty: '1x', name: 'Yakima LockNLoad Track Kit, Ranger P703' }], relevanceRank: 66, newnessRank: 88, salesRank: 58 },
  { id: 'fr3', sku: 'JC-01605', brand: 'Rhino-Rack', brandLogo: '../_shared/brand-rhino-rack.webp', fitments: VJ_RANGER_BARE, url: VJ_PDP,
    name: 'Rhino Rack JC-01605 Pioneer 6 Platform for Ford Ranger P703',
    image: VJ_IMG + 'cache/7523b1877f1a63c7cb82ba8541af57bb/e/7/e775e3debebdc8ba3b70b79f87a0a59466cb68e1b3800433f011a483b3fc2679_1_20.jpg',
    price: 597.52, wasPrice: null, rating: 4.8, reviews: 33, ribbon: 'bestseller', stock: 'in_stock',
    subcategories: ['platform-trays'], vrs: true, fitmentCount: 41,
    facets: { platformStyle: 'tray', vehicleFitType: 'track', plankDirection: 'north-south', barProfile: 'platform', loadRating: 100, colour: 'black', brand: 'Rhino-Rack' },
    specs: [{ icon: '🧱', label: 'Platform Material', value: 'Aluminium' }, { icon: '➡️', label: 'Plank Direction', value: 'North-South' }],
    usps: ['Pioneer 6 aluminium platform', 'Track mount to the Ranger factory roof points', 'Takes the full Pioneer accessory range'],
    packageItems: [{ qty: '1x', name: 'Rhino-Rack Pioneer 6 Platform' }], relevanceRank: 88, newnessRank: 40, salesRank: 90 },
  { id: 'fr4', sku: 'LNL-RL', brand: 'Yakima', brandLogo: '../_shared/brand-yakima.webp', fitments: VJ_RANGER_BARE, url: VJ_PDP,
    name: 'Yakima LockNLoad Platform with RuggedLine HD for Ford Ranger P703',
    image: VJ_IMG + 'cache/7523b1877f1a63c7cb82ba8541af57bb/p/r/primary-image-8005080-1-8005201-1-c68025f9f4f7.jpg',
    price: 467.50, wasPrice: null, rating: 4.6, reviews: 12, ribbon: null, stock: 'in_stock',
    subcategories: ['platform-trays'], vrs: true, fitmentCount: 15,
    facets: { platformStyle: 'flat', vehicleFitType: 'track', plankDirection: 'east-west', barProfile: 'platform', loadRating: 100, colour: 'black', brand: 'Yakima' },
    specs: [{ icon: '🧱', label: 'Platform Material', value: 'Aluminium' }],
    usps: ['LockNLoad platform with RuggedLine HD spine', 'Track mount to the Ranger factory roof points', 'Rated to 100kg on road'],
    packageItems: [{ qty: '1x', name: 'Yakima LockNLoad Platform with RuggedLine HD' }], relevanceRank: 60, newnessRank: 70, salesRank: 50 },
  { id: 'fr5', sku: 'GP01V7AE6', brand: 'Rhino-Rack', brandLogo: '../_shared/brand-rhino-rack.webp', fitments: VJ_RANGER_BARE, url: VJ_PDP,
    name: 'Rhino Rack JC-03543 Reconn-Deck 2 Bar Ute Tub System for Ford Ranger P703 4dr Ute with Bare Roof (2022 onwards)',
    image: VJ_IMG + 'r/h/rhino-rack-jc-03543-reconn-deck-2-bar-ute-tub-system-for-ford-ranger-p703-4dr-ute-with-bare-roof-2022-onwards-ute-tub-custom-point-mount-view-1-9ed4629f623d.jpg',
    price: 740.20, wasPrice: 780.00, rating: 4.6, reviews: 17, ribbon: null, stock: 'in_stock',
    subcategories: ['tub-racks'], vrs: true, fitmentCount: 22, facets: vjBars('Rhino-Rack', 'square', 100, 'black', 'custom'),
    specs: vjBarSpecs('11.2kg', 'Reconn-Deck'), usps: ['Two Reconn-Deck bars across the ute tub', 'Mounts to the P703 tub with the RCP base kit', 'Keeps the tub usable underneath'],
    packageItems: [{ qty: '2x', name: 'Rhino Rack 1650mm Reconn Deck Bar Kit - RDB165' }, { qty: '1x', name: 'Rhino Rack RCP Base Kit - RCP86-BK' }, { qty: '1x', name: 'Rhino Rack RX300 High Locking Leg x4' }], relevanceRank: 50, newnessRank: 60, salesRank: 44 },
  { id: 'fr6', sku: 'GP03QU54E', brand: 'Thule', brandLogo: '../_shared/brand-thule.webp', fitments: VJ_RANGER_WILDTRAK, url: VJ_PDP,
    name: 'Thule 7104 WingBar Evo Black 2 Bar Roof Rack for Ford Ranger P703 Wildtrak 4dr Ute with Raised Roof Rail (2022 onwards) - Roof Raised Rail Mount',
    image: VJ_IMG + 't/h/thule-wingbar-evo-black-2-bar-roof-rack-32d1a272e6b4_611.jpg',
    price: 499.85, wasPrice: 529.95, rating: 4.9, reviews: 38, ribbon: 'staffpick', stock: 'in_stock',
    subcategories: ['thru-bars'], vrs: true, fitmentCount: 52, facets: vjBars('Thule', 'wing', 100, 'black', 'clamp'),
    specs: vjBarSpecs('7.8kg', 'Wing'), usps: ['Quiet WingBar Evo aero bars', 'Clamps to the Wildtrak raised roof rails', 'Rated to 100kg'],
    packageItems: [{ qty: '1x', name: 'Thule 711420 Black WingBar Evo, 135cm 2-pack' }, { qty: '1x', name: 'Thule Evo Raised Rail legs (4-pack) 710410' }], relevanceRank: 90, newnessRank: 70, salesRank: 86 },
  { id: 'fr7', sku: 'GP03T5R37', brand: 'Thule', brandLogo: '../_shared/brand-thule.webp', fitments: VJ_RANGER_WILDTRAK, url: VJ_PDP,
    name: 'Thule WingBar Evo Silver 2 Bar Roof Rack for Ford Ranger P703 Wildtrak 4dr Ute with Raised Roof Rail (2022 onwards) - Roof Raised Rail Mount',
    image: VJ_IMG + 't/h/thule-wingbar-evo-silver-2-bar-roof-rack-e97be109e5f2_573.jpg',
    price: 479.95, wasPrice: null, rating: 4.8, reviews: 22, ribbon: null, stock: 'in_stock',
    subcategories: ['thru-bars'], vrs: true, fitmentCount: 31, facets: vjBars('Thule', 'wing', 100, 'silver', 'clamp'),
    specs: vjBarSpecs('7.8kg', 'Wing'), usps: ['Quiet WingBar Evo aero bars', 'Clamps to the Wildtrak raised roof rails', 'Rated to 100kg'],
    packageItems: [{ qty: '1x', name: 'Thule 711410 Silver WingBar Evo, 135cm 2-pack' }, { qty: '1x', name: 'Thule Evo Raised Rail legs (4-pack) 710410' }], relevanceRank: 70, newnessRank: 66, salesRank: 60 },
  { id: 'fr8', sku: 'GP0355TKB', brand: 'Thule', brandLogo: '../_shared/brand-thule.webp', fitments: VJ_RANGER_WILDTRAK, url: VJ_PDP,
    name: 'Thule 7204 WingBar Edge Black 2 Bar Roof Rack for Ford Ranger P703 Wildtrak 4dr Ute with Raised Roof Rail (2022 onwards)',
    image: VJ_IMG + 't/h/thule-wingbar-edge-black-2-bar-roof-rack-229bd8a0bc67_63.jpg',
    price: 579.95, wasPrice: 580.95, rating: 4.8, reviews: 14, ribbon: null, stock: 'in_stock',
    subcategories: ['thru-bars'], vrs: true, fitmentCount: 18, facets: vjBars('Thule', 'wing', 100, 'black', 'clamp'),
    specs: vjBarSpecs('7.2kg', 'Wing'), usps: ['Low-profile WingBar Edge bars sit close to the rails', 'Clamps to the Wildtrak raised roof rails', 'Rated to 100kg'],
    packageItems: [{ qty: '2x', name: 'Thule 721420 Black WingBar Edge, 95cm' }, { qty: '1x', name: 'Thule Edge Raised Rail legs (4-pack) 720400' }], relevanceRank: 76, newnessRank: 64, salesRank: 70 }
];
const VJ_PRODUCTS = { 'toyota/hilux': VJ_HILUX_PRODUCTS, 'ford/ranger': VJ_RANGER_PRODUCTS };
const vjProductsFor = (key, fitment) => (VJ_PRODUCTS[key] || []).filter(p => !fitment || p.fitments.includes(fitment));
