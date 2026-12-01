// Roof Racks Galore — PLP / VPLP shared engine (docs/plp/plp-spec.md)
// Loaded only by prototypes/plp/ and prototypes/vplp/, alongside shared.js/mega-menu.js/
// admin-panel.js/session-state.js — mirrors those pages' header/footer/session-state exactly
// (see plp-spec.md Section 0), but everything in this file is new: neither the 5 PDP
// templates nor the Vehicle Category Landing Page have a filterable listing grid.
//
// Each page defines its own data as `window.PLP_CONFIG` (same convention as the PDP
// templates' own inline VEHICLE_PRODUCT/FIT_GALLERY_PHOTOS blocks) — this file is the one
// generic engine both templates run against. See plp-spec.md Section 13: not a separate
// template per category, one engine + per-page config.

const PLP_PAGE_SIZE = 12;

// ---- Facet matching -------------------------------------------------------
// Two comparison modes: 'eq' (exact match — colour, brand, vehicle fit type, plank
// direction, bar profile, platform style) and 'atleast' (the demo's real-world shorthand for
// "this option's requirement is satisfied by anything at or above it" — a bike rack rated
// for 4 bikes also satisfies a "I need to carry 2" filter, a 100kg-rated rack also satisfies
// a 75kg requirement). Config-driven per plp-spec.md Section 6's "real configurable
// structure, not a hardcoded one-off list" instruction.
function plpValueMatches(product, facetKey, facetDef, selectedValue) {
  // 'range' (search-results Price filter, docs/search-results/search-results-spec.md Section
  // 4) compares product.price directly rather than a product.facets[] entry — the only facet
  // mode that reads off the product itself instead of its facets map, since price already
  // exists as a top-level field everywhere (plpPriceHTML) and duplicating it into facets would
  // just be a second source of truth to keep in sync.
  // 'stock' — the Availability filter (spec.md §14.1), reads product.stock + the Phase 2
  // store stock directly rather than a facets[] copy, same reasoning as 'range' below.
  if (facetDef.mode === 'stock') return rrgAvailabilityMatches(product.stock, plpStoreStock(product), selectedValue);
  if (facetDef.mode === 'range') {
    const [min, max] = String(selectedValue).split('-').map(Number);
    const price = product.price || 0;
    return price >= min && (Number.isNaN(max) ? true : price <= max);
  }
  const v = (product.facets || {})[facetKey];
  if (v === undefined) return false;
  if (facetDef.mode === 'atleast') return Number(v) >= Number(selectedValue);
  // A product can carry more than one value for a facet (Roof Boxes: a box listed under both
  // X Large and Low Profile on the live site) — matches if any of them is the selected one.
  if (Array.isArray(v)) return v.some(x => String(x) === String(selectedValue));
  return String(v) === String(selectedValue);
}

// activeSubsubcat: nav-depth Level 3 (2026-09-18 design review item 39/40 — icon cards inside
// the results grid, under a Level 2 tab that has `children`). Kept separate from activeSubcat
// rather than folded into it, since Level 2 tabs must stay persistent/highlighted regardless
// of which (if any) Level 3 card is selected under them — see plpRenderShopBy(), which only
// ever reads activeSubcat.
function plpMatchesShopBy(product, activeSubcat, activeSubsubcat) {
  if (activeSubcat && activeSubcat !== 'all' && !(product.subcategories || []).includes(activeSubcat)) return false;
  if (activeSubsubcat && !(product.subcategories || []).includes(activeSubsubcat)) return false;
  return true;
}

// ==== Region-aware config (2026-11-18, Brenton — spec.md §32) ================================
// One page serves AU, NZ and UK (?region= / the header flag menu, shared.js currentRegion), and
// some categories differ by region: the UK has no hitch receivers, so Bike Racks drops the Hitch
// tab, hitch-only products and the ute tub / spare wheel children there. All opt-in, so pages
// that set none of these fields behave exactly as before:
//   shopBy[] / children[] / facet / option  .regions: ['AU','NZ']   — only shown in those regions
//   any entry  .labelByRegion / .headingByRegion: { UK: '…' }       — per-region wording
//   PLP_CONFIG.regionExclude: { UK: { subcategories: [...] } }       — products hidden per region
//   PLP_CONFIG.featuredProductByRegion: { UK: product }              — sidebar Featured Product
//   PLP_CONFIG.documentTitle: 'Roof Boxes'                          — "Roof Boxes | {region brand}" tab title
// Production: each region is its own Magento website, so this is just per-store category/attribute
// config — none of it needs to be a runtime switch there.
function plpRegion() {
  return typeof currentRegion !== 'undefined' && currentRegion ? currentRegion : 'AU';
}
function plpInRegion(entry) {
  return !entry || !entry.regions || entry.regions.includes(plpRegion());
}
function plpRegionText(entry, field = 'label') {
  if (!entry) return '';
  const by = entry[field + 'ByRegion'];
  return (by && by[plpRegion()]) || entry[field];
}
// Tab title per region (2026-11-18, Brenton — QA item 7): PLP_CONFIG.documentTitle: 'Roof Boxes' gives
// "Roof Boxes | Roof Racks Galore" in AU/NZ and "Roof Boxes | The Roof Box Company" in the UK. Opt-in;
// pages without it keep their static <title>. Production: each Magento store sets its own title.
function plpApplyDocumentTitle() {
  const t = window.PLP_CONFIG && window.PLP_CONFIG.documentTitle;
  if (t && typeof rrgBrandName === 'function') document.title = `${t} | ${rrgBrandName(plpRegion())}`;
}
function plpProductInRegion(product) {
  const ex = ((window.PLP_CONFIG && window.PLP_CONFIG.regionExclude) || {})[plpRegion()];
  if (!ex || !ex.subcategories) return true;
  return !(product.subcategories || []).some(s => ex.subcategories.includes(s));
}

function plpMatchesFiltersExcept(product, activeFilters, exceptFacetKey, activeSubcat, activeSubsubcat) {
  if (!plpProductInRegion(product)) return false;
  // Hidden rack_range filter (plpApplyRackRangeUrl): here so the tabs' and sidebar's counts follow it too.
  if (!plpHiddenMatch(product)) return false;
  if (!plpMatchesShopBy(product, activeSubcat, activeSubsubcat)) return false;
  // Search-results page only (cfg.isSearch) — gated here, the single choke point both
  // plpFilteredSortedProducts() and every filter option's live count (plpFilterGroupHTML) run
  // through, so a query like "roof rack" narrows the product pool BEFORE facet counts are
  // computed, not just the final grid. Doing this in plpFilteredSortedProducts alone would have
  // left the sidebar showing counts against the whole catalogue instead of the search matches.
  const cfg = window.PLP_CONFIG;
  if (cfg && cfg.isSearch && !plpSearchQueryMatches(product, plpState.searchQuery)) return false;
  if (!plpMatchesVehicleFilter(product)) return false;
  return Object.keys(activeFilters).every(facetKey => {
    if (facetKey === exceptFacetKey) return true;
    const selected = activeFilters[facetKey];
    if (!selected || !selected.size) return true;
    const facetDef = plpFacetDefByKey(facetKey);
    return [...selected].some(val => plpValueMatches(product, facetKey, facetDef, val));
  });
}

// Brand pages' "Fits your {vehicle} ×" chip (cfg.vehicleFilter, docs/brand/brand-spec.md
// Section 4): on by default whenever a vehicle is set. It only narrows products that carry
// fitment (fitsVehicle: racks, fitting kits, bars/legs sold per vehicle, backbones); everything
// else stays in, since RRG has no fitment data for it (plp-spec.md §2). Runs inside
// plpMatchesFiltersExcept so the sidebar counts follow it too.
function plpVehicleFilterActive() {
  const cfg = window.PLP_CONFIG;
  return !!(cfg && cfg.vehicleFilter && !plpState.vehicleFilterOff && plpSessionVehicleKey());
}
function plpMatchesVehicleFilter(product) {
  if (!plpVehicleFilterActive()) return true;
  return !product.fitsVehicle || product.fitsVehicle === plpSessionVehicleKey();
}
function plpRenderVehicleChip() {
  const el = document.getElementById('plpVehicleChip');
  if (!el) return;
  const v = typeof rrgVehicle === 'function' ? rrgVehicle() : null;
  const cfg = window.PLP_CONFIG;
  if (!cfg.vehicleFilter || !v) { el.hidden = true; el.innerHTML = ''; return; }
  const model = rrgVehicleModel(v);
  const tip = `Roof racks and fitting parts are matched to your ${model}. Other products don't depend on your vehicle.`;
  el.hidden = false;
  el.innerHTML = plpState.vehicleFilterOff
    ? `<span>Showing ${cfg.vehicleChipAllLabel || `every ${cfg.brandName || ''} product`}.</span> <button type="button" class="plp-vehicle-chip-link" data-vehicle-chip="on">Show only what fits your ${model}</button>`
    : `<span class="plp-vehicle-chip">Fits your ${v.label}${plpFilterTooltipHTML(tip)}<button type="button" data-vehicle-chip="off" aria-label="Show every product, not just what fits your ${model}">&times;</button></span>`;
  el.querySelector('[data-vehicle-chip]').addEventListener('click', e => {
    plpState.vehicleFilterOff = e.currentTarget.dataset.vehicleChip === 'off';
    plpState.page = 1;
    plpState.visibleCount = PLP_PAGE_SIZE;
    plpRenderFilters();
    plpRenderResults();
  });
  el.querySelectorAll('.plp-filter-tooltip').forEach(t => t.addEventListener('click', e => e.preventDefault()));
}

function plpFacetDefByKey(key) {
  const cfg = window.PLP_CONFIG;
  const all = [...cfg.facets.priority, ...cfg.facets.standard];
  return all.find(f => f.key === key) || {};
}

// ---- State ------------------------------------------------------------
const plpState = {
  activeSubcat: 'all',
  activeSubsubcat: null, // nav-depth Level 3 (2026-09-18 review item 39/40) — see plpMatchesShopBy()
  activeFilters: {},     // { facetKey: Set(values) }
  view: 'grid',          // 'grid' | 'list' — reset from PLP_CONFIG.defaultView on init
  searchQuery: '',       // search-results page only, from PLP_CONFIG.initialQuery on init
  searchScope: 'products', // search-results page only: 'products' | 'pages' | 'articles' | 'brands' (the heading's switcher)
  scopeTab: '',          // search-results page, non-Products views only — see plpScopeDef()
  scopeFilters: {},      // { facetKey: Set(values) }, non-Products views only
  scopeSort: 'relevance', // 'relevance' | 'az', non-Products views only
  gridCols: 3,           // cards per row on desktop grid (3 signed off 2026-09-18) — used to place the merch tile after row 1
  sort: 'relevance',
  page: 1,               // desktop numbered pagination
  visibleCount: PLP_PAGE_SIZE, // mobile "show more" cumulative count
  compareEnabled: false, // Demo State Panel toggle, off by default (spec Section 12)
  ribbonsEnabled: false, // Demo State Panel toggle, off by default even in Phase 2 (Brenton, 2026-09-29)
  compareSelected: [],   // up to 2 product ids
  vehicleFilterOff: false, // brand pages: the shopper cleared "Fits your {vehicle}" (plpRenderVehicleChip)
  rackRange: null,       // hidden rack_range slug from the URL (plpApplyRackRangeUrl), never a visible filter
  rackRangeAccessory: '', // the accessory whose Compatibility tab linked here, for the context line
  compatWith: null       // Roof Racks PLP: hidden ?compatible_with=<accessory sku>, every rack range it fits (spec.md §34)
};

// ---- Hidden rack_range filter (2026-11-30, compat → PLP click-through) --------------------------------
// An accessory's Compatibility tab links each compatible rack range to the Roof Racks PLP as
//   plp-roof-racks/index.html?rack_range=<slug>&accessory=<name>&region=<au|nz|uk>[&vehicle=<key>][&fit=all]
// rack_range is a hidden Magento select attribute (cascaded from bars/platforms to rack sets and vehicle rack
// sets): it narrows the products like a filter but never shows in the sidebar or as a removable chip. A context
// line above the grid names it instead, with a Clear link back to the plain PLP. Tabs, L4 filters, sort and the
// "Fits your {vehicle}" chip all keep working on top of it. vehicle= sets the session vehicle (the link carries
// the shopper's); fit=all opens with the vehicle chip off (the 0-results state's "see all" link).
function plpApplyRackRangeUrl() {
  const cfg = window.PLP_CONFIG;
  if (!cfg || !(cfg.rackRanges || cfg.compatAccessories)) return;
  const q = new URLSearchParams(location.search);
  const slug = (q.get('rack_range') || '').toLowerCase();
  const ranges = cfg.rackRanges || (typeof RRG_RACK_RANGES !== 'undefined' ? RRG_RACK_RANGES : {});
  if (ranges[slug]) { plpState.rackRange = slug; plpState.rackRangeAccessory = q.get('accessory') || ''; }
  // Accessory -> racks (2026-12-01): only when no single range was asked for, and only for an accessory with data.
  const sku = q.get('compatible_with');
  if (cfg.rackRanges && !plpState.rackRange && sku && typeof rrgCompatHasData === 'function' && rrgCompatHasData(sku)) {
    plpState.compatWith = sku; plpState.rackRangeAccessory = q.get('accessory') || RRG_COMPAT_DATA[sku].product;
  }
  const v = q.get('vehicle');
  if (v && typeof rrgSetVehicle === 'function' && (v === 'none' || (typeof RRG_VEHICLES !== 'undefined' && RRG_VEHICLES[v]))) rrgSetVehicle(v);
  if (q.get('fit') === 'all') plpState.vehicleFilterOff = true;
}
function plpRackRangeName() {
  const cfg = window.PLP_CONFIG;
  const ranges = cfg.rackRanges || (typeof RRG_RACK_RANGES !== 'undefined' ? RRG_RACK_RANGES : {});
  const r = plpState.rackRange && ranges[plpState.rackRange];
  return r ? r.name : '';
}
// Is a hidden compatibility filter on (rack_range or compatible_with)?
const plpHiddenFilterOn = () => !!(plpState.rackRange || plpState.compatWith);
// A product's compatibility under the hidden filter: { status, adapter } or null (not known / not in it).
//   Roof Racks PLP, compatible_with:  the accessory's result on the rack's range
//   Accessory PLP, rack_range:        the accessory's result on the range (cfg.compatAccessories)
function plpCompatOf(product) {
  const cfg = window.PLP_CONFIG;
  if (plpState.compatWith) return product.rackRange ? rrgCompatForRange(plpState.compatWith, product.rackRange) : null;
  if (plpState.rackRange && cfg.compatAccessories) {
    const sku = product.compatSku || product.sku;
    return rrgCompatForRange(sku, plpState.rackRange, rrgCompatInCart(sku));
  }
  return null;
}
// The hidden filter alone (no tabs, sidebar or vehicle): what the empty states test against.
// Roof Racks PLP + rack_range: the rack is in the range. Otherwise: a known yes, or yes with an adapter.
function plpHiddenMatch(product) {
  if (!plpHiddenFilterOn()) return true;
  if (plpState.rackRange && window.PLP_CONFIG.rackRanges) return product.rackRange === plpState.rackRange;
  const c = plpCompatOf(product);
  return !!c && c.status !== 'no';
}
// "Fits with the … adapter" on a card the hidden filter lets in only with an adapter.
function plpCompatNoteHTML(product) {
  const c = plpHiddenFilterOn() && plpCompatOf(product);
  if (!c || c.status !== 'adapter' || !c.adapter) return '';
  return `<p class="plp-compat-note">Fits with the ${rrgEsc(rrgShortName(c.adapter.name))}</p>`;
}
// This page's URL with the hidden filter kept and the given params changed (null removes one).
function plpRackRangeUrl(changes) {
  const q = new URLSearchParams(location.search);
  Object.entries(changes).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v)));
  return `${location.pathname}?${q}`;
}
const plpClearHiddenHref = () => { const region = new URLSearchParams(location.search).get('region'); return `${location.pathname}${region ? `?region=${encodeURIComponent(region)}` : ''}`; };
function plpRenderRangeContext() {
  const el = document.getElementById('plpRangeContext');
  if (!el) return;
  const cfg = window.PLP_CONFIG;
  const name = plpRackRangeName(), acc = plpState.rackRangeAccessory;
  let what = '';
  if (plpState.compatWith) what = `Racks compatible with <strong>${rrgEsc(acc)}</strong>`;
  else if (name && cfg.compatAccessories) what = `${rrgEsc(cfg.compatNoun || 'Accessories')} compatible with <strong>${rrgEsc(name)}</strong>`;
  else if (name) what = acc
    ? `Racks compatible with <strong>${rrgEsc(acc)}</strong> <span class="plp-range-dash">&ndash;</span> <strong>${rrgEsc(name)}</strong>`
    : `Racks in the <strong>${rrgEsc(name)}</strong> range`;
  el.hidden = !what;
  el.innerHTML = what ? `<span>${what}</span><a href="${plpClearHiddenHref()}" class="plp-range-clear">Clear</a>` : '';
}
// The hidden filter has products, just none for the session vehicle: say so and offer them without the vehicle.
function plpRackRangeVehicleEmpty() {
  if (!plpHiddenFilterOn() || !plpVehicleFilterActive()) return false;
  return !window.PLP_CONFIG.products.some(p => plpProductInRegion(p) && plpHiddenMatch(p) && plpMatchesVehicleFilter(p));
}

function plpFilteredSortedProducts() {
  const cfg = window.PLP_CONFIG;
  let list = cfg.products.filter(p => plpMatchesFiltersExcept(p, plpState.activeFilters, null, plpState.activeSubcat, plpState.activeSubsubcat));
  const sorters = {
    relevance: (a, b) => (b.relevanceRank || 0) - (a.relevanceRank || 0),
    price_low: (a, b) => a.price - b.price,
    price_high: (a, b) => b.price - a.price,
    newest: (a, b) => (b.newnessRank || 0) - (a.newnessRank || 0),
    bestselling: (a, b) => (b.salesRank || 0) - (a.salesRank || 0),
    rating: (a, b) => b.rating - a.rating,
    // Clearance (2026-10-09): biggest % off first — offered via PLP_CONFIG.sortOptions.
    saving: (a, b) => plpSavePct(b) - plpSavePct(a)
  };
  const sorter = sorters[plpState.sort] || sorters.relevance;
  // Search page, Relevance sort, vehicle set (2026-09-24 meeting): products that fit the session
  // vehicle first, then non-vehicle-specific products, then products for other vehicles —
  // relevance order within each tier. Only Relevance: an explicit price/rating sort is the
  // shopper asking for that order, so it's left alone.
  // Brand pages with "Fits your {vehicle}" on (brand-spec.md §4) tier the same way, so "Shop Thule
  // for my Hilux" opens on the Hilux racks rather than wherever they sit in the live order.
  const vehicleKey = cfg.isSearch || plpVehicleFilterActive() ? plpSessionVehicleKey() : null;
  if (plpState.sort === 'relevance' && vehicleKey) {
    const tier = p => { const fit = plpProductFit(p); return fit === vehicleKey ? 0 : (!fit ? 1 : 2); };
    return list.slice().sort((a, b) => (tier(a) - tier(b)) || sorter(a, b));
  }
  return list.slice().sort(sorter);
}

// ==== SHOP BY row ============================================================
// Real build: each tile is its own fixed URL (plp-spec.md Section 5) — this demo simulates
// that navigation in-page (swap the result set, reset paging) rather than an AJAX in-place
// filter, since there's no second real page to link to. "Show All" is always the first tile in
// the row itself (not a separate link above it) so the whole row reads as one tab strip with a
// permanent "all" tab, per the Figma reference.
// Since 2026-10-06 (Brenton, after the Buying Guide's "Shop These Racks" landed here with filters
// in the URL) the tabs work like the Search page's: each shows a count that follows the active
// filters, and switching tab KEEPS the filters (production: carry them over in the tab's URL), so
// the number on a tab is the number you get. They used to clear every filter.
function plpSelectSubcat(key) {
  plpState.activeSubcat = key;
  plpState.activeSubsubcat = null;
  plpState.page = 1;
  plpState.visibleCount = PLP_PAGE_SIZE;
  plpRenderShopBy();
  plpRenderFilters();
  plpRenderResults();
  plpRenderFAQ();
  plpRenderCategoryContent();
}

// Level 3 icon-card selection — toggles (click again to clear), leaves the Level 2 tab row
// untouched (see plpMatchesShopBy()'s comment on why activeSubsubcat is a separate field).
function plpSelectSubsubcat(key, parentKey) {
  // A Level 4 card (parentKey set) toggles back to its Level 3 parent, not to nothing.
  plpState.activeSubsubcat = plpState.activeSubsubcat === key ? (parentKey || null) : key;
  plpState.page = 1;
  plpState.visibleCount = PLP_PAGE_SIZE;
  plpRenderResults();
  plpRenderFAQ();
  plpRenderCategoryContent();
}

// ==== Category content (heading/description/hero image/breadcrumb), 2026-09-21 =============
// Each SHOP BY tab is its own real URL in production (see plpRenderShopBy()'s comment) — so
// switching Level 2/3 tabs needs to change everything a real category page navigation would
// change, not just re-filter the results grid. Level 2/3 entries in PLP_CONFIG.shopBy/children
// can each carry heading/description/breadcrumbLabel/heroImage; PLP_CONFIG.categoryRoot holds
// the same fields for the "Show All" / no-tab-selected state. Falls back up the chain (L3 → L2
// → categoryRoot) for any field a given tab doesn't override.
function plpActiveTabChain() {
  const cfg = window.PLP_CONFIG;
  const l2 = plpState.activeSubcat && plpState.activeSubcat !== 'all'
    ? (cfg.shopBy || []).find(t => t.key === plpState.activeSubcat)
    : null;
  // activeSubsubcat holds the DEEPEST selected key (a Level 3 card, or a Level 4 card under it) so
  // product matching/counts stay one key; the Level 3 card is whichever child owns it (2026-11-25).
  const sub = plpState.activeSubsubcat;
  const l3 = l2 && l2.children ? l2.children.find(c => c.key === sub || (c.children || []).some(x => x.key === sub)) : null;
  const l4 = l3 && l3.children ? l3.children.find(x => x.key === sub) : null;
  return { l2, l3, l4 };
}

function plpActiveCategoryImage() {
  const cfg = window.PLP_CONFIG;
  const { l2, l3, l4 } = plpActiveTabChain();
  return (l4 && l4.heroImage) || (l3 && l3.heroImage) || (l2 && l2.heroImage) || (cfg.categoryRoot && cfg.categoryRoot.heroImage) || cfg.categoryImage || null;
}

// Breadcrumb trail, fully rebuilt on every tab change (real build: a distinct URL per tile
// carries its own breadcrumb; this demo rebuilds the one crumb element in-page instead).
// cfg.breadcrumbRoot holds the page's own fixed leading segments (just "Home" for a standard
// category page; the full vehicle path for a VRS page like vplp, since a VRS category is
// always scoped to the vehicle first — see vplp's own PLP_CONFIG comment). categoryRoot and any
// selected Level 2/3 tab are appended after that as the dynamic, tab-driven segments.
function plpRenderBreadcrumb() {
  const cfg = window.PLP_CONFIG;
  const trail = document.getElementById('plpCrumbTrail');
  if (!trail) return;
  const { l2, l3, l4 } = plpActiveTabChain();
  const segments = [
    ...(cfg.breadcrumbRoot || [{ label: 'Home' }]),
    { label: (cfg.categoryRoot && cfg.categoryRoot.breadcrumbLabel) || cfg.categoryKey },
    ...(l2 ? [{ label: plpRegionText(l2, 'breadcrumbLabel') || plpRegionText(l2) }] : []),
    ...(l3 ? [{ label: plpRegionText(l3, 'breadcrumbLabel') || plpRegionText(l3) }] : []),
    ...(l4 ? [{ label: plpRegionText(l4, 'breadcrumbLabel') || plpRegionText(l4) }] : [])
  ];
  trail.innerHTML = segments.map((seg, i) => {
    const isLast = i === segments.length - 1;
    const sep = i > 0 ? ' &gt; ' : '';
    return sep + (isLast ? `<span id="plpCrumbLast">${seg.label}</span>` : `<a href="${seg.href || '#'}">${seg.label}</a>`);
  }).join('');
}

// Heading/description swap across both hero states. Both H1s start "Shop" (2026-10-02, Brenton):
// "Shop {category} for your {vehicle}" with a vehicle, "Shop {category}" without.
// cfg.vehicleHeadingSuffix is appended to the Vehicle-Set state's H1 only: "for your {vehicle}" on
// PLP/Camping ({vehicle} = the session vehicle's name), or the VPLP's own fixed vehicle spec.
function plpRenderCategoryContent() {
  const cfg = window.PLP_CONFIG;
  if (!cfg.categoryRoot) return;
  const { l2, l3, l4 } = plpActiveTabChain();
  const active = l4 || l3 || l2 || cfg.categoryRoot;
  const heading = plpRegionText(active, 'heading') || plpRegionText(active) || cfg.categoryRoot.heading;
  const description = active.description || cfg.categoryRoot.description;
  const sessionVehicle = typeof rrgVehicle === 'function' ? rrgVehicle() : null;
  const suffix = cfg.vehicleHeadingSuffix ? ` ${cfg.vehicleHeadingSuffix.replace('{vehicle}', sessionVehicle ? sessionVehicle.label : 'vehicle')}` : '';
  const setH1 = document.querySelector('#plpHeroVehicleSet h1');
  const simpleH1 = document.querySelector('#plpHeroSimple h1');
  if (setH1) setH1.textContent = `Shop ${heading}${suffix}`;
  if (simpleH1) simpleH1.textContent = `Shop ${heading}`;
  // cfg.heroFromContent (2026-11-18, Brenton — spec.md §32): the hero paragraph is per-region
  // copy generated into the page's HTML from content/{region}/*.json (tools/build-plp-content.mjs)
  // and stays the category text on every tab — the per-tab copy lives in the Shop By advice
  // panel instead, so the two never repeat each other. Don't overwrite it here.
  if (!cfg.heroFromContent) document.querySelectorAll('#plpHeroVehicleSet > div > p, #plpHeroSimple > div > p').forEach(p => { p.textContent = description; });
  plpRenderBreadcrumb();
  plpApplyCategoryImage();
  plpApplyHeroReadMore();
  plpRenderPackageBanner();
}

// Package Deal banner (2026-10-29, Brenton — our take on roofbox.co.uk's package-deal banner on
// eligible bike carrier categories): a thin full-width strip under the Shop By tabs, above the
// results toolbar (moved from above Shop By, Brenton 2026-10-29). Phase 2 with the rest of Package Deal. Which categories get it: PLP_CONFIG
// packageBanner (a qualifying package category, e.g. 'roof-bike'), set on categoryRoot or a Shop By
// tab; a tab inherits its parent's, and `packageBanner: false` switches it off (brackets, spares…).
// Production: a per-category yes/no attribute plus the category's package category.
const PLP_PKG_ICONS = { rack: 'roof-racks.png', 'roof-bike': 'bike-racks.png', 'roof-box': 'roof-boxes-cargo.png', 'rooftop-tent': 'roof-top-type.png' };
// Photo override where the Shop by Category tile doesn't show the deal (bike-racks.webp is a
// tow-bar rack; this one is a bike on a roof rack).
const PLP_PKG_PHOTOS = { 'roof-bike': 'brands/rockymounts-hero.jpg' };
function plpRenderPackageBanner() {
  document.getElementById('plpPkgBanner')?.remove();
  const cfg = window.PLP_CONFIG;
  const shopBy = document.querySelector('main .plp-shopby');
  if (!shopBy || typeof rrgPackageOn !== 'function' || !rrgPackageOn()) return;
  const { l2, l3 } = plpActiveTabChain();
  const chain = [l3, l2, cfg.categoryRoot].filter(Boolean);
  const cat = chain.map(t => t.packageBanner).find(v => v !== undefined);
  if (!cat || !RRG_PACKAGE_DEAL.qualifying[cat]) return;
  const rates = cfg.products.filter(p => p.pkgCategory === cat).map(p => rrgPackageRate({ brand: p.brand, pkgCategory: cat }));
  if (!rates.length) return;
  const hi = Math.max(...rates);
  const pct = rrgPctLabel(hi);
  const upTo = Math.min(...rates) < hi ? 'up to ' : '';
  // packageBannerLabel: a clearer word than the category's own ("carrier" → "kayak & SUP carrier").
  const label = chain.map(t => t.packageBannerLabel).find(Boolean) || RRG_PACKAGE_CATEGORY_LABEL[cat];
  // Photo: this page's own entry in the drawer's category banners (snow vs water share a category).
  const tiles = RRG_PACKAGE_CATEGORY_PLP[cat] || [];
  const tile = tiles.find(([, href]) => location.pathname.includes('/' + href.split('/')[0] + '/')) || tiles[0];
  const photo = PLP_PKG_PHOTOS[cat] || (tile && `category-tiles/${tile[2]}.webp`);
  const icon = key => PLP_PKG_ICONS[key]
    ? `<span class="plp-pkg-banner-item"><img src="${RRG_PROTO}_shared/icons/${PLP_PKG_ICONS[key]}" alt=""><span>${RRG_PACKAGE_CATEGORY_LABEL[key]}</span></span>`
    : `<span class="plp-pkg-banner-item is-text"><span>${label}</span></span>`;
  shopBy.insertAdjacentHTML('afterend', `
    <aside class="plp-pkg-banner" id="plpPkgBanner" role="button" tabindex="0" aria-label="${RRG_PACKAGE_DEAL.name}: save ${upTo}${pct} on any ${label} bought with a roof rack" data-pkg-cat="${cat}" data-pkg-label="${label}">
      ${photo ? `<span class="plp-pkg-banner-photo" style="background-image:url('${RRG_PROTO}_shared/${photo}')"></span>` : ''}
      <div class="plp-pkg-banner-copy">
        <span class="plp-pkg-banner-eyebrow">Roof rack + ${label}</span>
        <strong class="plp-pkg-banner-title">${RRG_PACKAGE_DEAL.name}s</strong>
        <span class="plp-pkg-banner-sub">Save ${upTo}${pct} on any ${label} bought with a roof rack</span>
      </div>
      <div class="plp-pkg-banner-sum" aria-hidden="true">
        ${icon('rack')}<span class="plp-pkg-banner-op">+</span>${icon(cat)}<span class="plp-pkg-banner-op">=</span>
      </div>
      <span class="plp-pkg-banner-save"><small>Save${upTo ? ' up to' : ''}</small>${pct}</span>
    </aside>`);
}
// Banner click (2026-10-29, Brenton): the Package Deal drawer, step 1 = choose one of this tab's
// qualifying products (in the grid's current filter + sort order), step 2 = choose a roof rack.
function plpOpenPackageBanner(banner) {
  const cat = banner.dataset.pkgCat;
  const tabItems = plpFilteredSortedProducts().filter(p => p.pkgCategory === cat);
  const items = (tabItems.length ? tabItems : window.PLP_CONFIG.products.filter(p => p.pkgCategory === cat)).map(plpPackageItem);
  rrgOpenPackageDrawer(null, 'pick', { label: banner.dataset.pkgLabel, items });
}
document.addEventListener('click', e => { const b = e.target.closest('#plpPkgBanner'); if (b) plpOpenPackageBanner(b); });
document.addEventListener('keydown', e => {
  const b = e.target.closest && e.target.closest('#plpPkgBanner');
  if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); plpOpenPackageBanner(b); }
});

// Mobile "Read more" on the hero description (2026-09-29, spec.md §15 S4) — the description is
// clamped to 3 lines on phones (plp.css) so the Shop By tabs don't move between tabs; this adds
// the toggle, shown only when the text is actually cut off.
function plpApplyHeroReadMore() {
  document.querySelectorAll('#plpHeroVehicleSet > div > p, #plpHeroSimple > div > p').forEach(p => {
    let btn = p.nextElementSibling && p.nextElementSibling.classList.contains('plp-hero-readmore') ? p.nextElementSibling : null;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'link-btn plp-hero-readmore';
      p.after(btn);
      btn.addEventListener('click', () => {
        const open = p.classList.toggle('is-expanded');
        btn.textContent = open ? 'Read less' : 'Read more';
      });
    }
    p.classList.remove('is-expanded');
    btn.textContent = 'Read more';
    // visibility, not display — the link keeps its space either way so nothing below moves.
    btn.style.visibility = p.scrollHeight > p.clientHeight + 1 ? 'visible' : 'hidden';
  });
}
window.addEventListener('resize', () => { if (typeof plpApplyHeroReadMore === 'function') plpApplyHeroReadMore(); });
document.addEventListener('rrg-session-change', () => setTimeout(plpApplyHeroReadMore, 0));

// Simple (no-vehicle) hero's image follows the same vehicle → category → none fallback as the
// Vehicle-Set hero's Demo State Panel preview (see applyPlpHeroImageFlag()) — no vehicle photo
// applies here (there's no vehicle), so it's just category → none. Demo State "No image" (the
// default since 2026-10-20: Phase 1 has no category or vehicle images loaded yet) hides it too.
function plpApplySimpleHeroImage() {
  const heroSimple = document.getElementById('plpHeroSimple');
  if (heroSimple) {
    const img = plpState.heroImageMode === 'none' ? null : plpActiveCategoryImage();
    const mediaWrap = heroSimple.querySelector('.plp-hero-media');
    const imgEl = mediaWrap ? mediaWrap.querySelector('img') : null;
    heroSimple.classList.toggle('no-media', !img);
    if (mediaWrap) mediaWrap.hidden = !img;
    if (imgEl && img) imgEl.src = img;
  }
}
function plpApplyCategoryImage() {
  plpApplySimpleHeroImage();
  // Re-apply the Vehicle-Set hero's own image only if the Demo State Panel is currently
  // previewing the "category" state — "vehicle" mode is untouched by tab changes.
  if (plpState.heroImageMode === 'category') applyPlpHeroImageFlag('category');
}

const PLP_SHOWALL_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`;

function plpRenderShopBy() {
  const cfg = window.PLP_CONFIG;
  const track = document.getElementById('plpShopByTrack');
  if (!track) return;
  // Region-only tabs (2026-11-18): a tab missing from this region drops out, and if it was the
  // selected one (region switched while on Hitch) the page goes back to Show All.
  const regionTabs = (cfg.shopBy || []).filter(plpInRegion);
  if (plpState.activeSubcat && plpState.activeSubcat !== 'all' && !regionTabs.some(t => t.key === plpState.activeSubcat)) {
    plpState.activeSubcat = 'all';
    plpState.activeSubsubcat = null;
  }
  const tiles = [{ key: 'all', label: 'Show All', icon: cfg.shopByAllIcon || PLP_SHOWALL_ICON }, ...regionTabs];
  // Count per tab under the current filters (2026-10-06, see plpSelectSubcat).
  const countFor = key => cfg.products.filter(p => plpMatchesFiltersExcept(p, plpState.activeFilters, null, key, null)).length;
  const activeKey = plpState.activeSubcat || 'all';
  track.innerHTML = tiles.map(t => {
    const n = countFor(t.key);
    const isActive = activeKey === t.key;
    // Advice panel link (2026-11-18): aria-controls points at the tab's own panel when the page
    // has one (plpRenderAdvice), so screen readers know what the tab changes.
    const panelId = document.getElementById(`plpAdvice-${t.key}`) ? ` aria-controls="plpAdvice-${t.key}"` : '';
    return `
    <button type="button" class="plp-shopby-tile ${isActive ? 'active' : ''}${n === 0 ? ' is-zero' : ''}" data-shopby="${t.key}" aria-pressed="${isActive}"${panelId}>
      <span class="plp-shopby-icon">${t.icon}</span>
      <span class="plp-shopby-label">${plpRegionText(t)} (${n})</span>
      ${t.sub ? `<span class="plp-shopby-sub">${t.sub}</span>` : ''}
    </button>
  `;
  }).join('');
  plpRenderAdvice();
  track.querySelectorAll('[data-shopby]').forEach(btn => {
    btn.addEventListener('click', () => plpSelectSubcat(btn.dataset.shopby));
  });
}

// ==== Shop By advice panel (2026-11-18, Brenton — spec.md §32) ===============================
// Visible buying advice under the Shop By tab row, as an accordion: a short title (the toggle), then
// an intro line and 3–6 ✓ / ! bullets for whichever tab is selected, Show All included. Every tab's
// panel (and every region's copy of it) is already in the page's HTML — generated from
// content/{region}/*.json by tools/build-plp-content.mjs — so search engines see all of it on first
// load, open or closed. This only shows the selected tab's panel and hides the rest; it never writes
// any copy itself. A tab with no panel of its own falls back to Show All's; Level 3 cards keep their
// parent tab's panel. Region copies inside a panel are switched by CSS (.plp-rgn, plp.css), not here.
//
// Open/closed (Brenton, 2026-11-18): Show All starts collapsed so the products stay above the fold;
// picking any other tab opens it, so the shopper sees what that tab means. Only a tab CHANGE sets it
// (plpState.adviceTab remembers the last one) — filter clicks re-render the tabs too, and must not
// undo the shopper's own open/close.
function plpSetAdviceOpen(open) {
  const wrap = document.getElementById('plpAdvice');
  if (!wrap) return;
  wrap.classList.toggle('is-open', open);
  wrap.querySelectorAll('.plp-advice-toggle').forEach(t => t.setAttribute('aria-expanded', String(open)));
}
function plpRenderAdvice() {
  const wrap = document.getElementById('plpAdvice');
  if (!wrap) return;
  const panels = [...wrap.querySelectorAll('[data-advice-tab]')];
  const key = plpState.activeSubcat || 'all';
  const target = panels.find(p => p.dataset.adviceTab === key) || panels.find(p => p.dataset.adviceTab === 'all');
  panels.forEach(p => { p.hidden = p !== target; });
  if (plpState.adviceTab !== key) {
    plpState.adviceTab = key;
    plpSetAdviceOpen(key !== 'all');
  }
}
// The title button toggles the whole panel, so every tab/region panel shares one open state.
document.addEventListener('click', e => {
  if (!e.target.closest('.plp-advice-toggle')) return;
  const wrap = document.getElementById('plpAdvice');
  if (wrap) plpSetAdviceOpen(!wrap.classList.contains('is-open'));
});

// Level 3 icon card — reuses .plp-shopby-icon/.plp-shopby-label so the icon renders at the
// same size as the Level 2 tabs (spec: "explicitly not shrunk"), inside a .plp-icon-card
// wrapper sized like a product card instead of a tab. Shows "(N)" under the current filters on
// every PLP-family page since 2026-10-06 (was search page only, 2026-09-22), to match the Level 2
// tabs, which now keep filters too (see plpSelectSubcat).
function plpIconCardHTML(child, count) {
  const sub = plpState.activeSubsubcat;
  const active = (sub === child.key || (child.children || []).some(x => x.key === sub)) ? ' active' : '';
  const countStr = count === undefined ? '' : ` (${count})`;
  return `
    <button type="button" class="plp-icon-card${active}" data-subsubcat="${child.key}"${child.parentKey ? ` data-parent="${child.parentKey}"` : ''}>
      <span class="plp-shopby-icon">${child.icon}</span>
      <span class="plp-shopby-label">${child.label}${countStr}</span>
    </button>
  `;
}

// ==== Search results page (new template, docs/search-results/search-results-spec.md) =========
// Only loaded/exercised by prototypes/search-results/ (cfg.isSearch) — every other PLP-family
// page leaves cfg.isSearch undefined, so plpMatchesFiltersExcept's gate above and every
// function below are no-ops for plp/vplp/plp-camping. Category quick-tabs (spec Section 3) and
// the inline search box (Section 2) replace SHOP BY + hero for this page type; the quick-tabs
// are just a second UI surface onto the same `category` standard facet as the sidebar filter
// (plpSelectSearchCategory), not a parallel selection mechanism, so they can't drift out of
// sync with each other.
function plpSearchQueryMatches(product, query) {
  if (!query) return true;
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = `${product.name} ${product.brand} ${(product.searchCategory && product.searchCategory.label) || ''} ${(product.searchKeywords || []).join(' ')}`.toLowerCase();
  return words.every(w => haystack.includes(w));
}

function plpRenderSearchTabs() {
  if (plpState.searchScope !== 'products') { plpRenderScopeTabs(); return; }
  const cfg = window.PLP_CONFIG;
  const track = document.getElementById('plpSearchTabsTrack');
  if (!track) return;
  const queryMatched = cfg.products.filter(p => plpSearchQueryMatches(p, plpState.searchQuery));
  const activeCategory = plpState.activeFilters.category ? [...plpState.activeFilters.category][0] : null;
  const categories = cfg.searchCategories || [];
  const countFor = key => queryMatched.filter(p => !key || (p.searchCategory && p.searchCategory.key === key)).length;
  // Only categories that actually appear in this search's results (spec Section 3) — and no tab
  // row at all when nothing matched (fixed 2026-09-29; it used to show "Roof Racks (0)" etc.).
  const presentCategories = categories.filter(c => countFor(c.key) > 0 || activeCategory === c.key);
  const section = track.closest('.plp-shopby');
  if (section) section.hidden = !queryMatched.length;
  const tiles = [{ key: '', label: 'All', icon: cfg.shopByAllIcon || PLP_SHOWALL_ICON }, ...presentCategories];
  track.innerHTML = tiles.map(t => `
    <button type="button" class="plp-shopby-tile ${(!activeCategory && !t.key) || activeCategory === t.key ? 'active' : ''}" data-search-cat="${t.key}">
      ${t.icon ? `<span class="plp-shopby-icon">${t.icon}</span>` : ''}
      <span class="plp-shopby-label">${t.label} (${countFor(t.key)})</span>
    </button>
  `).join('');
  track.querySelectorAll('[data-search-cat]').forEach(btn => {
    btn.addEventListener('click', () => plpSelectSearchCategory(btn.dataset.searchCat));
  });
}

// Sets/clears the same `category` facet the sidebar's Category filter reads — see the module
// comment above. Full filter reset would be too aggressive (Brand/Price selections a shopper
// already made are still meaningful within one category), so only the category facet changes.
// Level 3/4 icon cards for a search category (spec's nav-depth pattern, same as
// plp-camping's Level 3 children) — only meaningful once the shopper has narrowed to exactly
// one category via plpSelectSearchCategory/the sidebar Category filter, mirroring PLP's own
// rule that Level 3 only shows within one active Level 2 tab. Reuses plpIconCardHTML() and
// plpState.activeSubsubcat/plpMatchesShopBy() completely unchanged — a search product's
// `subcategories` array is keyed exactly like a PLP product's, so the existing Level-3
// filtering logic needs no engine change at all, just this one lookup to find which
// searchCategories entry (if any) is the single active one.
function plpActiveSearchCategoryEntry() {
  const cfg = window.PLP_CONFIG;
  const activeKey = plpState.activeFilters.category && plpState.activeFilters.category.size === 1 ? [...plpState.activeFilters.category][0] : null;
  return activeKey ? (cfg.searchCategories || []).find(c => c.key === activeKey) : null;
}

function plpSelectSearchCategory(key) {
  if (!key) delete plpState.activeFilters.category;
  else plpState.activeFilters.category = new Set([key]);
  plpState.activeSubsubcat = null; // a Level 3 selection from the previous category no longer applies
  plpState.page = 1;
  plpState.visibleCount = PLP_PAGE_SIZE;
  plpRenderSearchTabs();
  plpRenderFilters();
  plpRenderResults();
}

// ---- Vehicle fitment on product cards (engine-wide, 2026-09-29) --------------------------------
// Every PLP-family page (PLP, VPLP, Camping, Search) now shares one vehicle model instead of the
// search page defining its own: PLP_VEHICLES names each fitment the demo data uses, and the
// session vehicle is Site Admin's "Vehicle" (None / Toyota Hilux / Ford Ranger — rrgVehicle() in
// session-state.js), mapped to a PLP_VEHICLES key via its plpKey. A product is vehicle-specific
// when it carries `fitsVehicle`, or when its page
// sets `PLP_CONFIG.allProductsFitVehicle` (the VPLP — every product on it is a Hilux N80 rack
// set). Products that aren't vehicle-specific never get a fitment status.
const PLP_VEHICLES = {
  'toyota-hilux-n80': { name: 'Toyota Hilux', short: 'Toyota Hilux N80', long: 'Toyota Hilux N80 4dr Ute (2015 to 2026)', spec: '4dr Ute, Bare Roof, 2015 to 2026' },
  // Raised Roof Rail (2026-09-29) — matches the VLP's Ford Ranger worked example (the Figma's own).
  'ford-ranger-p703': { name: 'Ford Ranger', short: 'Ford Ranger P703', long: 'Ford Ranger P703 4dr Ute (2022 onwards)', spec: '4dr Ute, Raised Roof Rail, 2022 onwards' },
  // Van Fit Finder demo (spec.md §28): the van's body type is its tail end only, never the
  // wheelbase and roof height repeated.
  'toyota-hiace-h300': { name: 'Toyota Hiace', short: 'Toyota Hiace H300', long: 'Toyota Hiace H300 LWB Low Roof - L3H1 (2019 onwards)', spec: 'LWB Low Roof - L3H1, Factory Mounting Point, 2019 onwards' },
  'mercedes-benz-sprinter-vs30': { name: 'Mercedes Benz Sprinter', short: 'Mercedes Benz Sprinter VS30', long: 'Mercedes Benz Sprinter VS30 MWB High Roof - L2H2 (2019 onwards)', spec: 'MWB High Roof - L2H2, Factory Mounting Point, 2019 onwards' },
  'ford-transit-2024': { name: 'Ford Transit', short: 'Ford Transit', long: 'Ford Transit SWB Low Roof - L1H1 (2024 onwards)', spec: 'SWB Low Roof - L1H1, Factory Mounting Point, 2024 onwards' },
  'citroen-berlingo-ii': { name: 'Citroen Berlingo', short: 'Citroen Berlingo II', long: 'Citroen Berlingo II LWB Low Roof - L3H1 (2008 to 2018)', spec: 'LWB Low Roof - L3H1, Bare Roof, 2008 to 2018' },
  'iveco-esuperjolly': { name: 'Iveco eSuperJolly', short: 'Iveco eSuperJolly', long: 'Iveco eSuperJolly XLWB Super High Roof - L4H3', spec: 'XLWB Super High Roof - L4H3, Bare Roof' }
};
// The session vehicle comes from Site Admin's "Vehicle" (rrgVehicle(), session-state.js — spec.md
// §15 P4); this is only the fallback for copy that needs a vehicle name before one is set.
const PLP_SESSION_VEHICLE_KEY = 'toyota-hilux-n80';

// The session vehicle's fitment key, or null when no vehicle is set.
function plpSessionVehicleKey() {
  const v = typeof rrgVehicle === 'function' ? rrgVehicle() : null;
  return v ? v.plpKey : null;
}

function plpProductFit(product) {
  const cfg = window.PLP_CONFIG;
  return product.fitsVehicle || (cfg && cfg.allProductsFitVehicle) || null;
}

// 'fits' | 'no_fit' | 'unknown' (no vehicle set) — same three states and names as the PDP's
// fitment card (getFitmentStatus() in shared.js); null for a non-vehicle-specific product.
function plpFitStatus(product) {
  const fit = plpProductFit(product);
  if (!fit) return null;
  const vehicleKey = plpSessionVehicleKey();
  if (!vehicleKey) return 'unknown';
  return fit === vehicleKey ? 'fits' : 'no_fit';
}

// ---- Heading line + "in Products ▾" switcher (2026-09-24 meeting, built 2026-09-29) ----------
// The page's own search box is gone (the header box is the only way to search now — Enter or
// its search button land here with ?q=), so the query is echoed in the H1 instead, and mirrored
// back into the header box so it can be edited in place. The switcher (modelled on Supercheap
// Auto's "'roof' in Products ▾") swaps the whole results area between the product grid and the
// other things a search can find — Pages, Articles, Brands — all matched from the shared
// RRG_SEARCH_* data in shared.js, the same data the header dropdown uses. Products is always
// listed (even at 0, so the zero-results state is still reachable); the others only when they
// have at least one match. ?type= keeps the chosen view across a reload or shared link.
const PLP_SEARCH_SCOPES = [
  { key: 'products', label: 'Products', unit: ['product', 'products'] },
  { key: 'pages', label: 'Pages', unit: ['page', 'pages'] },
  { key: 'articles', label: 'Articles', unit: ['article', 'articles'] },
  { key: 'brands', label: 'Brands', unit: ['brand', 'brands'] }
];

function plpSearchScopeItems(scopeKey) {
  const q = plpState.searchQuery;
  if (!q) return [];
  if (scopeKey === 'pages') return rrgSearchPagesFor(q, ['page', 'vehicle', 'category']);
  if (scopeKey === 'articles') return rrgSearchPagesFor(q, ['article']);
  if (scopeKey === 'brands') return rrgSearchBrandsFor(q);
  return window.PLP_CONFIG.products.filter(p => plpSearchQueryMatches(p, q));
}

function plpRenderSearchHeadline() {
  const title = document.getElementById('plpSearchTitle');
  const scopeWrap = document.getElementById('plpSearchScope');
  const countEl = document.getElementById('plpSearchHeadlineCount');
  const btnWrap = document.getElementById('plpSearchPageBtns');
  const q = plpState.searchQuery;
  if (title) title.textContent = q ? `Search results for “${q}”` : 'Search results';
  const crumbQuery = document.getElementById('plpSearchCrumbQuery');
  if (crumbQuery) crumbQuery.textContent = q;
  const scopes = PLP_SEARCH_SCOPES
    .map(sc => ({ ...sc, count: plpSearchScopeItems(sc.key).length }))
    .filter(sc => sc.key === 'products' || sc.count > 0);
  if (!scopes.some(sc => sc.key === plpState.searchScope)) plpState.searchScope = 'products';
  const active = scopes.find(sc => sc.key === plpState.searchScope);
  if (scopeWrap) {
    scopeWrap.innerHTML = `
      <span class="plp-search-scope-in">in</span>
      <button type="button" class="plp-search-scope-btn" aria-haspopup="true" aria-expanded="false">${active.label}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="plp-search-scope-menu" hidden>
        ${scopes.map(sc => `<button type="button" class="plp-search-scope-option${sc.key === active.key ? ' active' : ''}" data-scope="${sc.key}">${sc.label} <span>(${sc.count})</span></button>`).join('')}
      </div>
    `;
    const btn = scopeWrap.querySelector('.plp-search-scope-btn');
    const menu = scopeWrap.querySelector('.plp-search-scope-menu');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      btn.setAttribute('aria-expanded', String(!menu.hidden));
    });
    menu.querySelectorAll('[data-scope]').forEach(opt => {
      opt.addEventListener('click', () => plpSetSearchScope(opt.dataset.scope));
    });
  }
  if (countEl) countEl.textContent = `${active.count} ${active.unit[active.count === 1 ? 0 : 1]}`;
  // Page buttons — only pages flagged `cta` in RRG_SEARCH_PAGES (never articles or plain info
  // pages), max 3, in that list's own priority order.
  if (btnWrap) {
    const pages = q ? rrgSearchPagesFor(q, ['page', 'vehicle']).filter(pg => pg.cta).slice(0, 3) : [];
    btnWrap.innerHTML = pages.map(pg => `<a class="btn btn-outline plp-search-page-btn" ${rrgSearchLinkAttrs(pg.href)}>${pg.title}</a>`).join('');
    btnWrap.hidden = !pages.length;
  }
}

function plpSetSearchScope(scopeKey) {
  plpState.searchScope = scopeKey;
  // Each view has its own tabs/filters/sort — a selection made in one doesn't carry over.
  plpState.scopeTab = '';
  plpState.scopeFilters = {};
  plpState.scopeSort = 'relevance';
  const url = new URL(window.location.href);
  if (scopeKey === 'products') url.searchParams.delete('type'); else url.searchParams.set('type', scopeKey);
  history.replaceState(null, '', url);
  plpRenderSearchHeadline();
  plpRenderSearchScope();
}

// ---- Pages / Articles / Brands views — same frame as Products (Brenton, 2026-09-29) ----------
// The first build swapped the whole Products frame for a plain card grid, which felt like a
// different page. Now every view keeps the same skeleton — tab row, toolbar (count + sort),
// filter sidebar + merch, results grid — and only the content changes:
//   Articles: tabs = the same product categories (same icons as the Products tabs where the
//             category matches); filters = Topic, Type (Buying Guide / FAQ).
//   Pages:    tabs = page groups (Vehicle Pages / Categories / Tools & Services / Help &
//             Policies); filter = Page Type.
//   Brands:   tabs = the categories each brand sells (a brand can sit under several); filter =
//             Sells.
// The existing render entry points (plpRenderSearchTabs/plpRenderFilters/plpRenderResults) hand
// off to the plpRenderScope* functions below whenever a non-Products view is active, so every
// caller that already re-renders on resize/session change/filter clicks keeps working. Scope
// state is separate from the product filter state (plpState.scopeTab/scopeFilters/scopeSort),
// so switching back to Products restores exactly what was selected there.
const PLP_SCOPE_CATEGORIES = [
  { key: 'roof-racks', label: 'Roof Racks', phrases: ['roof racks'], icon: RRG_PROTO + '_shared/icons/roof-racks.png' },
  { key: 'bike-racks', label: 'Bike Racks', phrases: ['bike racks'], icon: RRG_PROTO + '_shared/icons/bike-racks.png' },
  { key: 'roof-boxes', label: 'Roof Boxes', phrases: ['roof boxes'], icon: RRG_PROTO + '_shared/icons/roof-boxes-cargo.png' },
  { key: 'awnings-rtt', label: 'Awnings & Roof Top Tents', phrases: ['awnings', 'roof top tents'], icon: RRG_PROTO + '_shared/icons/roof-top-type.png' },
  { key: 'camping', label: 'Camping & Offroad', phrases: ['camping', 'recovery gear', 'fridge slides', 'light bars'], icon: RRG_PROTO + '_shared/icons/fallback.png' },
  { key: 'water', label: 'Water & Snow Sports', phrases: ['kayak'], icon: RRG_PROTO + '_shared/icons/fallback.png' }
];

const PLP_SCOPE_PAGE_GROUPS = [
  { key: 'vehicle', label: 'Vehicle Pages', svg: '<path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11"/><rect x="3" y="11" width="18" height="6" rx="1"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>' },
  { key: 'category', label: 'Categories', svg: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>' },
  { key: 'tools', label: 'Tools & Services', svg: '<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>' },
  { key: 'help', label: 'Help & Policies', svg: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/>' }
];

const PLP_SEARCH_PAGE_TYPE_LABELS = { vehicle: 'Vehicle Page', category: 'Category', tools: 'Tools & Services', help: 'Help & Policies' };

function plpPageGroup(pg) {
  if (pg.type === 'vehicle' || pg.type === 'category') return pg.type;
  return pg.cta ? 'tools' : 'help';
}

// Same icon as the Products tab where the category exists there (continuity between views),
// otherwise the header mega menu's own category line-art.
function plpScopeCategoryIcon(cat) {
  const productTab = (window.PLP_CONFIG.searchCategories || []).find(c => c.key === cat.key);
  return productTab ? productTab.icon : `<img src="${cat.icon}" alt="">`;
}

function plpBrandCategoryKeys(brand) {
  return PLP_SCOPE_CATEGORIES.filter(c => c.phrases.some(ph => brand.kw.includes(ph))).map(c => c.key);
}

function plpArticleType(a) {
  return a.title.trim().endsWith('?') ? 'FAQ' : 'Buying Guide';
}

function plpScopeDef(scopeKey) {
  const byLabel = (a, b, get) => get(a).localeCompare(get(b));
  if (scopeKey === 'articles') {
    return {
      noun: ['article', 'articles'],
      tabs: PLP_SCOPE_CATEGORIES.map(c => ({ key: c.key, label: c.label, icon: plpScopeCategoryIcon(c) })),
      tabKeys: a => PLP_SCOPE_CATEGORIES.filter(c => c.label === a.topic).map(c => c.key),
      facets: [
        { key: 'topic', label: 'Topic', values: a => [a.topic] },
        { key: 'type', label: 'Type', values: a => [plpArticleType(a)] }
      ],
      sorts: [['relevance', 'Relevance'], ['az', 'Title A–Z']],
      az: (a, b) => byLabel(a, b, x => x.title),
      card: plpScopePageCardHTML
    };
  }
  if (scopeKey === 'brands') {
    return {
      noun: ['brand', 'brands'],
      tabs: PLP_SCOPE_CATEGORIES.map(c => ({ key: c.key, label: c.label, icon: plpScopeCategoryIcon(c) })),
      tabKeys: plpBrandCategoryKeys,
      facets: [
        { key: 'sells', label: 'Sells', values: b => plpBrandCategoryKeys(b).map(k => PLP_SCOPE_CATEGORIES.find(c => c.key === k).label) }
      ],
      sorts: [['relevance', 'Relevance'], ['az', 'Name A–Z']],
      az: (a, b) => byLabel(a, b, x => x.name),
      card: plpScopeBrandCardHTML
    };
  }
  return {
    noun: ['page', 'pages'],
    tabs: PLP_SCOPE_PAGE_GROUPS.map(g => ({ key: g.key, label: g.label, icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${g.svg}</svg>` })),
    tabKeys: pg => [plpPageGroup(pg)],
    facets: [
      { key: 'group', label: 'Page Type', values: pg => [PLP_SEARCH_PAGE_TYPE_LABELS[plpPageGroup(pg)]] }
    ],
    sorts: [['relevance', 'Relevance'], ['az', 'Title A–Z']],
    az: (a, b) => byLabel(a, b, x => x.title),
    card: plpScopePageCardHTML
  };
}

// Items in the active view, narrowed by tab + every facet except `exceptKey` (so each filter
// option's count reflects the other active selections, same rule as the product filters).
function plpScopeFilteredItems(def, exceptKey, ignoreTab) {
  return plpSearchScopeItems(plpState.searchScope).filter(item => {
    if (!ignoreTab && plpState.scopeTab && !def.tabKeys(item).includes(plpState.scopeTab)) return false;
    return def.facets.every(f => {
      if (f.key === exceptKey) return true;
      const sel = plpState.scopeFilters[f.key];
      return !sel || !sel.size || f.values(item).some(v => sel.has(v));
    });
  });
}

function plpRenderScopeTabs() {
  const track = document.getElementById('plpSearchTabsTrack');
  if (!track) return;
  const def = plpScopeDef(plpState.searchScope);
  const all = plpSearchScopeItems(plpState.searchScope);
  const countFor = key => all.filter(item => !key || def.tabKeys(item).includes(key)).length;
  const tiles = [{ key: '', label: 'All', icon: window.PLP_CONFIG.shopByAllIcon || PLP_SHOWALL_ICON },
    ...def.tabs.filter(t => countFor(t.key) > 0)];
  const section = track.closest('.plp-shopby');
  if (section) section.hidden = !all.length;
  track.innerHTML = tiles.map(t => `
    <button type="button" class="plp-shopby-tile ${plpState.scopeTab === t.key ? 'active' : ''}" data-scope-tab="${t.key}">
      <span class="plp-shopby-icon">${t.icon}</span>
      <span class="plp-shopby-label">${t.label} (${countFor(t.key)})</span>
    </button>
  `).join('');
  track.querySelectorAll('[data-scope-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      plpState.scopeTab = btn.dataset.scopeTab;
      plpRenderScopeTabs();
      plpRenderScopeFilters();
      plpRenderScopeResults();
    });
  });
}

// Filter info icon + tooltip — one builder for product filters and search's Pages/Articles/
// Brands filters (spec.md §15 L7; those had no icon).
function plpFilterTooltipHTML(copy) {
  return `<span class="plp-filter-tooltip" tabindex="0" data-tooltip="${String(copy).replace(/"/g, '&quot;')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/></svg></span>`;
}

function plpRenderScopeFilters() {
  const def = plpScopeDef(plpState.searchScope);
  const priorityWrap = document.getElementById('plpPriorityFilters');
  const standardWrap = document.getElementById('plpStandardFilters');
  const chipsWrap = document.getElementById('plpPriorityChips');
  if (priorityWrap) priorityWrap.innerHTML = '';
  if (chipsWrap) chipsWrap.innerHTML = '';
  if (!standardWrap) return;
  const tabScoped = plpSearchScopeItems(plpState.searchScope).filter(item => !plpState.scopeTab || def.tabKeys(item).includes(plpState.scopeTab));
  standardWrap.innerHTML = def.facets.map(f => {
    const values = [...new Set(tabScoped.flatMap(f.values))].sort();
    if (!values.length) return '';
    const pool = plpScopeFilteredItems(def, f.key);
    const selected = plpState.scopeFilters[f.key];
    return `
      <details class="plp-filter-group" data-facet-group="${f.key}" open>
        <summary>${f.label}${plpFilterTooltipHTML(f.tooltip || `Narrow your results by ${f.label.toLowerCase()}.`)}</summary>
        <div class="plp-filter-options">
          ${values.map(v => {
            const count = pool.filter(item => f.values(item).includes(v)).length;
            const checked = selected && selected.has(v);
            return `
              <label class="plp-filter-option ${count === 0 && !checked ? 'is-zero' : ''}">
                <input type="checkbox" data-scope-facet="${f.key}" value="${v}" ${checked ? 'checked' : ''}>
                <span>${v}</span>
                <span class="plp-filter-count">${count}</span>
              </label>`;
          }).join('')}
        </div>
      </details>`;
  }).join('');
  standardWrap.querySelectorAll('.plp-filter-tooltip').forEach(tip => tip.addEventListener('click', e => e.preventDefault()));
  plpBindScopeFacetInputs(standardWrap);
}

function plpBindScopeFacetInputs(root) {
  root.querySelectorAll('[data-scope-facet]').forEach(input => {
    input.addEventListener('change', () => {
      const key = input.dataset.scopeFacet;
      if (!plpState.scopeFilters[key]) plpState.scopeFilters[key] = new Set();
      if (input.checked) plpState.scopeFilters[key].add(input.value); else plpState.scopeFilters[key].delete(input.value);
      plpRenderScopeFilters();
      plpRenderScopeResults();
      plpSyncFilterDrawerFromMain();
    });
  });
}

function plpScopeSortedItems() {
  const def = plpScopeDef(plpState.searchScope);
  const items = plpScopeFilteredItems(def, null);
  return plpState.scopeSort === 'az' ? items.slice().sort(def.az) : items;
}

function plpRenderScopeResults() {
  const def = plpScopeDef(plpState.searchScope);
  const wrap = document.getElementById('plpResults');
  if (!wrap) return;
  const items = plpScopeSortedItems();
  wrap.className = 'plp-results is-grid plp-results-scope';
  wrap.innerHTML = items.length
    ? items.map(def.card).join('')
    : `<div class="plp-no-results">No ${def.noun[1]} match the selected filters.</div>`;
  const countLabel = document.getElementById('plpResultCount');
  const mobileCountLabel = document.getElementById('plpResultCountMobile');
  const text = `Showing ${items.length} ${def.noun[items.length === 1 ? 0 : 1]}`;
  if (countLabel) countLabel.textContent = text;
  if (mobileCountLabel) mobileCountLabel.textContent = text;
  ['plpPaginationDesktop', 'plpPaginationMobile'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
  const level3Row = document.getElementById('plpLevel3Row');
  if (level3Row) { level3Row.hidden = true; level3Row.innerHTML = ''; }
}

// Toolbar/strip bits that belong to Products only — hidden in the other views, and the Sort
// dropdown's options swapped to that view's own set.
// Phase 1 sorts are Relevance and the two price sorts only: Newest, Best Selling and Highest Rated
// are Phase 2 (Graham, 2026-10-15, spec.md §24 item 5; Highest Rated also goes with the card stars,
// §23.7). Switching Build Phase reloads the page, so working this out once at load is enough.
const PLP_PHASE2_SORTS = ['newest', 'bestselling', 'rating'];
const PLP_PRODUCT_SORT_OPTIONS = [['relevance', 'Relevance'], ['newest', 'Newest'], ['bestselling', 'Best Selling'], ['rating', 'Highest Rated'], ['price_low', 'Price: Low to High'], ['price_high', 'Price: High to Low']]
  .filter(([v]) => !PLP_PHASE2_SORTS.includes(v) || plpBuildPhase() === 2);

function plpApplyScopeChrome() {
  const isProducts = plpState.searchScope === 'products';
  const viewToggle = document.querySelector('.plp-view-toggle');
  if (viewToggle) viewToggle.hidden = !isProducts;
  const sortSelect = document.getElementById('plpSort');
  if (sortSelect) {
    const opts = isProducts ? PLP_PRODUCT_SORT_OPTIONS : plpScopeDef(plpState.searchScope).sorts;
    sortSelect.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    sortSelect.value = isProducts ? plpState.sort : plpState.scopeSort;
  }
  if (!isProducts) {
    const strip = document.getElementById('plpSearchVehicleStrip');
    if (strip) { strip.hidden = true; strip.innerHTML = ''; }
  }
}

function plpRenderSearchScope() {
  plpApplyScopeChrome();
  plpRenderSearchTabs();
  plpRenderFilters();
  plpRenderResults();
}

// Card for Pages and Articles — same outer .plp-card frame as a product card (image on top,
// body below, action at the bottom), so the grid reads the same in every view. No image at all
// → logo fallback tile (the intended look for older pages/blogs without a listing image).
function plpScopeMediaHTML(image, alt) {
  return image
    ? `<img class="plp-card-photo" src="${image}" alt="${alt}">`
    : `<div class="plp-scope-media-fallback"><img src="${RRG_PROTO}_shared/headerlogo.png" alt=""></div>`;
}

function plpScopePageCardHTML(item) {
  const eyebrow = item.type === 'article'
    ? `${plpArticleType(item)} &middot; ${item.topic}`
    : PLP_SEARCH_PAGE_TYPE_LABELS[plpPageGroup(item)];
  const cta = item.type === 'article' ? 'Read Article' : 'View Page';
  return `
    <div class="plp-card plp-scope-card">
      <a ${rrgSearchLinkAttrs(item.href)} class="plp-card-media-link">
        <div class="plp-card-media">${plpScopeMediaHTML(item.image, item.title)}</div>
      </a>
      <div class="plp-card-body">
        <span class="plp-scope-type">${eyebrow}</span>
        <h3 class="plp-card-title"><a ${rrgSearchLinkAttrs(item.href)} class="plp-card-title-link">${item.title}</a></h3>
        <p class="plp-scope-desc">${item.desc || ''}</p>
        <div class="plp-card-actions"><a ${rrgSearchLinkAttrs(item.href)} class="btn btn-outline btn-block">${cta}</a></div>
      </div>
    </div>
  `;
}

function plpScopeBrandCardHTML(brand) {
  const sells = plpBrandCategoryKeys(brand).map(k => PLP_SCOPE_CATEGORIES.find(c => c.key === k).label);
  return `
    <div class="plp-card plp-scope-card plp-scope-brand-card">
      <a ${rrgSearchLinkAttrs(rrgBrandUrl(brand))} class="plp-card-media-link">
        <div class="plp-card-media plp-scope-brand-media">${brand.logo ? `<img src="${RRG_PROTO}_shared/${brand.logo}" alt="${brand.name}">` : `<span class="plp-scope-brand-text">${brand.name}</span>`}</div>
      </a>
      <div class="plp-card-body">
        <span class="plp-scope-type">Brand</span>
        <h3 class="plp-card-title"><a ${rrgSearchLinkAttrs(rrgBrandUrl(brand))} class="plp-card-title-link">${brand.name}</a></h3>
        <p class="plp-scope-desc">${sells.join(' &middot; ')}</p>
        <div class="plp-card-actions"><a ${rrgSearchLinkAttrs(rrgBrandUrl(brand))} class="btn btn-outline btn-block">Shop ${brand.name}</a></div>
      </div>
    </div>
  `;
}

// ---- Vehicle strip above the tabs (2026-09-24 meeting; restyled 2026-09-29) -------------------
// Rendered with the PDP's own fitment card classes (.fitment + fits/no_fit/unknown in
// shared.css), not a lookalike — Brenton: the PDP card, this strip and the product-card status
// (plpFitStatusHTML) must be the same component at different levels of detail. This is the
// widest version: label + detail sentence + one action on the right.
// Only shown when the query's products include at least one vehicle-specific product (a "bike
// rack" search has nothing to fit). The vehicle-set version only shows under Relevance sort,
// since that's the only sort the vehicle affects. "Select your vehicle" flips the Site Admin
// Panel session toggle as a demo shortcut; the real build opens the vehicle selector.
function plpRenderSearchVehicleStrip() {
  const strip = document.getElementById('plpSearchVehicleStrip');
  if (!strip) return;
  const products = plpSearchScopeItems('products');
  const hasVehicleSpecific = products.some(p => plpProductFit(p));
  const vehicleKey = plpSessionVehicleKey();
  if (!hasVehicleSpecific || (vehicleKey && plpState.sort !== 'relevance')) {
    strip.hidden = true;
    strip.innerHTML = '';
    return;
  }
  // Vehicle set but nothing in this search fits it (e.g. "ranger" with a Hilux set) — say so,
  // rather than claiming matches are "shown first" when there are none.
  const anyFit = vehicleKey && products.some(p => plpProductFit(p) === vehicleKey);
  const state = !vehicleKey ? 'unknown' : (anyFit ? 'fits' : 'no_fit');
  const vehicle = PLP_VEHICLES[plpSessionVehicleKey() || PLP_SESSION_VEHICLE_KEY].short;
  const copy = {
    fits: { label: 'Fits your vehicle first', detail: `Products that fit your ${vehicle} are shown first.`, action: 'Change vehicle' },
    no_fit: { label: 'Nothing here fits your vehicle', detail: `None of these vehicle-specific products fit your ${vehicle}.`, action: 'Change vehicle' },
    unknown: { label: 'Confirm your vehicle', detail: 'Some of these products are vehicle-specific. Set your vehicle to see what fits first.', action: 'Select your vehicle' }
  }[state];
  const carIcon = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h1a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h1zm2.1-4l-1.2 4h12.2l-1.2-4a1 1 0 0 0-.9-.5H8a1 1 0 0 0-.9.5zM7 15.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm10 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>`;
  strip.hidden = false;
  strip.className = `plp-search-vehicle-strip fitment ${state}`;
  strip.innerHTML = `
    <span class="dot">${carIcon}</span>
    <div class="plp-search-vehicle-text"><strong>${copy.label}</strong>${copy.detail}</div>
    <div class="actions"><button type="button" class="btn btn-outline-red btn-sm" data-open-fit-finder>${copy.action}</button></div>
  `;
}

// Fitment status on product cards (2026-09-29, Brenton) — grid cards place it between the product
// name and the reviews (his pick after testing 4 positions); list view puts it above the name.
// a simplified version of the vehicle-
// specific PDP's fitment card (.fitment in shared.css: coloured left border, car icon, Barlow
// uppercase label, one detail line), replacing the first pass's green "Fits your Toyota Hilux"
// pill, which wasn't on brand. Same three states/colours as the PDP card; the detail line is
// cut down to just the vehicle, and there are no action buttons (the card's own CTA is there).
// Shown on every PLP-family page, for vehicle-specific products only.
// One line only (Brenton, 2026-09-29 — the two-line version made the card too tall): the label
// names the make/model itself instead of a separate grey detail line. fits / no_fit name the
// shopper's own vehicle; unknown (no vehicle set) names the vehicle the product is for.
// Hover/focus/tap tooltip (Brenton's team, 2026-09-29) carries the full vehicle breakdown the
// one-line label leaves out — model, generation, body style, roof type, years — mainly for the
// no-vehicle "Suits Toyota Hilux only" case, where the label alone doesn't say which Hilux.
// A product for a vehicle the prototype doesn't model (brand pages: fitsVehicle "other" — a real
// rack or kit for some other vehicle, named in its title) gets generic wording instead.
const plpFitVehicle = fit => PLP_VEHICLES[fit] || null;
const plpFitFor = fit => { const v = plpFitVehicle(fit); return v ? `the ${v.short} (${v.spec})` : 'the vehicle named in its title'; };
const PLP_FIT_COPY = {
  fits: {
    label: fit => `Fits your ${PLP_VEHICLES[fit].name}`,
    tip: fit => `Confirmed for your ${PLP_VEHICLES[fit].short} (${PLP_VEHICLES[fit].spec}).`
  },
  no_fit: {
    label: () => `Doesn't fit your ${PLP_VEHICLES[plpSessionVehicleKey() || PLP_SESSION_VEHICLE_KEY].name}`,
    tip: fit => `This product is built for ${plpFitFor(fit)} — not your ${PLP_VEHICLES[plpSessionVehicleKey() || PLP_SESSION_VEHICLE_KEY].short} (${PLP_VEHICLES[plpSessionVehicleKey() || PLP_SESSION_VEHICLE_KEY].spec}). <a href="#" data-open-fit-finder>Change your vehicle</a>`
  },
  unknown: {
    label: fit => plpFitVehicle(fit) ? `Suits ${PLP_VEHICLES[fit].name} only` : 'Vehicle-specific',
    tip: fit => `This product is specific to ${plpFitFor(fit)}. <a href="#" data-open-fit-finder>Set your vehicle</a> to confirm it fits.`
  }
};

function plpFitStatusHTML(product) {
  const status = plpFitStatus(product);
  if (!status) return '';
  const fit = plpProductFit(product);
  const c = PLP_FIT_COPY[status];
  return `
    <div class="fitment fitment-compact plp-fitment ${status}" tabindex="0" aria-describedby="plpFitTip-${product.id}">
      <svg class="dot plp-fitment-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h1a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h1zm2.1-4l-1.2 4h12.2l-1.2-4a1 1 0 0 0-.9-.5H8a1 1 0 0 0-.9.5zM7 15.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm10 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>
      <strong>${c.label(fit)}</strong>
      <span class="plp-fitment-tip" role="tooltip" id="plpFitTip-${product.id}">${c.tip(fit)}</span>
    </div>
  `;
}

// ---- Add to Cart vehicle notice (2026-09-24 meeting) -----------------------------------------
// Quick-adding a vehicle-specific product still adds it (nothing is blocked), but if no vehicle
// is set — or the set vehicle isn't the one the product is for — a notice pops up asking the
// shopper to confirm fitment before ordering. The mismatch case wasn't discussed in the meeting
// but carries the same risk, so it gets the same notice with different wording.
function plpBuildVehicleNotice() {
  if (document.getElementById('plpVehicleNotice')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'plp-vehicle-notice-backdrop';
  backdrop.id = 'plpVehicleNotice';
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="plp-vehicle-notice" role="dialog" aria-modal="true" aria-labelledby="plpVehicleNoticeTitle">
      <button type="button" class="plp-vehicle-notice-close" aria-label="Close">&times;</button>
      <h2 id="plpVehicleNoticeTitle">&#10003; Added to cart</h2>
      <div class="plp-vehicle-notice-product" id="plpVehicleNoticeProduct"></div>
      <div class="plp-vehicle-notice-warning" id="plpVehicleNoticeWarning"></div>
      <div class="plp-vehicle-notice-actions">
        <button type="button" class="btn btn-cta" data-vehicle-notice-set>Set Your Vehicle</button>
        <button type="button" class="btn btn-outline" data-vehicle-notice-close>Continue Shopping</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
  const close = () => { backdrop.hidden = true; };
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
  backdrop.querySelector('.plp-vehicle-notice-close').addEventListener('click', close);
  backdrop.querySelector('[data-vehicle-notice-close]').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // Set / Change Vehicle opens the site-wide Fit Finder drawer (shared.js) — closes this notice
  // first so the two don't stack.
  backdrop.querySelector('[data-vehicle-notice-set]').addEventListener('click', () => {
    close();
    if (typeof openFitFinderDrawer === 'function') openFitFinderDrawer();
  });
}

function plpMaybeShowVehicleNotice(product) {
  const cfg = window.PLP_CONFIG;
  const fit = plpProductFit(product);
  if (!fit) return;
  const vehicleKey = plpSessionVehicleKey();
  if (vehicleKey && vehicleKey === fit) return;
  plpBuildVehicleNotice();
  const backdrop = document.getElementById('plpVehicleNotice');
  const productFor = (PLP_VEHICLES[fit] || {}).long || 'a specific vehicle';
  backdrop.querySelector('#plpVehicleNoticeProduct').innerHTML = `
    <img src="${product.image}" alt="">
    <span>${product.name}</span>
  `;
  backdrop.querySelector('#plpVehicleNoticeWarning').innerHTML = vehicleKey
    ? `<strong>This product is for a different vehicle.</strong> It's made for the ${productFor}, but your vehicle is set to the ${PLP_VEHICLES[vehicleKey].name}. Please confirm it's the right fit before ordering.`
    : `<strong>You haven't set a vehicle yet.</strong> This product only fits the ${productFor}. Please confirm it fits your vehicle before ordering.`;
  backdrop.querySelector('[data-vehicle-notice-set]').textContent = vehicleKey ? 'Change Vehicle' : 'Set Your Vehicle';
  backdrop.hidden = false;
}

// Search page init — reads ?type=, mirrors the query into the header search box(es) so it can be
// edited in place (and shows that box's clear (x) button to match), and closes the switcher menu
// on any outside click.
function plpInitSearchPage() {
  const type = new URLSearchParams(window.location.search).get('type');
  if (PLP_SEARCH_SCOPES.some(sc => sc.key === type)) plpState.searchScope = type;
  document.querySelectorAll('.rrg-search input, .mm-mobile-search input').forEach(input => { input.value = plpState.searchQuery; });
  document.querySelectorAll('.rrg-search .rrg-search-clear').forEach(btn => { btn.hidden = !plpState.searchQuery; });
  document.addEventListener('click', () => {
    const menu = document.querySelector('.plp-search-scope-menu');
    if (menu && !menu.hidden) {
      menu.hidden = true;
      const btn = document.querySelector('.plp-search-scope-btn');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
  });
  plpRenderSearchHeadline();
  plpApplyScopeChrome(); // the main init renders tabs/filters/results right after this
}

// Zero-results state (spec Section 5) — doesn't exist anywhere else in the PLP family (every
// category prototype has products by construction); replaces the grid entirely rather than
// just swapping in a "no products match" line the way an over-filtered category page does.
function plpZeroResultsHTML() {
  const cfg = window.PLP_CONFIG;
  const cats = cfg.popularCategories || [];
  const featured = cfg.featuredForEmpty || cfg.products.slice(0, 4);
  // A search with no products can still match pages/articles/brands (e.g. "warranty") — point
  // at them rather than leaving the shopper at a dead end.
  const otherScopes = PLP_SEARCH_SCOPES.filter(sc => sc.key !== 'products')
    .map(sc => ({ ...sc, count: plpSearchScopeItems(sc.key).length }))
    .filter(sc => sc.count > 0);
  return `
    <div class="plp-search-empty">
      <h2>No products found for &quot;${rrgEscapeHTML(plpState.searchQuery)}&quot;</h2>
      <p>Check your spelling, try fewer words, or a more general term.</p>
      ${otherScopes.length ? `<p class="plp-search-empty-other">We did find ${otherScopes.map(sc => `<button type="button" data-scope="${sc.key}">${sc.count} ${sc.unit[sc.count === 1 ? 0 : 1]}</button>`).join(' and ')} matching your search.</p>` : ''}
      ${cats.length ? `
        <h3 class="plp-search-empty-subheading">Popular Categories</h3>
        <div class="plp-search-empty-cats">
          ${cats.map(c => `<a class="plp-search-empty-cat" href="${c.href}">${c.icon ? `<img src="${c.icon}" alt="">` : ''}<span>${c.label}</span></a>`).join('')}
        </div>
      ` : ''}
      ${featured.length ? `
        <h3 class="plp-search-empty-subheading">You Might Like</h3>
        <div class="plp-search-empty-featured plp-results is-grid">${featured.map(p => plpCardHTML(p, cfg)).join('')}</div>
      ` : ''}
    </div>
  `;
}

// ==== Filters sidebar ========================================================
// Filter tooltip copy (2026-09-29, Brenton) — written from the shopper's side, replacing the
// "(placeholder copy)" text that had been waiting on Graham's attribute glossary. Still worth
// a pass by the team for product accuracy. Availability isn't here — its copy changes with
// Build Phase / store set, see rrgAvailabilityTooltip() (session-state.js, spec.md §14.1).
const PLP_FILTER_TOOLTIPS = {
  brand: 'Show only the brands you prefer. Tick as many as you like.',
  colour: 'Narrow your results to the colour or finish you\'re after.',
  priceRange: 'Filter your results by price to see what fits your budget.',
  rating: 'Show only products other customers have rated highly.',
  category: 'Narrow your search to one or more product categories.',
  bikeCount: 'Choose how many bikes you need to carry. We\'ll show carriers that hold at least that many.',
  carrierType: 'Choose where the carrier mounts on your vehicle — on the roof, the tow bar, the rear hatch or a ute tub.',
  vehicleFitType: 'How the product attaches to your vehicle, such as roof rails, roof tracks or fixed mounting points. Set your vehicle to see only what fits.',
  barProfile: 'The shape of the roof bar — aero (wing-shaped), square or round. Many accessories are made to suit a particular bar profile.',
  loadRating: 'The most weight the product is rated to carry. Always stay within your vehicle\'s own roof load limit as well.',
  crossBarQty: 'How many cross bars come in the kit. Most setups use a pair; a single bar is usually for adding to an existing set.',
  platformStyle: 'Flat platforms suit general touring, trays have raised edges to help keep gear contained, and trade styles are built for ladders and long stock.',
  plankDirection: 'Which way the platform\'s slats run — across the vehicle (east–west) or front to back (north–south). It changes how long items and accessories mount.',
  mountType: 'Where the product mounts on your roof rack — the side only, or the side or rear.',
  type: 'The kind of product — a full extension, a mounting bracket or an add-on accessory.',
  sleepingCapacity: 'How many people it sleeps.',
  tentType: 'Hard shell roof top tents are quick to set up and pack away; soft shell tents are usually lighter and roomier.',
  freeStanding: 'Whether it stands up on its own, without being attached to your vehicle.',
  tentOpening: 'How the tent opens and sets up.'
};

function plpFilterGroupHTML(facetDef, isPriority) {
  const cfg = window.PLP_CONFIG;
  // 2026-11-18 (Brenton): options can be region-only (Bike Racks: 5 and 6 bikes are AU/NZ only),
  // can carry a small hint under the label (Roof Boxes: "≤165cm"), and "{c}" in a label is the
  // region's currency symbol (Price bands).
  const sym = typeof regionCurrencySymbol === 'function' ? regionCurrencySymbol() : '$';
  const options = facetDef.options.filter(plpInRegion).map(opt => {
    const count = cfg.products.filter(p => plpMatchesFiltersExcept(p, plpState.activeFilters, facetDef.key, plpState.activeSubcat, plpState.activeSubsubcat) && plpValueMatches(p, facetDef.key, facetDef, opt.value)).length;
    const checked = plpState.activeFilters[facetDef.key] && plpState.activeFilters[facetDef.key].has(String(opt.value));
    return `
      <label class="plp-filter-option ${count === 0 && !checked ? 'is-zero' : ''}">
        <input type="checkbox" data-facet="${facetDef.key}" value="${opt.value}" ${checked ? 'checked' : ''}>
        ${opt.icon ? `<img class="plp-filter-option-icon" src="${opt.icon}" alt="" loading="lazy">` : ''}<span>${plpRegionText(opt).replace(/\{c\}/g, sym)}${opt.hint ? `<small class="plp-filter-option-hint">${opt.hint}</small>` : ''}</span>
        <span class="plp-filter-count">${count}</span>
      </label>
    `;
  }).join('');
  // Tooltip copy — PLP_FILTER_TOOLTIPS below (keyed by facet key, shared by every PLP-family
  // page); facetDef.tooltip lets a page override it for one filter.
  const tooltipCopy = facetDef.tooltip || PLP_FILTER_TOOLTIPS[facetDef.key] || `Narrow your results by ${facetDef.label.toLowerCase()}.`;
  // Phase 2, no store set (spec.md §14.1): short prompt at the top of the Availability filter.
  const ctx = facetDef.key === 'availability' ? rrgStoreContext() : null;
  const storePrompt = ctx && ctx.phase === 2 && !ctx.storeSet
    ? `<p class="plp-filter-store-prompt"><a href="#" data-set-store>Set your store</a> to see local stock</p>`
    : '';
  const tooltipIcon = plpFilterTooltipHTML(tooltipCopy);
  if (isPriority) {
    return `
      <div class="plp-filter-group plp-filter-priority-group" data-facet-group="${facetDef.key}">
        <h4>${plpRegionText(facetDef)} ${tooltipIcon}</h4>
        <div class="plp-filter-options">${options}</div>
      </div>
    `;
  }
  return `
    <details class="plp-filter-group" data-facet-group="${facetDef.key}" open>
      <summary>${plpRegionText(facetDef)} ${tooltipIcon}</summary>
      ${storePrompt}<div class="plp-filter-options">${options}</div>
    </details>
  `;
}

function plpRenderFilters() {
  const cfg = window.PLP_CONFIG;
  if (cfg.isSearch && plpState.searchScope !== 'products') { plpRenderScopeFilters(); return; }
  const priorityWrap = document.getElementById('plpPriorityFilters');
  const standardWrap = document.getElementById('plpStandardFilters');
  const chipsWrap = document.getElementById('plpPriorityChips');
  // Region-only filter groups (2026-11-18) — see plpInRegion.
  const priorityFacets = cfg.facets.priority.filter(plpInRegion);
  const standardFacets = cfg.facets.standard.filter(plpInRegion);
  if (priorityWrap) {
    priorityWrap.innerHTML = priorityFacets.length
      ? `<div class="plp-filter-priority">${priorityFacets.map(f => plpFilterGroupHTML(f, true)).join('')}</div>`
      : '';
  }
  if (standardWrap) {
    standardWrap.innerHTML = standardFacets.map(f => plpFilterGroupHTML(f, false)).join('');
  }
  // Mobile priority chips (spec Section 6) — quick-access row above "Refine Results";
  // tapping one opens the full drawer, scrolled to that filter's group (Section 14 item 3,
  // Brenton's working "maybe" assumption).
  if (chipsWrap) {
    chipsWrap.innerHTML = priorityFacets.map(f => `<button type="button" class="plp-filter-chip" data-chip-facet="${f.key}">${plpRegionText(f)}</button>`).join('');
    chipsWrap.querySelectorAll('[data-chip-facet]').forEach(chip => {
      chip.addEventListener('click', () => plpOpenFilterDrawer(chip.dataset.chipFacet));
    });
  }
  // Stop the tooltip icon's own click/keyboard activation from also toggling the parent
  // <details> open/closed — it sits inside <summary> (standard filter groups only; the
  // priority groups' <h4> isn't a disclosure widget) so a plain click would otherwise bubble
  // into the native summary-toggle behaviour.
  [priorityWrap, standardWrap].forEach(wrap => {
    if (!wrap) return;
    wrap.querySelectorAll('.plp-filter-tooltip').forEach(tip => {
      tip.addEventListener('click', e => e.preventDefault());
      tip.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); });
    });
  });
  [priorityWrap, standardWrap].forEach(wrap => {
    if (!wrap) return;
    wrap.querySelectorAll('[data-facet]').forEach(input => {
      input.addEventListener('change', () => {
        const key = input.dataset.facet;
        const val = input.value;
        if (!plpState.activeFilters[key]) plpState.activeFilters[key] = new Set();
        if (input.checked) plpState.activeFilters[key].add(val); else plpState.activeFilters[key].delete(val);
        plpState.page = 1;
        plpState.visibleCount = PLP_PAGE_SIZE;
        plpRenderFilters();
        plpRenderResults();
        plpSyncFilterDrawerFromMain();
      });
    });
  });
}

// Reset/Clear Filters (2026-09-18 design review — Graham/Tim: no way to clear an active
// selection today, on this prototype or the live site). Since 2026-10-09 (Graham: picked Hitch
// Mounting → Frame Hold, hit Clear, only the sidebar cleared) it also resets the SHOP BY tabs
// and Level 3 cards back to Show All — a full reset to the page's starting state.
function plpClearFilters() {
  if (window.PLP_CONFIG.isSearch && plpState.searchScope !== 'products') {
    plpState.scopeFilters = {};
    plpState.scopeTab = '';
    plpRenderScopeTabs();
    plpRenderScopeFilters();
    plpRenderScopeResults();
    plpSyncFilterDrawerFromMain();
    return;
  }
  plpState.activeFilters = {};
  plpState.activeSubcat = 'all';
  plpState.activeSubsubcat = null;
  plpState.page = 1;
  plpState.visibleCount = PLP_PAGE_SIZE;
  plpRenderShopBy();
  if (window.PLP_CONFIG.isSearch) plpRenderSearchTabs();
  plpRenderFilters();
  plpRenderResults();
  plpRenderFAQ();
  plpRenderCategoryContent();
  plpSyncFilterDrawerFromMain();
}

// Availability filter (spec.md §14.1) — on every product-listing page, added here rather
// than in each page's config so the options/tooltip can follow Build Phase + Nearest Store
// Set live. Replaces a page's own 'availability' facet in place if it has one (search page),
// otherwise goes last. Registered before the other 'rrg-session-change' listeners so a
// store-only selection ("In Stock at North Lakes") is dropped before results re-render once
// the store is unset.
function plpInitAvailabilityFacet() {
  const standard = window.PLP_CONFIG.facets.standard;
  // Phase 2 only (Marc, 2026-10-20, spec.md §24.6 item 7): live has no stock filter.
  if (plpBuildPhase() !== 2) {
    const at = standard.findIndex(f => f.key === 'availability');
    if (at >= 0) standard.splice(at, 1);
    return;
  }
  const def = {
    key: 'availability', label: 'Availability', mode: 'stock',
    get options() { return rrgAvailabilityOptions(); },
    get tooltip() { return rrgAvailabilityTooltip(); }
  };
  const i = standard.findIndex(f => f.key === 'availability');
  if (i >= 0) standard.splice(i, 1, def); else standard.push(def);
  // ?availability=here&store=Kedron — a store page's "Shop what's in stock at Kedron" (spec.md §16
  // item 16). The prototype makes that store the session store so "In Stock at Kedron" applies;
  // production filters by the store in the URL without changing the shopper's saved store.
  const params = new URLSearchParams(location.search);
  if (params.get('availability')) {
    if (params.get('store') && window.rrgSetStore) window.rrgSetStore(params.get('store'));
    plpState.activeFilters.availability = new Set([params.get('availability')]);
  }
  document.addEventListener('rrg-session-change', () => {
    const active = plpState.activeFilters.availability;
    if (active) {
      const valid = new Set(rrgAvailabilityOptions().map(o => String(o.value)));
      [...active].forEach(v => { if (!valid.has(v)) active.delete(v); });
    }
    if (!(window.PLP_CONFIG.isSearch && plpState.searchScope !== 'products')) {
      plpRenderFilters();
      plpSyncFilterDrawerFromMain();
    }
  });
}

// ---- Mobile filter drawer (right-edge slide-out, same convention as the Store Slide-out —
// plp-spec.md Section 6: "no supplied design; build it following the existing right-edge
// slide-out convention already established elsewhere in this prototype") ----
function plpBuildFilterDrawer() {
  if (document.getElementById('plpFilterSlideoutBackdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'store-slideout-backdrop plp-filter-slideout-backdrop';
  backdrop.id = 'plpFilterSlideoutBackdrop';
  backdrop.innerHTML = `
    <div class="store-slideout plp-filter-slideout" role="dialog" aria-modal="true">
      <div class="store-slideout-head">
        <h2>Refine Results</h2>
        <button type="button" class="plp-filter-clear-drawer" id="plpFilterClearDrawer">Clear Filters</button>
        <button type="button" class="store-slideout-close" aria-label="Close">&times;</button>
      </div>
      <div class="store-slideout-body plp-filter-slideout-body" id="plpFilterSlideoutBody"></div>
      <div class="plp-filter-slideout-foot">
        <button type="button" class="btn btn-primary btn-block" id="plpFilterApply">Show Results</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) plpCloseFilterDrawer(); });
  backdrop.querySelector('.store-slideout-close').addEventListener('click', plpCloseFilterDrawer);
  backdrop.querySelector('#plpFilterApply').addEventListener('click', plpCloseFilterDrawer);
  backdrop.querySelector('#plpFilterClearDrawer').addEventListener('click', plpClearFilters);
}

function plpSyncFilterDrawerFromMain() {
  const body = document.getElementById('plpFilterSlideoutBody');
  const priority = document.getElementById('plpPriorityFilters');
  const standard = document.getElementById('plpStandardFilters');
  if (!body || !priority || !standard) return;
  body.innerHTML = priority.innerHTML + standard.innerHTML;
  body.querySelectorAll('[data-facet]').forEach(input => {
    input.addEventListener('change', () => {
      const key = input.dataset.facet;
      const val = input.value;
      if (!plpState.activeFilters[key]) plpState.activeFilters[key] = new Set();
      if (input.checked) plpState.activeFilters[key].add(val); else plpState.activeFilters[key].delete(val);
      plpState.page = 1;
      plpState.visibleCount = PLP_PAGE_SIZE;
      plpRenderFilters();
      plpRenderResults();
      plpSyncFilterDrawerFromMain();
    });
  });
  plpBindScopeFacetInputs(body);
  const applyBtn = document.getElementById('plpFilterApply');
  const resultCount = window.PLP_CONFIG.isSearch && plpState.searchScope !== 'products' ? plpScopeSortedItems().length : plpFilteredSortedProducts().length;
  if (applyBtn) applyBtn.textContent = `Show ${resultCount} Results`;
}

function plpOpenFilterDrawer(scrollToFacetKey) {
  plpSyncFilterDrawerFromMain();
  const backdrop = document.getElementById('plpFilterSlideoutBackdrop');
  if (!backdrop) return;
  backdrop.classList.add('open');
  if (scrollToFacetKey) {
    requestAnimationFrame(() => {
      const target = document.querySelector(`#plpFilterSlideoutBody [data-facet-group="${scrollToFacetKey}"]`);
      if (target) target.scrollIntoView({ block: 'start' });
    });
  }
}
function plpCloseFilterDrawer() {
  const backdrop = document.getElementById('plpFilterSlideoutBackdrop');
  if (backdrop) backdrop.classList.remove('open');
}

// ==== Product card / row ======================================================
// Card design (2026-09-29, from the 2026-09-24 meeting — trialled on the search page, then rolled
// out to every PLP-family page once Brenton signed it off). What changed from the earlier card:
//   - the seasonal sale-tag graphic beside the price is gone;
//   - "Save X%" moves off the price block into a corner ribbon on the image (top-left, grid and
//     list view alike);
//   - sale price and RRP sit together on one line (wrapping under on narrow cards), RRP a touch
//     larger than before;
//   - the price block's spacing matches the rating's, so rating / price / stock read as one
//     evenly spaced group.
// It also applies the Site Admin Panel's build phase: Phase 1 (launch) hides the Best Seller /
// Staff Pick ribbons and Compare Products; Phase 2 shows them.
function plpBuildPhase() {
  return typeof rrgPhaseGet === 'function' ? rrgPhaseGet() : 1;
}

function plpSavePct(product) {
  return product.price && product.wasPrice ? Math.round((1 - product.price / product.wasPrice) * 100) : 0;
}

// Diagonal "SAVE X%" band across the image's top-left corner. In Phase 2 it sits below the
// full-width Best Seller / Staff Pick bar (.plp-card-media:has(.plp-ribbon)) so the two don't
// collide — a stopgap; how ribbons and the Save corner live together is still to be designed.
function plpSaveCornerHTML(product) {
  const pct = plpSavePct(product);
  return pct > 0 ? `<div class="plp-save-corner"><span>Save ${pct}%</span></div>` : '';
}

function plpRibbonHTML(product) {
  // Phase 2 feature, and off by default even then (Brenton, 2026-09-29 — ribbons still need
  // designing properly, so Phase 2 previews the store-aware stock without them). Demo State
  // Panel "Product ribbons" turns them on. Covers every ribbon: Bestseller, Staff Pick and
  // custom text (e.g. "Spring Sale").
  if (plpBuildPhase() === 1 || !plpState.ribbonsEnabled) return '';
  // Bestseller vs Staff Pick — mutually exclusive, Staff Pick wins if a product somehow
  // carries both (plp-spec.md Section 7, Section 14 item 1 — flagged assumption). Full-width
  // bar across the top of the card's media, matching the Figma reference exactly (not a
  // corner badge).
  if (product.ribbon === 'staffpick') return `<div class="plp-ribbon plp-ribbon-staffpick">★ Staff Pick</div>`;
  if (product.ribbon === 'bestseller') return `<div class="plp-ribbon plp-ribbon-bestseller">Bestseller</div>`;
  // Arbitrary custom ribbon text (2026-09-18 design review) — any other truthy string on
  // product.ribbon renders verbatim (e.g. "Discontinued", "Limited Stock Left"). The Racket
  // flagging mechanism behind this is still a blocked/open item (plp-spec.md Section 15).
  if (product.ribbon) return `<div class="plp-ribbon plp-ribbon-custom">${product.ribbon}</div>`;
  return '';
}

// "From $X" prefix for sibling/variant products (2026-09-18 design review) — product.hasOptions
// marks a product that lands on "View Options" instead of a quick Add to Cart (see
// plpCardHTML/plpListCardHTML), same condition this prefix keys off. This demo dataset treats
// the product's own listed price as already being the cheapest option's price (no separate
// sibling records exist to compute a real minimum from).
// Price on Application (2026-09-18, Camping scrape) — a chunk of real scraped Camping SKUs
// have no listed price on the live site (not out of stock, just no price shown in the
// listing). Rather than fabricate a number, show POA and swap the primary action to a
// straight "View Details" link (see plpPrimaryActionHTML) since quick-add needs a real price.
function plpPriceHTML(product) {
  if (!product.price) {
    return `<div class="plp-price plp-price-v2"><div class="plp-price-v2-row"><span class="plp-price-poa">Price on Application</span></div></div>`;
  }
  const now = plpFmtMoney(product.price);
  // No siblings in Phase 1 (spec.md §24 item 6), so no "From" either.
  const hasOptions = product.hasOptions && plpBuildPhase() === 2;
  const from = hasOptions ? `<span class="plp-price-label">From</span>` : '';
  if (!product.wasPrice) {
    return `<div class="plp-price plp-price-v2"><div class="plp-price-v2-row"><span class="plp-price-v2-now">${from}<span class="plp-price-now">${now}</span></span></div></div>`;
  }
  // No "Now" label on sale prices (team decision, 2026-10-27, spec.md §25) — the red price beside
  // the struck-through one carries it. The "RRP" prefix is dropped on cards (2026-09-30, spec.md
  // §16 item 21; the PDP keeps it). Flagged for Graham: the ACCC treats an unlabelled strikethrough
  // as the business's own previous price — see docs/2026-09-30-design-review-analysis.md #21.
  return `
    <div class="plp-price plp-price-v2 plp-price-on-sale-v2">
      <div class="plp-price-v2-row">
        <span class="plp-price-v2-now">${from}<span class="plp-price-now">${now}</span></span>
        <span class="plp-price-v2-was"><span class="plp-price-was">${plpFmtMoney(product.wasPrice)}</span></span>
      </div>
    </div>
  `;
}

// Region-aware (2026-09-29, spec.md §15 L1) — was a hardcoded '$', so UK prices flipped back to $
// on every re-render (filter, sort, page change, resize). fmtAud() in shared.js follows the
// region switcher's currency, same as the PDP.
function plpFmtMoney(n) {
  return fmtAud(n);
}

// No-rating gap (2026-09-18, Camping scrape) — the real Camping category listing tiles don't
// render a star/review widget at all (not zero reviews, just not part of that page's markup),
// so scraped Camping products carry no rating field. Hide the row rather than fabricate stars,
// same pattern as plpSpecsHTML's existing "no specs" guard below.
// Card stars are Phase 2 with the PDP Reviews tab (Graham, 2026-10-19, spec.md §23.7): Build Phase 1
// leaves the row out on every listing that uses these cards.
function plpRatingHTML(product) {
  if (!product.rating || plpBuildPhase() !== 2) return '';
  const full = Math.round(product.rating);
  return `
    <div class="plp-rating">
      <span class="stars">${'★'.repeat(full)}<span class="stars-empty">${'★'.repeat(5 - full)}</span></span>
      <span class="plp-rating-num">${product.rating.toFixed(1)}</span>
      <span class="plp-review-count">(${product.reviews} Reviews)</span>
    </div>
  `;
}

// Show Specs icons (2026-10-20) — the RRG icon set (PLP Icons zip), never emoji. Keyed by spec label,
// so the emoji still sitting in each page's demo data is ignored. Bike-rack and roof-box rows use
// the same files the live product cards use (byte-identical); the rest are the closest match in the
// set. Labels with no fitting icon (Bar Profile, Material, Carrier Type, Watercraft Type, Number of
// Skis/Snowboards…) keep an empty slot so values still line up. Real build: icon per attribute,
// the way live serves /pub/media/wysiwyg/attribute/<code>/icon.webp.
const PLP_SPEC_ICONS = {
  'Product Weight': 'product-weight',
  'Max Total Weight': 'load-rating', 'Max Weight': 'load-rating', 'Load Rating': 'load-rating',
  'Carrier Load Limit': 'load-rating', 'Tow Ball Rating': 'load-rating',
  'Volume': 'volume',
  'External Dimensions': 'external-dims', 'Platform Size (L x W)': 'external-dims', 'Rack Size': 'external-dims',
  'Plank Direction': 'internal-dims',
  'Head Height': 'dims', 'Cross Bar Qty': 'dims', 'Number of Platform Planks': 'dims',
  'Warranty': 'warranty',
  'Colour': 'colour',
  'Wheel Size': 'wheel-size',
  'Wheel Base': 'wheel-base',
  'Mounting Style': 'install', 'Hitch Size': 'install',
  'Coverage': 'coverage',
  'Mount Type': 'awning-mount',
  'Sleeping Capacity': 'sleeping-capacity',
};
function plpSpecIconHTML(spec) {
  let key = PLP_SPEC_ICONS[spec.label];
  if (spec.label === 'Tent Type') key = /soft/i.test(spec.value) ? 'tent-soft-shell' : 'tent-hard-shell';
  return `<span class="plp-spec-icon">${key ? `<img src="${RRG_PROTO}_shared/spec-icons/${key}.webp" alt="" loading="lazy">` : ''}</span>`;
}

// On phones, Show Specs goes to the PDP's Specifications tab instead (Graham, 2026-10-15, spec.md
// §24 item 9): two cards a row leave the spec rows one word wide. plpRenderResults() re-runs on
// resize, so the switch follows the window. Demo products have no PDP URL, so they use Simple's.
// Grid cards are too narrow for long values like Thule's warranty ("2 Years plus an extra 3 Years
// when registered on Thule's website after purchase"), so Grid cuts them at 30 characters and
// shows the full value on hover (Graham, 2026-10-20, spec.md §24.6 item 9). List view shows USPs + specs, values in full.
const PLP_SPEC_VALUE_MAX = 30;
function plpSpecValueHTML(value) {
  const full = String(value);
  if (plpState.view !== 'grid' || full.length <= PLP_SPEC_VALUE_MAX) return `<span class="plp-spec-value">${full}</span>`;
  const cut = full.slice(0, PLP_SPEC_VALUE_MAX).replace(/[\s,.;:-]+\S*$/, '').trimEnd() + '…';
  const attr = full.replace(/"/g, '&quot;');
  return `<span class="plp-spec-value is-cut" title="${attr}" aria-label="${attr}" tabindex="0">${cut}</span>`;
}

function plpSpecsHTML(product) {
  if (!product.specs || !product.specs.length) return '';
  if (window.matchMedia('(max-width: 640px)').matches) {
    const pdp = product.url && product.url !== '#' ? product.url : RRG_PROTO + 'simple/index.html';
    return `<a class="plp-specs plp-specs-toggle plp-specs-link" href="${pdp}#specs">Show Specs</a>`;
  }
  return `
    <details class="plp-specs">
      <summary class="plp-specs-toggle"><span class="plp-specs-toggle-show">Show Specs</span><span class="plp-specs-toggle-hide">Hide Specs</span></summary>
      <div class="plp-specs-panel">
        ${product.specs.map(s => `<div class="plp-spec-row">${plpSpecIconHTML(s)}<span class="plp-spec-label">${s.label}</span>${plpSpecValueHTML(s.value)}</div>`).join('')}
      </div>
    </details>
  `;
}

// List view shows the specs open, under the USPs (2026-10-27, spec.md §25) — the middle column has the
// room grid cards don't, so nothing hides behind Show Specs. Same rows and RRG icons as grid's panel.
// List view specs (Graham, 2026-10-27; Brenton, 2026-10-28, spec.md §26 item 3): same 13px as the USPs,
// label and value on one line, two to a row. A spec whose label + value is too long for half a row (a
// warranty, "Number of Platform Planks 4") takes a full row, after the short ones. At most 3 rows show;
// the rest sit behind "Show more specs (+N)" (all short specs: 5-6 fit). Phones: one per row.
const PLP_LIST_SPEC_HALF = 22; // characters of "Label value" that fit half a row at 13px
const PLP_LIST_SPEC_ROWS = 3;
const plpListSpecsOpen = new Set(); // product ids expanded, kept across re-renders (resize, filters)
function plpListSpecsHTML(product) {
  if (!product.specs || !product.specs.length) return '';
  const isWide = s => (s.label.length + 1 + String(s.value).length) > PLP_LIST_SPEC_HALF;
  const short = product.specs.filter(s => !isWide(s)), wide = product.specs.filter(isWide);
  const ordered = [...short, ...wide];
  // How many fit in the row budget: short specs pair up, each wide spec is a row of its own.
  let shown = 0, rows = 0;
  for (const s of ordered) {
    const startsRow = isWide(s) || shown >= short.length || shown % 2 === 0;
    if (startsRow && rows === PLP_LIST_SPEC_ROWS) break;
    if (startsRow) rows++;
    shown++;
  }
  const extra = ordered.length - shown;
  const open = plpListSpecsOpen.has(String(product.id));
  const cells = ordered.map((s, i) => `<div class="plp-spec-row${isWide(s) ? ' is-wide' : ''}${i >= shown ? ' is-extra' : ''}">${plpSpecIconHTML(s)}<span class="plp-spec-text"><span class="plp-spec-label">${s.label}</span> ${plpSpecValueHTML(s.value)}</span></div>`).join('');
  const more = extra ? `<button type="button" class="plp-list-specs-more" data-list-specs-more="${product.id}" aria-expanded="${open}">${open ? 'Show fewer specs' : `Show more specs (+${extra})`}</button>` : '';
  return `<div class="plp-specs-panel plp-list-specs${open ? ' is-open' : ''}">${cells}${more}</div>`;
}
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-list-specs-more]');
  if (!btn) return;
  const id = btn.dataset.listSpecsMore;
  const open = !plpListSpecsOpen.has(id);
  open ? plpListSpecsOpen.add(id) : plpListSpecsOpen.delete(id);
  const panel = btn.closest('.plp-list-specs');
  panel.classList.toggle('is-open', open);
  btn.setAttribute('aria-expanded', open);
  btn.textContent = open ? 'Show fewer specs' : `Show more specs (+${panel.querySelectorAll('.is-extra').length})`;
});

function applyPlpRibbonsFlag(on) {
  plpState.ribbonsEnabled = on;
  plpRenderResults();
}

function plpCompareCheckHTML(product) {
  if (!plpState.compareEnabled) return '';
  if (plpBuildPhase() === 1) return ''; // Phase 2 feature
  const checked = plpState.compareSelected.includes(product.id);
  const disabled = !checked && plpState.compareSelected.length >= 2;
  return `
    <label class="plp-compare-check ${disabled ? 'is-disabled' : ''}">
      <input type="checkbox" data-compare-id="${product.id}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
      <span>Compare Product</span>
    </label>
  `;
}

// Phase 2 store stock for a card (here | nearby | warehouse, relative to the session's
// nearest store). Real build: per-store inventory feed. Demo: a product can set
// product.storeStock explicitly; otherwise one is picked from its id so a Phase 2 grid shows
// a realistic mix without hand-editing every product.
function plpStoreStock(product) {
  if (product.storeStock) return product.storeStock;
  const n = String(product.id || product.name || '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return ['here', 'nearby', 'warehouse'][n % 3];
}

// Card stock line — wording from the shared rrgStockStatus() (session-state.js, spec.md
// §14.1), so cards, the PDP and the Availability filter always agree. Phase 1: "In Stock
// Online"; Phase 2 with a store set names the store that has it. out_of_stock (2026-09-18,
// Camping re-scrape) is a real gap — several real Camping SKUs are genuinely OutOfStock per
// the live PDP's own schema.org availability; see plpPrimaryActionHTML() for the matching
// disabled primary action.
// The ⓘ (spec.md §16 item 19) is its own tap target, separate from the card link: tap, hover or
// focus opens a small popover with the detail the one-line label leaves out (see
// rrgStockStatus() for the wording). Task-critical info never lives only in it.
function plpStockLineHTML(product) {
  const s = rrgStockStatus(product.stock, plpStoreStock(product));
  const tip = s.tip ? `<button type="button" class="stock-info" aria-label="Stock details" aria-expanded="false" data-stock-tip="${s.tip.replace(/"/g, '&quot;')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></svg></button>` : '';
  return `<div class="plp-stock-line ${s.tone}"><span>${s.labelHTML || s.label}</span>${tip}</div>`;
}

// One shared popover for every card's ⓘ. Opens on tap/click (pinned until tapped again, Escape,
// or a click elsewhere) and on hover or keyboard focus; positioned under the button, kept on screen.
(function initStockTips() {
  let pop = null, owner = null, pinned = false, hideTimer = null;
  const ensure = () => {
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'stock-tip-pop';
    pop.setAttribute('role', 'status');
    pop.hidden = true;
    pop.addEventListener('mouseenter', () => clearTimeout(hideTimer));
    pop.addEventListener('mouseleave', () => { if (!pinned) hideSoon(); });
    document.body.appendChild(pop);
    return pop;
  };
  const place = btn => {
    const r = btn.getBoundingClientRect();
    const w = Math.min(280, window.innerWidth - 24);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.top = (r.bottom + 8) + 'px';
  };
  const show = (btn, pin) => {
    ensure(); clearTimeout(hideTimer);
    if (owner && owner !== btn) owner.setAttribute('aria-expanded', 'false');
    owner = btn; pinned = pin;
    pop.innerHTML = btn.dataset.stockTip;
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    place(btn);
  };
  const hide = () => {
    if (!pop || pop.hidden) return;
    pop.hidden = true; pinned = false;
    if (owner) owner.setAttribute('aria-expanded', 'false');
    owner = null;
  };
  const hideSoon = () => { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 150); };
  document.addEventListener('click', e => {
    const btn = e.target.closest('.stock-info');
    if (btn) { e.preventDefault(); e.stopPropagation(); if (owner === btn && pinned) hide(); else show(btn, true); return; }
    if (pop && !pop.contains(e.target)) hide();
  });
  document.addEventListener('mouseover', e => {
    const btn = e.target.closest('.stock-info');
    if (btn && window.matchMedia('(hover: hover)').matches && !pinned) show(btn, false);
  });
  document.addEventListener('mouseout', e => {
    const btn = e.target.closest('.stock-info');
    if (btn && !pinned && !btn.contains(e.relatedTarget)) hideSoon();
  });
  document.addEventListener('focusin', e => { const btn = e.target.closest('.stock-info'); if (btn && !pinned) show(btn, false); });
  document.addEventListener('focusout', e => {
    if (!e.target.closest('.stock-info') || pinned) return;
    if (pop && pop.contains(e.relatedTarget)) return;
    hideSoon();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && owner) { const b = owner; hide(); b.focus(); } });
  window.addEventListener('scroll', () => { if (owner) place(owner); }, { passive: true });
  window.addEventListener('resize', hide);
})();

// "Set your store" line (spec.md §16 item 20) — one slim line above the results when store-level
// stock exists (Phase 2) but no store is set. Dismissible for the session; gone once a store is set.
const PLP_SET_STORE_DISMISS_KEY = 'rrgSetStoreLineDismissed';
function plpRenderSetStoreLine() {
  const wrap = document.getElementById('plpResults');
  if (!wrap) return;
  let line = document.getElementById('plpSetStoreLine');
  if (!line) {
    line = document.createElement('div');
    line.id = 'plpSetStoreLine';
    line.className = 'plp-set-store-line';
    line.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 22s7-7.58 7-13A7 7 0 1 0 5 9c0 5.42 7 13 7 13zm0-9a4 4 0 1 1 0-8 4 4 0 0 1 0 8z"/></svg><span><a href="#" data-set-store>Set your store</a> to see what's in stock near you</span><button type="button" class="plp-set-store-close" aria-label="Dismiss">&times;</button>`;
    line.querySelector('.plp-set-store-close').addEventListener('click', () => {
      try { sessionStorage.setItem(PLP_SET_STORE_DISMISS_KEY, '1'); } catch (e) {}
      line.hidden = true;
    });
    wrap.before(line);
  }
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(PLP_SET_STORE_DISMISS_KEY) === '1'; } catch (e) {}
  const ctx = rrgStoreContext();
  line.hidden = dismissed || ctx.phase !== 2 || ctx.storeSet;
}
document.addEventListener('rrg-session-change', plpRenderSetStoreLine);

// Real brand-logo assets where one already exists in _shared/ (reused verbatim from the PDP
// templates); brands with no supplied logo file fall back to a plain text wordmark, same
// convention as shared.css's .brand-logo-text on the PDP decision panel.
function plpBrandHTML(product) {
  if (product.brandLogo) return `<img class="plp-card-brand-logo" src="${product.brandLogo}" alt="${product.brand}">`;
  return `<div class="plp-card-brand-text">${product.brand}</div>`;
}

// Primary card action (2026-09-18 design review): simple/single-SKU products get a quick
// Add to Cart button; products with sibling/variant options (product.hasOptions) get
// "View Options" through to the PDP instead — no quick add, since the customer needs to pick
// an option first. Independent of cfg.vrs (VRS/Fitment Gallery is a separate concern), so a
// VRS product can be either state just like a standard one.
function plpPrimaryActionHTML(product, blockClass) {
  // Discontinued is treated like Out of Stock on cards (spec.md §15 L4) — the PDP hides its Add
  // to Cart for both, so a card must never offer a live one.
  const stockKey = rrgStockKey(product.stock);
  if (stockKey === 'out_of_stock' || stockKey === 'discontinued') {
    return `<button type="button" class="btn btn-outline plp-view-options-btn${blockClass ? ' ' + blockClass : ''}" disabled>${stockKey === 'discontinued' ? 'Discontinued' : 'Out of Stock'}</button>`;
  }
  if (!product.price) {
    return `<a href="${product.url || '#'}" class="btn btn-outline plp-view-options-btn${blockClass ? ' ' + blockClass : ''}">View Details</a>`;
  }
  // Rack Friday Phase 1 (Graham, 2026-10-15, spec.md §24 items 6-7): every card says "View Details"
  // and goes to the PDP, as the live site does. No quick Add to Cart, and no siblings (View Options).
  if (plpBuildPhase() === 1) {
    return `<a href="${product.url || '#'}" class="btn btn-cta plp-view-details-btn${blockClass ? ' ' + blockClass : ''}">View Details</a>`;
  }
  if (product.hasOptions) {
    return `<a href="#" class="btn btn-cta plp-view-options-btn${blockClass ? ' ' + blockClass : ''}">View Options</a>`;
  }
  // Cart icon (2026-09-19 follow-up) — same outline glyph as the header cart, sized down via
  // .plp-btn-icon rather than reusing the header's own sizing rules.
  return `<button type="button" class="btn btn-cta plp-addtocart-btn${blockClass ? ' ' + blockClass : ''}" data-addtocart-id="${product.id}" data-cart-item="${plpCartItemAttr(product)}"><svg class="plp-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.4 12.2a2 2 0 0 0 2 1.8h7.6a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="10" cy="20" r="1.4" fill="currentColor" stroke="none"/><circle cx="17" cy="20" r="1.4" fill="currentColor" stroke="none"/></svg>Add to Cart</button>`;
}

// The card's line for the shared demo cart (cart.js, docs/checkout/checkout-spec.md). A vehicle-
// specific product records which session vehicle it fits (RRG_VEHICLES key) for the cart's fit line.
function plpCartItemAttr(product) {
  const fitKey = product.fitsVehicle && typeof RRG_VEHICLES !== 'undefined'
    ? Object.keys(RRG_VEHICLES).find(k => RRG_VEHICLES[k].plpKey === product.fitsVehicle) : undefined;
  const item = { sku: String(product.sku || product.id), brand: product.brand || '', name: product.name, price: product.price,
    wasPrice: product.wasPrice || null, image: product.image || '', url: '#', fitsVehicle: fitKey,
    pkgCategory: product.pkgCategory }; // Package Deal role (cart.js rrgPackageCategory), when the page sets one
  return JSON.stringify(item).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

// Package Deal strip along the bottom of the card (spec.md §19 phase 6, 2026-10-06) — like the UK
// store's "Package Deals Available" strip, but it opens our drawer for THIS product (the UK one led
// to a generic page and lost the product). Percentages only: no deal price on the PLP (the meeting:
// RRP + sale price are already there, a third price confuses). Racks and qualifying accessories only.
// A listing product as a cart line, for the Package Deal drawer (card strip + banner).
const plpPackageItem = product => ({ sku: String(product.sku || product.id), brand: product.brand || '', name: product.name, price: product.price,
  wasPrice: product.wasPrice || null, image: product.image || '', url: product.url || '#', pkgCategory: product.pkgCategory });
function plpPackageStripHTML(product) {
  // Build Phase 1: no Package Deal, so nothing here (spec.md §23 item 25).
  if (typeof rrgPackageRole !== 'function' || (typeof rrgPackageOn === 'function' && !rrgPackageOn())) return '';
  const item = plpPackageItem(product);
  const role = rrgPackageRole(item);
  if (!role) return '';
  // 2026-11-25 (Graham/Scott): the deal moved from a strip along the card's bottom edge to ONE blue line
  // directly under the price, and it says "a further" because it stacks on the sale price. Two versions:
  // no rack in the cart yet = a soft hint; rack already in the cart = "you've qualified" with the dollar saving.
  const qualified = rrgPackageDeal().hasRack;
  const text = role === 'rmp'
    ? (qualified ? `You've qualified: save a further <b>${rrgMoney(rrgPackageSaving(item))}</b>` : `Save a further <b>${rrgPctLabel(rrgPackageRate(item))}</b> with a roof rack`)
    : `Save up to a further <b>${rrgPackageRateMax()}</b> on accessories`;
  return `<button type="button" class="plp-pkg-line${role === 'rmp' && qualified ? ' is-qualified' : ''}" data-package-open data-package-item="${String(JSON.stringify(item)).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${RRG_PACKAGE_ICON}<span>${text}</span></button>`;
}

// The card lines depend on the cart (rack in it or not): refresh them in place when it changes,
// without redrawing the grid. The line carries its own item, so it can rebuild itself.
document.addEventListener('rrg-cart-change', () => {
  document.querySelectorAll('.plp-pkg-line').forEach(el => {
    let item; try { item = JSON.parse(el.dataset.packageItem); } catch (e) { return; }
    el.outerHTML = plpPackageStripHTML(item);
  });
});

function plpCardHTML(product, cfg) {
  const primaryBtn = plpPrimaryActionHTML(product, cfg.vrs ? '' : 'btn-block');
  const vrsRow = cfg.vrs ? `
    <div class="plp-vrs-actions">
      <button type="button" class="btn btn-outline plp-fitgallery-btn" data-fitgallery-id="${product.id}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
        Fitment Gallery (${product.fitmentCount})
      </button>
      ${primaryBtn}
    </div>
  ` : primaryBtn;

  return `
    <div class="plp-card" data-product-id="${product.id}">
      <a href="${product.url || '#'}" class="plp-card-media-link">
        <div class="plp-card-media ${product.imageSvg ? 'is-placeholder' : ''}">
          ${plpRibbonHTML(product)}
          ${plpSaveCornerHTML(product)}
          ${product.imageSvg ? product.imageSvg : `<img class="plp-card-photo" src="${product.image}" alt="${product.name}">`}
        </div>
      </a>
      <div class="plp-card-body">
        ${plpBrandHTML(product)}
        <h3 class="plp-card-title"><a href="${product.url || '#'}" class="plp-card-title-link">${product.name}</a></h3>
        ${plpFitStatusHTML(product)}
        ${plpCompatNoteHTML(product)}
        ${plpRatingHTML(product)}
        ${plpPriceHTML(product)}
        ${plpPackageStripHTML(product)}
        ${plpStockLineHTML(product)}
        ${plpSpecsHTML(product)}
        <div class="plp-card-actions">
          ${vrsRow}
          ${plpCompareCheckHTML(product)}
        </div>
      </div>
    </div>
  `;
}

// List view's own 3-column layout (image | info | actions, 1:2:1) — different enough from
// the grid card (USPs + always-open specs, Fitment Gallery under the photo instead of paired with
// View Options) that reusing plpCardHTML with view-conditional bits would be harder to follow
// than a dedicated function. The info column follows the grid card's order — brand, name,
// fitment, rating (2026-09-29, Brenton; brand used to overlay the photo, fitment sat above the
// name). The Save band is a direct child of the card here, so it sits in the card's own corner
// rather than the inset photo's.
function plpListCardHTML(product, cfg) {
  const fitGalleryBtn = cfg.vrs ? `
    <button type="button" class="btn btn-outline plp-fitgallery-btn" data-fitgallery-id="${product.id}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
      Fitment Gallery (${product.fitmentCount})
    </button>
  ` : '';
  const usps = (product.usps && product.usps.length)
    ? `<ul class="plp-list-usps">${product.usps.map(u => `<li>${u}</li>`).join('')}</ul>`
    : '';

  return `
    <div class="plp-card" data-product-id="${product.id}">
      ${plpSaveCornerHTML(product)}
      <div class="plp-list-col-media">
        <a href="${product.url || '#'}" class="plp-card-media-link">
          <div class="plp-card-media ${product.imageSvg ? 'is-placeholder' : ''}">
            ${product.imageSvg ? product.imageSvg : `<img class="plp-card-photo" src="${product.image}" alt="${product.name}">`}
          </div>
        </a>
        ${fitGalleryBtn}
      </div>
      <div class="plp-list-col-info">
        ${plpBrandHTML(product)}
        <h3 class="plp-card-title"><a href="${product.url || '#'}" class="plp-card-title-link">${product.name}</a></h3>
        ${plpFitStatusHTML(product)}
        ${plpCompatNoteHTML(product)}
        ${plpRatingHTML(product)}
        ${usps}
        ${plpListSpecsHTML(product)}
      </div>
      <div class="plp-list-col-actions">
        ${plpRibbonHTML(product)}
        ${plpPriceHTML(product)}
        ${plpPackageStripHTML(product)}
        ${plpStockLineHTML(product)}
        ${plpPrimaryActionHTML(product)}
        ${plpCompareCheckHTML(product)}
      </div>
    </div>
  `;
}

// ==== Results (grid/list) + pagination =======================================
function plpRenderResults() {
  const cfg = window.PLP_CONFIG;
  if (cfg.isSearch && plpState.searchScope !== 'products') { plpRenderScopeResults(); return; }
  const wrap = document.getElementById('plpResults');
  plpRenderSetStoreLine();
  plpRenderVehicleChip();
  plpRenderRangeContext();
  const countLabel = document.getElementById('plpResultCount');
  const mobileCountLabel = document.getElementById('plpResultCountMobile');
  if (!wrap) return;

  // A Level 3 selection only means something within the category it belongs to — if the
  // Category quick-tab/filter changed since it was set (or the sidebar Category checkbox was
  // used directly, which doesn't go through plpSelectSearchCategory's own reset), drop it
  // before filtering rather than silently matching nothing in the new category.
  if (cfg.isSearch && plpState.activeSubsubcat) {
    const activeEntry = plpActiveSearchCategoryEntry();
    if (!activeEntry || !(activeEntry.children || []).some(c => c.key === plpState.activeSubsubcat)) {
      plpState.activeSubsubcat = null;
    }
  }

  if (!cfg.isSearch) plpRenderShopBy(); // tab counts follow the filters (2026-10-06)
  const all = plpFilteredSortedProducts();
  const total = all.length;

  // Plain PLP with nothing left (possible now that tabs keep filters, or from a URL's filters):
  // say so and offer Clear Filters, instead of an empty grid.
  if (!cfg.isSearch && total === 0) {
    wrap.className = 'plp-results plp-results-empty';
    const hiddenEmpty = plpHiddenFilterOn() && !cfg.products.some(p => plpProductInRegion(p) && plpHiddenMatch(p));
    const noun = (cfg.compatNoun || 'Accessories').toLowerCase();
    if (hiddenEmpty) {
      // Nothing in the hidden filter at all, for any vehicle (in the prototype: a range the mock data doesn't stock,
      // or no accessory in this category checked against the range yet).
      const range = rrgEsc(plpRackRangeName());
      wrap.innerHTML = cfg.compatAccessories
        ? `<div class="plp-empty-filters"><h3>No ${rrgEsc(noun)} confirmed for ${range} yet</h3><p>Talk to our team and we'll check your setup, or browse the full range.</p><a class="btn btn-outline btn-sm" href="${plpClearHiddenHref()}">See all ${rrgEsc(noun)}</a></div>`
        : `<div class="plp-empty-filters"><h3>${plpState.compatWith ? 'No compatible racks listed right now' : `No ${range} racks listed right now`}</h3><p>Talk to our team about this range, or browse every roof rack.</p><a class="btn btn-outline btn-sm" href="${plpClearHiddenHref()}">See all roof racks</a></div>`;
    } else if (plpRackRangeVehicleEmpty()) {
      const range = rrgEsc(plpRackRangeName()), model = rrgVehicleModel(rrgVehicle());
      wrap.innerHTML = plpState.compatWith
        ? `<div class="plp-empty-filters"><h3>No compatible racks fit your ${rrgEsc(model)}</h3><p>We don't have a rack for your ${rrgEsc(rrgVehicle().label)} that suits the ${rrgEsc(plpState.rackRangeAccessory)} yet.</p><a class="btn btn-outline btn-sm" href="${plpRackRangeUrl({ fit: 'all' })}">See all compatible racks</a></div>`
        : `<div class="plp-empty-filters"><h3>No racks in this range fit your ${rrgEsc(model)}</h3><p>We don't have a ${range} rack for your ${rrgEsc(rrgVehicle().label)} yet.</p><a class="btn btn-outline btn-sm" href="${plpRackRangeUrl({ fit: 'all' })}">See all ${range} racks</a></div>`;
    } else {
      wrap.innerHTML = `<div class="plp-empty-filters"><h3>No products match these filters</h3><p>Try another tab, or clear the filters to see the full range.</p><button type="button" class="btn btn-outline btn-sm" data-plp-empty-clear>Clear Filters</button></div>`;
      wrap.querySelector('[data-plp-empty-clear]').addEventListener('click', plpClearFilters);
    }
    if (countLabel) countLabel.textContent = '0 results';
    if (mobileCountLabel) mobileCountLabel.textContent = '0 results';
    const l3 = document.getElementById('plpLevel3Row');
    if (l3) { l3.hidden = true; l3.innerHTML = ''; }
    plpRenderPagination(0);
    return;
  }

  if (cfg.isSearch && total === 0) {
    wrap.className = 'plp-results plp-results-empty';
    wrap.innerHTML = plpZeroResultsHTML();
    if (countLabel) countLabel.textContent = '';
    if (mobileCountLabel) mobileCountLabel.textContent = '';
    wrap.querySelectorAll('.plp-search-empty-other [data-scope]').forEach(btn => {
      btn.addEventListener('click', () => { plpSetSearchScope(btn.dataset.scope); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    });
    plpRenderSearchVehicleStrip();
    const emptyLevel3Row = document.getElementById('plpLevel3Row');
    if (emptyLevel3Row) { emptyLevel3Row.hidden = true; emptyLevel3Row.innerHTML = ''; }
    plpRenderPagination(0);
    plpBindCardEvents();
    return;
  }

  // Desktop: numbered pages. Mobile: cumulative "Load More (N)" (spec Section 8).
  const isMobile = window.matchMedia('(max-width:900px)').matches;
  let visible;
  if (isMobile) {
    visible = all.slice(0, plpState.visibleCount);
  } else {
    const start = (plpState.page - 1) * PLP_PAGE_SIZE;
    visible = all.slice(start, start + PLP_PAGE_SIZE);
  }

  wrap.className = `plp-results ${plpState.view === 'list' ? 'is-list' : 'is-grid'}`;
  const cardsArr = visible.map(p => plpState.view === 'list' ? plpListCardHTML(p, cfg) : plpCardHTML(p, cfg));

  // Nav-depth Level 3 icon cards (2026-09-18 review item 39/40, revised same day after Brenton
  // saw the first pass): originally merged into the results grid as leading cells, but sharing
  // a grid row with a full product card stretched the icon cards to match its height, leaving
  // them tall and sparse. Now a dedicated row of their own — .plp-level3-row, fixed at 5
  // columns on desktop regardless of how many children a tab has — sitting above the results
  // grid rather than inside it. Only on the first page (see plpBindCardEvents() for the click
  // binding, which now targets this row instead of #plpResults).
  const activeTile = cfg.isSearch ? plpActiveSearchCategoryEntry() : (cfg.shopBy || []).find(t => t.key === plpState.activeSubcat);
  const showLevel3 = activeTile && activeTile.children && activeTile.children.length && (isMobile || plpState.page === 1);
  let level3Row = document.getElementById('plpLevel3Row');
  if (showLevel3) {
    if (!level3Row) {
      level3Row = document.createElement('div');
      level3Row.className = 'plp-level3-row';
      level3Row.id = 'plpLevel3Row';
      wrap.parentElement.insertBefore(level3Row, wrap);
    }
    level3Row.hidden = false;
    level3Row.style.setProperty('--plp-cards', Math.min(6, Math.max(5, activeTile.children.filter(plpInRegion).length))); // 6 cards fill one row instead of orphaning the 6th
    level3Row.innerHTML = activeTile.children.filter(plpInRegion).map(child => {
      const count = cfg.products.filter(p => plpMatchesFiltersExcept(p, plpState.activeFilters, null, plpState.activeSubcat, child.key)).length;
      return plpIconCardHTML(child, count);
    }).join('');
  } else if (level3Row) {
    level3Row.hidden = true;
    level3Row.innerHTML = '';
  }

  // Level 4 (2026-11-25, Brenton): when the selected Level 3 card has children of its own, a
  // second card row sits directly under the Level 3 row (which stays put, so the shopper can
  // still jump sideways to another Level 3). Same card, same size.
  const l3Active = !cfg.isSearch && activeTile && activeTile.children
    ? activeTile.children.find(c => c.key === plpState.activeSubsubcat || (c.children || []).some(x => x.key === plpState.activeSubsubcat))
    : null;
  const showLevel4 = l3Active && l3Active.children && l3Active.children.length && (isMobile || plpState.page === 1);
  let level4Row = document.getElementById('plpLevel4Row');
  if (showLevel4) {
    if (!level4Row) {
      level4Row = document.createElement('div');
      level4Row.className = 'plp-level3-row plp-level4-row';
      level4Row.id = 'plpLevel4Row';
      wrap.parentElement.insertBefore(level4Row, wrap);
    }
    level4Row.hidden = false;
    level4Row.innerHTML = l3Active.children.filter(plpInRegion).map(child => {
      const count = cfg.products.filter(p => plpMatchesFiltersExcept(p, plpState.activeFilters, null, plpState.activeSubcat, child.key)).length;
      return plpIconCardHTML({ ...child, parentKey: l3Active.key }, count);
    }).join('');
  } else if (level4Row) {
    level4Row.hidden = true;
    level4Row.innerHTML = '';
  }

  // Fitment Gallery, once per results page, at position 2 (spec Section 9): 2nd row in list
  // view (index 2), directly after the first full row in grid view (index = plpState.gridCols,
  // the Demo State Panel's 3/4-per-row test toggle — the closest fixed position to "first
  // full row" without measuring live responsive reflow, same simplification this prototype
  // set already applies elsewhere to "row"-based rules that only truly hold at one
  // breakpoint). Only on VRS categories with a vehicle set — never standard PLPs, never
  // Simple state. Needs at least PLP_FIT_GALLERY_MIN fitments to fill the row; fewer and it's left
  // out (Graham, 2026-10-15, spec.md §24 item 16).
  if (cfg.vrs && plpVehicleIsSet() && total > 0 && plpFitGalleryCount() >= PLP_FIT_GALLERY_MIN) {
    const insertAt = Math.min(plpState.view === 'list' ? 2 : plpState.gridCols, cardsArr.length);
    cardsArr.splice(insertAt, 0, plpFitGallerySectionHTML());
  }

  wrap.innerHTML = cardsArr.join('') || `<div class="plp-no-results">No products match the selected filters.</div>`;

  // No "for <query>" suffix on the search page any more — the heading line already says it.
  const searchSuffix = '';
  if (countLabel) {
    const from = total === 0 ? 0 : (isMobile ? 1 : (plpState.page - 1) * PLP_PAGE_SIZE + 1);
    const to = isMobile ? visible.length : Math.min(plpState.page * PLP_PAGE_SIZE, total);
    countLabel.textContent = `Showing ${from}-${to} of ${total} Results${searchSuffix}`;
  }
  if (mobileCountLabel) mobileCountLabel.textContent = `Showing ${visible.length} of ${total} Results${searchSuffix}`;

  plpRenderPagination(total);
  plpBindCardEvents();
  if (cfg.isSearch) plpRenderSearchVehicleStrip();
  if (cfg.vrs && plpVehicleIsSet() && plpFitGalleryCount() >= PLP_FIT_GALLERY_MIN) {
    plpInitFitGalleryWidget();
  }
}

function plpRenderPagination(total) {
  const desktopWrap = document.getElementById('plpPaginationDesktop');
  const mobileWrap = document.getElementById('plpPaginationMobile');
  if (total === 0) {
    if (desktopWrap) desktopWrap.innerHTML = '';
    if (mobileWrap) mobileWrap.innerHTML = '';
    return;
  }
  const pageCount = Math.max(1, Math.ceil(total / PLP_PAGE_SIZE));
  if (desktopWrap) {
    if (pageCount <= 1) { desktopWrap.innerHTML = ''; }
    else {
      let html = `<button type="button" class="plp-page-btn" data-page="${Math.max(1, plpState.page - 1)}" ${plpState.page === 1 ? 'disabled' : ''}>&lsaquo;</button>`;
      for (let i = 1; i <= pageCount; i++) {
        html += `<button type="button" class="plp-page-btn ${i === plpState.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
      }
      html += `<button type="button" class="plp-page-btn" data-page="${Math.min(pageCount, plpState.page + 1)}" ${plpState.page === pageCount ? 'disabled' : ''}>&rsaquo;</button>`;
      desktopWrap.innerHTML = html;
      desktopWrap.querySelectorAll('[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
          plpState.page = Number(btn.dataset.page);
          plpRenderResults();
          window.scrollTo({ top: document.getElementById('plpResults').offsetTop - 100, behavior: 'smooth' });
        });
      });
    }
  }
  if (mobileWrap) {
    const isDone = plpState.visibleCount >= total;
    mobileWrap.innerHTML = isDone ? '' : `<button type="button" class="btn btn-outline btn-block" id="plpShowMore">Load More (${Math.min(PLP_PAGE_SIZE, total - plpState.visibleCount)})</button>`;
    const showMoreBtn = document.getElementById('plpShowMore');
    if (showMoreBtn) showMoreBtn.addEventListener('click', () => {
      plpState.visibleCount += PLP_PAGE_SIZE;
      plpRenderResults();
    });
  }
}

function plpBindCardEvents() {
  document.querySelectorAll('#plpResults [data-compare-id]').forEach(input => {
    input.addEventListener('change', () => {
      const id = input.dataset.compareId;
      if (input.checked) {
        if (plpState.compareSelected.length < 2) plpState.compareSelected.push(id);
      } else {
        plpState.compareSelected = plpState.compareSelected.filter(x => x !== id);
      }
      plpRenderResults();
      plpUpdateCompareBar();
    });
  });
  document.querySelectorAll('#plpResults [data-fitgallery-id]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const cfg = window.PLP_CONFIG;
      const product = cfg.products.find(p => p.id === btn.dataset.fitgalleryId);
      if (product) plpOpenRowFitGallery(product);
    });
  });
  // Quick Add to Cart — the shared cart (cart.js) adds the line from the button's data-cart-item
  // and opens the mini-cart (2026-09-30, docs/checkout/checkout-spec.md). This listener runs first
  // and opens the "different vehicle" notice when needed; the mini-cart then stays closed.
  document.querySelectorAll('#plpResults [data-addtocart-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const product = window.PLP_CONFIG.products.find(p => p.id === btn.dataset.addtocartId);
      if (product) plpMaybeShowVehicleNotice(product);
    });
  });
  document.querySelectorAll('#plpLevel3Row [data-subsubcat], #plpLevel4Row [data-subsubcat]').forEach(btn => {
    btn.addEventListener('click', () => plpSelectSubsubcat(btn.dataset.subsubcat, btn.dataset.parent));
  });
}

// ==== Sort / view toggle ======================================================
function plpInitToolbar() {
  const sortSelect = document.getElementById('plpSort');
  // Options come from the one list (PLP_PRODUCT_SORT_OPTIONS) instead of being repeated in every
  // page's markup (spec.md §15 L6).
  // A page can add its own (PLP_CONFIG.sortOptions — Clearance adds Biggest Saving, its default).
  if (sortSelect && !sortSelect.options.length) sortSelect.innerHTML = (window.PLP_CONFIG.sortOptions || PLP_PRODUCT_SORT_OPTIONS)
    .filter(([v]) => !PLP_PHASE2_SORTS.includes(v) || plpBuildPhase() === 2)
    .map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  if (sortSelect) sortSelect.value = plpState.sort;
  if (sortSelect) sortSelect.addEventListener('change', () => {
    if (window.PLP_CONFIG.isSearch && plpState.searchScope !== 'products') {
      plpState.scopeSort = sortSelect.value;
      plpRenderScopeResults();
      return;
    }
    plpState.sort = sortSelect.value;
    plpState.page = 1;
    plpRenderResults();
  });
  const gridBtn = document.getElementById('plpViewGrid');
  const listBtn = document.getElementById('plpViewList');
  function setView(v) {
    plpState.view = v;
    if (gridBtn) gridBtn.classList.toggle('active', v === 'grid');
    if (listBtn) listBtn.classList.toggle('active', v === 'list');
    plpRenderResults();
  }
  // Sync the toggle buttons' visual state to PLP_CONFIG.defaultView (set on plpState before
  // this runs — see the DOMContentLoaded handler below) rather than hardcoding an "active"
  // class in each page's own markup, which could silently drift out of sync with the actual
  // initial render.
  if (gridBtn) gridBtn.classList.toggle('active', plpState.view === 'grid');
  if (listBtn) listBtn.classList.toggle('active', plpState.view === 'list');
  if (gridBtn) gridBtn.addEventListener('click', () => setView('grid'));
  if (listBtn) listBtn.addEventListener('click', () => setView('list'));
  const refineBtn = document.getElementById('plpRefineBtn');
  if (refineBtn) refineBtn.addEventListener('click', () => plpOpenFilterDrawer());
  const clearBtn = document.getElementById('plpFilterClear');
  if (clearBtn) clearBtn.addEventListener('click', plpClearFilters);
}

function applyPlpCompareFlag(on) {
  plpState.compareEnabled = on;
  if (!on) plpState.compareSelected = [];
  plpRenderResults();
  plpUpdateCompareBar();
}

// ==== Compare Products (spec Section 12 — gated behind the Demo State Panel, off by
// default) ====
function plpBuildCompareDrawer() {
  if (document.getElementById('plpCompareSlideoutBackdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'store-slideout-backdrop plp-compare-slideout-backdrop';
  backdrop.id = 'plpCompareSlideoutBackdrop';
  backdrop.innerHTML = `
    <div class="store-slideout plp-compare-slideout" role="dialog" aria-modal="true">
      <div class="store-slideout-head">
        <h2>Compare Products</h2>
        <button type="button" class="store-slideout-close" aria-label="Close">&times;</button>
      </div>
      <div class="store-slideout-body" id="plpCompareBody"></div>
    </div>
  `;
  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.classList.remove('open'); });
  backdrop.querySelector('.store-slideout-close').addEventListener('click', () => backdrop.classList.remove('open'));

  const bar = document.createElement('div');
  bar.className = 'plp-compare-bar';
  bar.id = 'plpCompareBar';
  bar.hidden = true;
  bar.innerHTML = `<span id="plpCompareBarText"></span> <button type="button" class="btn btn-primary" id="plpCompareOpenBtn">Compare</button>`;
  document.body.appendChild(bar);
  bar.querySelector('#plpCompareOpenBtn').addEventListener('click', plpOpenCompareDrawer);
}

function plpUpdateCompareBar() {
  const bar = document.getElementById('plpCompareBar');
  if (!bar) return;
  const n = plpState.compareSelected.length;
  bar.hidden = !plpState.compareEnabled || n === 0;
  const text = document.getElementById('plpCompareBarText');
  if (text) text.textContent = `${n} of 2 products selected`;
  const openBtn = document.getElementById('plpCompareOpenBtn');
  if (openBtn) openBtn.disabled = n < 2;
}

function plpOpenCompareDrawer() {
  const cfg = window.PLP_CONFIG;
  const [aId, bId] = plpState.compareSelected;
  const a = cfg.products.find(p => p.id === aId);
  const b = cfg.products.find(p => p.id === bId);
  const body = document.getElementById('plpCompareBody');
  if (!body || !a || !b) return;
  const allSpecLabels = [...new Set([...(a.specs || []), ...(b.specs || [])].map(s => s.label))];
  const specRow = label => {
    const av = (a.specs || []).find(s => s.label === label);
    const bv = (b.specs || []).find(s => s.label === label);
    return `<tr><th scope="row">${label}</th><td>${av ? av.value : '—'}</td><td>${bv ? bv.value : '—'}</td></tr>`;
  };
  body.innerHTML = `
    <div class="plp-compare-heads">
      <div></div>
      <div class="plp-compare-head"><img src="${a.image}" alt="${a.name}"><h4>${a.name}</h4><div class="plp-price-now">${plpFmtMoney(a.price)}</div></div>
      <div class="plp-compare-head"><img src="${b.image}" alt="${b.name}"><h4>${b.name}</h4><div class="plp-price-now">${plpFmtMoney(b.price)}</div></div>
    </div>
    <table class="specs-table plp-compare-table">
      <tr><th scope="row">Brand</th><td>${a.brand}</td><td>${b.brand}</td></tr>
      ${allSpecLabels.map(specRow).join('')}
    </table>
  `;
  document.getElementById('plpCompareSlideoutBackdrop').classList.add('open');
}

// ==== Category videos (spec Section 10) ======================================
// Sidebar video module (old Section 10.1) was replaced by the Merchandising + Featured
// Product sidebar below (2026-09-18 design review) — the bottom-of-page carousel is
// unchanged, still aggregating every video across the category and its subcategories, no cap
// (Section 10.2) — this demo's whole video set stands in for that combined pool.
function plpRenderVideos() {
  const cfg = window.PLP_CONFIG;
  const carousel = document.getElementById('plpVideoCarouselTrack');
  if (!carousel) return;
  carousel.innerHTML = (cfg.videos || []).map(v => `
    <a class="plp-video-tile" href="${v.url || '#'}" target="_blank" rel="noopener">
      <img src="${v.thumb}" alt="${v.title}">
      <span class="plp-video-play">&#9658;</span>
      <span class="plp-video-title">${v.title}</span>
    </a>
  `).join('');
}

// ==== Category FAQ, dynamic per Level 2/3 tab (spec Section 15 item 5: "Buyer's Guide/FAQ/
// Video are dynamic — hide when no content exists for that category") — opt-in via
// cfg.faqByCategory (keyed by shopBy/children key, plus an 'all' fallback for Show All), so
// pages without it (plp/vplp, whose FAQ is static hardcoded content) are unaffected. Re-run on
// every Level 2/3 tab change, not just at init, so the section actually demonstrates the
// dynamic swap rather than just the empty/non-empty toggle.
function plpRenderFAQ() {
  const cfg = window.PLP_CONFIG;
  const section = document.getElementById('faqSection');
  const list = document.getElementById('faqList');
  if (!section || !list || !cfg.faqByCategory) return;
  const key = plpState.activeSubsubcat || plpState.activeSubcat || 'all';
  const items = cfg.faqByCategory[key] || cfg.faqByCategory.all || [];
  section.hidden = !items.length;
  if (!items.length) return;
  list.innerHTML = items.map(item => `
    <details class="faq-item">
      <summary>${item.q}</summary>
      <div class="faq-answer"><p>${item.a}</p></div>
    </details>
  `).join('');
}

// ==== Merchandising + Featured Product sidebar (2026-09-18 design review) ===================
// Real category-level inheritance (most-specific-set-wins, per the design review) is a
// Magento-side concern for the eventual dev brief — this static demo just renders whichever
// promos/featured product the page's own PLP_CONFIG carries.
function plpRenderMerchSidebar() {
  const cfg = window.PLP_CONFIG;
  const wrap = document.getElementById('plpMerchSidebar');
  if (!wrap) return;
  // Promos flagged phase2 (the Package Deal ones, spec.md §23 item 25) only show in Build Phase 2.
  const promos = (cfg.merchPromos || []).filter(p => !p.phase2 || (typeof rrgPhaseGet === 'function' && rrgPhaseGet() === 2));
  // featuredProductByRegion (2026-11-18): e.g. the Bike Racks pick is a hitch rack, which the UK
  // doesn't sell — the UK gets its own.
  const featured = (cfg.featuredProductByRegion && cfg.featuredProductByRegion[plpRegion()]) || cfg.featuredProduct;
  let html = '';
  if (promos.length) {
    html += `
      <div class="plp-merch-carousel" id="plpMerchCarousel">
        <div class="plp-merch-track">
          ${promos.map(p => `
            <a class="plp-merch-slide" href="${p.href || '#'}">
              <img src="${p.image}" alt="${p.label || ''}">
              ${(p.eyebrow || p.label) ? `<span class="plp-merch-caption">${p.eyebrow ? `<em>${p.eyebrow}</em>` : ''}${p.label ? `<strong>${p.label}</strong>` : ''}</span>` : ''}
            </a>
          `).join('')}
        </div>
        ${promos.length > 1 ? `<div class="plp-merch-dots">${promos.map((_, i) => `<button type="button" class="plp-merch-dot ${i === 0 ? 'active' : ''}" data-merch-dot="${i}" aria-label="Promotion ${i + 1}"></button>`).join('')}</div>` : ''}
      </div>
    `;
  }
  if (featured) {
    html += `
      <div class="plp-featured-product">
        <h4 class="plp-featured-product-heading">Featured Product</h4>
        <a class="plp-featured-card" href="#">
          <div class="plp-featured-media">${plpSaveCornerHTML(featured)}<img src="${featured.image}" alt="${featured.name}"></div>
          <span class="plp-featured-name">${featured.name}</span>
          <div class="plp-featured-price">${plpPriceHTML(featured)}</div>
        </a>
      </div>
    `;
  }
  wrap.innerHTML = html;
  plpInitMerchCarousel();
}

// Carousel/swipe between multiple active promos (2026-09-18 resolution) — falls back to a
// single non-swipeable slide with no dots when only one promo is configured.
function plpInitMerchCarousel() {
  const carousel = document.getElementById('plpMerchCarousel');
  if (!carousel) return;
  const track = carousel.querySelector('.plp-merch-track');
  const dots = carousel.querySelectorAll('[data-merch-dot]');
  if (!track || !dots.length) return;
  const slides = [...track.querySelectorAll('.plp-merch-slide')];
  dots.forEach(dot => {
    dot.addEventListener('click', e => {
      e.preventDefault();
      const slide = slides[Number(dot.dataset.merchDot)];
      if (slide) slide.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    });
  });
  let scrollTimer;
  track.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const idx = slides.findIndex(el => Math.abs(el.offsetLeft - track.scrollLeft) < el.offsetWidth / 2);
      dots.forEach((d, i) => d.classList.toggle('active', i === idx));
    }, 80);
  });
}

// ==== Fitment Gallery (page-level, VPLP only) — reuses shared.js's PDP widget as-is =======
const PLP_FIT_GALLERY_MIN = 6;
function plpFitGalleryCount() {
  return window.PLP_CONFIG.fitGalleryCount ?? 300;
}
function plpFitGallerySectionHTML() {
  return `
  <section class="fit-gallery-section plp-fitgallery-inline" id="fitGallerySection" data-count="${plpFitGalleryCount()}">${fitGalleryPanelHTML(plpFitGalleryCount())}</section>`;
}

// Re-run on every plpRenderResults() call (filters/sort/paging all re-insert this section
// fresh via innerHTML) — initFitGalleryCarousel() adds its own resize listener per call with
// no unbind, so a long filter-clicking session accumulates a few harmless stale listeners
// against detached nodes. Accepted for a reviewer-facing prototype rather than reworking
// shared.js's carousel init to be idempotent, which would touch all 6 templates that
// already call it once at load.
function plpInitFitGalleryWidget() {
  const track = document.getElementById('fitGalleryTrack');
  if (!track || typeof FIT_GALLERY_PHOTOS === 'undefined') return;
  renderFitGalleryTrack("Roof rack fitted to a customer's Toyota Hilux");
  if (typeof buildFitGallerySlideout === 'function') buildFitGallerySlideout();
  if (typeof initFitGalleryCarousel === 'function') initFitGalleryCarousel();
}

// ==== Per-row Fitment Gallery (VPLP list rows, spec Section 7) ===============
// A distinct, independent drawer instance from the page-level widget above (same pattern
// the PDP prototypes already use for the Ex-Demo slide-out vs. the Store slide-out: "same
// backdrop/drawer/transition/close-button convention, just its own class family since the
// two drawers are independent"). Reuses the shared .fit-gallery-slideout* CSS classes
// directly so it is visually identical to the page-level widget's own drawer, per spec
// Section 7's "opens the exact same drawer/component as the PDP's Fitment Gallery."
function plpBuildRowFitGalleryDrawer() {
  if (document.getElementById('rowFitGallerySlideoutBackdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'fit-gallery-slideout-backdrop';
  backdrop.id = 'rowFitGallerySlideoutBackdrop';
  backdrop.innerHTML = `
    <div class="fit-gallery-slideout" role="dialog" aria-modal="true">
      <div class="fit-gallery-slideout-head">
        <h2 id="rowFgsTitle">In-store Fitments</h2>
        <button type="button" class="fgs-back-link" id="rowFgsBackLink" hidden>
          <svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/></svg>
          Back to Grid View
        </button>
        <button type="button" class="fit-gallery-slideout-close" aria-label="Close">&times;</button>
      </div>
      <div class="fit-gallery-slideout-body" id="rowFgsBody"></div>
    </div>
  `;
  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.classList.remove('open'); });
  backdrop.querySelector('.fit-gallery-slideout-close').addEventListener('click', () => backdrop.classList.remove('open'));
  backdrop.querySelector('#rowFgsBackLink').addEventListener('click', () => plpRenderRowFgGrid(plpRowFgProduct));
  backdrop.querySelector('#rowFgsBody').addEventListener('click', e => {
    if (e.target.closest('[data-fgs-load-more]')) { plpRowFgLoadMore(plpRowFgProduct); return; }
    const photo = e.target.closest('[data-fgs-open-index]');
    if (photo) { plpRenderRowFgDetail(plpRowFgProduct, Number(photo.dataset.fgsOpenIndex)); return; }
    const prev = e.target.closest('.fgs-prev');
    if (prev && !prev.disabled) { plpRenderRowFgDetail(plpRowFgProduct, plpRowFgIndex - 1); return; }
    const next = e.target.closest('.fgs-next');
    if (next && !next.disabled) { plpRenderRowFgDetail(plpRowFgProduct, plpRowFgIndex + 1); return; }
    if (e.target.closest('.fgs-back-to-product')) backdrop.classList.remove('open');
  });
}

let plpRowFgProduct = null;
let plpRowFgIndex = 0;
// Grid-view redesign (2026-09-18, PLP review item 5) shares fgsGroupedGridHTML/FGS_INITIAL_REVEAL/
// FGS_LOAD_STEP with the page-level widget — see their definition and rationale in shared.js.
let plpRowFgRevealed = FGS_INITIAL_REVEAL;

function plpRowFgPhotos(product) {
  return product.fitmentPhotos && product.fitmentPhotos.length ? product.fitmentPhotos : (typeof FIT_GALLERY_PHOTOS !== 'undefined' ? FIT_GALLERY_PHOTOS : []);
}

function plpOpenRowFitGallery(product) {
  plpRowFgProduct = product;
  plpRenderRowFgGrid(product);
  document.getElementById('rowFitGallerySlideoutBackdrop').classList.add('open');
}

function plpRenderRowFgGrid(product) {
  const photos = plpRowFgPhotos(product);
  const tileCount = Math.min(100, product.fitmentCount || photos.length);
  plpRowFgRevealed = Math.min(FGS_INITIAL_REVEAL, tileCount);
  document.getElementById('rowFgsTitle').hidden = false;
  document.getElementById('rowFgsTitle').textContent = `In-store Fitments (${product.fitmentCount})`;
  document.getElementById('rowFgsBackLink').hidden = true;
  const body = document.getElementById('rowFgsBody');
  body.className = 'fit-gallery-slideout-body';
  body.innerHTML = fgsGroupedGridHTML(photos, tileCount, plpRowFgRevealed);
}

function plpRowFgLoadMore(product) {
  const photos = plpRowFgPhotos(product);
  const tileCount = Math.min(100, product.fitmentCount || photos.length);
  plpRowFgRevealed = Math.min(tileCount, plpRowFgRevealed + FGS_LOAD_STEP);
  document.getElementById('rowFgsBody').innerHTML = fgsGroupedGridHTML(photos, tileCount, plpRowFgRevealed);
}

function plpRenderRowFgDetail(product, index) {
  const photos = plpRowFgPhotos(product);
  const tileCount = Math.min(100, product.fitmentCount || photos.length);
  const clamped = Math.max(0, Math.min(tileCount - 1, index));
  plpRowFgIndex = clamped;
  const photo = photos[clamped % photos.length];
  const others = photos.filter((_, i) => i !== (clamped % photos.length)).slice(0, 3);
  document.getElementById('rowFgsTitle').hidden = true;
  document.getElementById('rowFgsBackLink').hidden = false;
  const body = document.getElementById('rowFgsBody');
  body.className = 'fit-gallery-slideout-body fgs-detail-body';
  body.innerHTML = `
    <div class="fgs-browse-bar">
      <span>Browse Fitment <strong>${clamped + 1}</strong> of ${product.fitmentCount}</span>
      <span class="fgs-fit-id">Fit #${photo.id}</span>
    </div>
    <div class="fgs-nav-row">
      <button type="button" class="btn btn-outline fgs-prev" ${clamped === 0 ? 'disabled' : ''}>&lsaquo; Prev</button>
      <button type="button" class="btn btn-outline fgs-next" ${clamped === tileCount - 1 ? 'disabled' : ''}>Next &rsaquo;</button>
    </div>
    <div class="fgs-main-image"><img src="${photo.thumb}" alt="${product.name} fitted to a customer's vehicle"></div>
    <div class="fgs-thumbs">${[photo, ...others].map(p => `<img src="${p.thumb}" alt="">`).join('')}</div>
    <h3 class="fgs-product-title">${product.name}</h3>
    <div class="fgs-vehicle-line">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h1a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h1zm2.1-4l-1.2 4h12.2l-1.2-4a1 1 0 0 0-.9-.5H8a1 1 0 0 0-.9.5zM7 15.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm10 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>
      ${window.PLP_CONFIG.vehicleLabel || ''}
    </div>
    <div class="fgs-components">
      <h4>Rack Components</h4>
      ${(product.packageItems || []).map(c => `<div class="fgs-component-row"><span class="fgs-c-name">${c.name}</span><span class="fgs-c-qty">${c.qty}</span></div>`).join('')}
    </div>
    <p class="fgs-note">Note: fitment images may contain additional accessories or hardware that are not included in the rack system. <strong>Only items listed above are included.</strong></p>
    <button type="button" class="btn btn-outline fgs-back-to-product">Back to Product</button>
  `;
}

// ==== Vehicle-Set / Simple hero state ========================================
// Reuses the real, already-wired site-wide session flag (session-state.js's `vehicleSet`,
// toggled from the Site Admin Panel) rather than a new page-local control — see
// plp-spec.md Section 2 ("a vehicle exists in session, however it got there") and the
// 2026-09-17 build-plan decision to not add a new vehicle-selection UI this round.
function plpVehicleIsSet() {
  return typeof rrgSessionGet === 'function' ? rrgSessionGet('vehicleSet') : true;
}

// Vehicle prompt per category (Graham, 2026-10-15, spec.md §24 item 13): only categories flagged
// cfg.vehiclePrompt get "Set Your Vehicle" and the "Shop {category} for your {vehicle}" hero; the
// rest always show the plain hero, vehicle or not (a gazebo doesn't fit a Hilux). Off by default.
// Production: a category attribute (e.g. a tickbox) that Marc adds.
function plpVehiclePromptOn() {
  return !!window.PLP_CONFIG.vehiclePrompt;
}

function plpRenderHero() {
  const cfg = window.PLP_CONFIG;
  const heroSet = document.getElementById('plpHeroVehicleSet');
  const heroSimple = document.getElementById('plpHeroSimple');
  const prompt = plpVehiclePromptOn();
  const isSet = plpVehicleIsSet() && prompt;
  if (heroSet) heroSet.hidden = !isSet;
  if (heroSimple) heroSimple.hidden = isSet;
  heroSimple?.querySelectorAll('[data-vclp-cta="set-vehicle"]').forEach(b => { b.hidden = !prompt; });
  // VRS categories: no vehicle set still shows the real, unfiltered catalogue (spec Section
  // 2's live-site finding) plus this CTA banner — never gated/empty.
  const vrsBanner = document.getElementById('plpVrsNoVehicleBanner');
  if (vrsBanner) vrsBanner.hidden = isSet;
  // Change Vehicle CTA up by the breadcrumbs (2026-09-18) only makes sense once a vehicle is
  // actually set — the no-vehicle state has its own, bigger "Set Your Vehicle" CTA in the
  // Simple hero instead, not a duplicate up here.
  const crumbsCta = document.querySelector('.plp-crumbs-cta');
  if (crumbsCta) crumbsCta.hidden = !isSet;
}

// Hero image 3-state fallback (2026-09-18 design review): session vehicle photo → category
// image → no image at all, in that priority order. Demo State Panel-only preview (see
// applyPlpHeroImageFlag's admin-panel radio group in shared.js buildAdminPanel()) — an
// independent override rather than derived from Site Admin's Vehicle, so a reviewer can see
// all 3 states without also having to change the session vehicle. "None" collapses the
// Vehicle-Set hero to the same full-width .no-media layout the Simple-state hero already uses
// (2026-09-18 resolution: don't keep the empty second column).
function applyPlpHeroImageFlag(mode) {
  plpState.heroImageMode = mode;
  plpApplySimpleHeroImage();
  const cfg = window.PLP_CONFIG;
  const heroSet = document.getElementById('plpHeroVehicleSet');
  if (!heroSet) return;
  const mediaWrap = heroSet.querySelector('.plp-hero-media');
  const img = mediaWrap ? mediaWrap.querySelector('img.plp-hero-vehicle-img') : null;
  const badge = heroSet.querySelector('.plp-hero-make-badge');
  if (mode === 'none') {
    heroSet.classList.add('no-media');
    if (mediaWrap) mediaWrap.hidden = true;
    return;
  }
  const catImg = mode === 'category' ? plpActiveCategoryImage() : null;
  if (mode === 'category' && !catImg) {
    heroSet.classList.add('no-media');
    if (mediaWrap) mediaWrap.hidden = true;
    return;
  }
  heroSet.classList.remove('no-media');
  if (mediaWrap) { mediaWrap.hidden = false; mediaWrap.classList.toggle('is-cutout', !catImg); }
  if (catImg) {
    if (img) img.src = catImg;
    if (badge) badge.hidden = true;
  } else {
    // PLP/Camping ({vehicle} in the heading) show the session vehicle's own photo + make badge;
    // the VPLP is one vehicle's listing, so it keeps its own photo.
    const v = /\{vehicle\}/.test(cfg.vehicleHeadingSuffix || '') && typeof rrgVehicle === 'function' ? rrgVehicle() : null;
    if (img) { img.src = v ? RRG_PROTO + '_shared/' + v.image : cfg.vehicleImage; img.alt = v ? v.label : img.alt; }
    if (badge) {
      badge.hidden = v ? !v.badge : false;
      const badgeImg = badge.querySelector('img');
      if (badgeImg && v && v.badge) badgeImg.src = RRG_PROTO + '_shared/' + v.badge;
    }
  }
}

// ==== Filters from the URL (2026-10-06) ==========================================
// A link can open the listing pre-filtered, e.g. the Buying Guide's Bike Rack Finder:
//   ?attachment=roof-mounting&bikes=2&hold=wheel
// Production: these become the real Magento category/filter URLs; the keys below are the
// prototype's.
//   attachment  a Level 2 tab key (roof-mounting…). Two keys (tow-ball-mounting,hitch-mounting)
//               can't both be a tab, so they select the Vehicle Fit Type filter instead.
//   type        a Level 3 key under that tab (spare-wheel, rear-door-boot, ute-tub)
//   bikes       How many bikes (the highest option it can't exceed)
//   hold        the Finder's hold styles; all wheel / pwheel → Type of Carrier: Wheel Support Carrier
//   ebike=1     Type of Carrier: Bike Racks for E-Bikes
//   brand       Brand (case-insensitive, e.g. rhino-rack → Rhino-Rack)
//   any facet key (bikeCount=2, colour=black…) also works directly.
const PLP_URL_HOLD_TO_CARRIER = { wheel: 'wheel-support', pwheel: 'wheel-support', 'wheel-hold': 'wheel-support', 'platform-wheel-hold': 'wheel-support' };
const PLP_URL_ATTACHMENT_TO_FIT = { 'tow-ball-mounting': 'towball', 'hitch-mounting': 'hitch' };
// 2026-11-18 (Brenton, spec.md §32): pages with the "How it holds the bike" filter (Bike Racks) take the
// Bike Rack Finder's hold= cards straight into it — any of them, since "fork, frame or wheel hold" is a choice.
const PLP_URL_HOLD_TO_STYLE = { wheel: 'wheel', 'wheel-hold': 'wheel', pwheel: 'platform', pframe: 'platform', 'platform-wheel-hold': 'platform', 'platform-frame-hold': 'platform', frame: 'frame', 'frame-hold': 'frame', fork: 'fork', 'fork-hold': 'fork', hang: 'hang', 'frame-hanging': 'hang' };
function plpApplyUrlFilters() {
  const cfg = window.PLP_CONFIG;
  if (!cfg || cfg.isSearch) return;
  const q = new URLSearchParams(location.search);
  const add = (key, value) => {
    const def = plpFacetDefByKey(key);
    if (!def.options) return;
    const opt = def.options.find(o => String(o.value).toLowerCase() === String(value).toLowerCase().replace(/-/g, ' ') || String(o.value).toLowerCase() === String(value).toLowerCase());
    if (!opt) return;
    (plpState.activeFilters[key] = plpState.activeFilters[key] || new Set()).add(String(opt.value));
  };
  // Region-only tabs (2026-11-18): a UK link to "tow-ball-mounting,hitch-mounting" becomes just the
  // tow ball tab, since the UK has no Hitch tab.
  const tabs = (cfg.shopBy || []).filter(plpInRegion);
  const attachment = (q.get('attachment') || '').split(',').filter(Boolean).filter(a => tabs.some(t => t.key === a) || !(cfg.shopBy || []).some(t => t.key === a));
  if (attachment.length === 1 && tabs.some(t => t.key === attachment[0])) {
    plpState.activeSubcat = attachment[0];
    const tab = tabs.find(t => t.key === attachment[0]);
    const type = q.get('type');
    if (type && (tab.children || []).some(c => c.key === type)) plpState.activeSubsubcat = type;
  } else if (attachment.length > 1) {
    attachment.forEach(a => PLP_URL_ATTACHMENT_TO_FIT[a] && add('vehicleFitType', PLP_URL_ATTACHMENT_TO_FIT[a]));
  }
  if (q.get('bikes')) {
    const def = plpFacetDefByKey('bikeCount');
    const n = Number(q.get('bikes'));
    // "Carry at least n": the option equal to n, or the highest one below it if the list stops short.
    const opt = (def.options || []).filter(plpInRegion).filter(o => Number(o.value) <= n).pop();
    if (opt) add('bikeCount', opt.value);
  }
  // Only when every hold style maps to the same carrier type: "fork, frame or wheel hold" is a
  // choice, so ticking Wheel Support would hide the other two.
  const holds = (q.get('hold') || '').split(',').filter(Boolean);
  const carriers = new Set(holds.map(h => PLP_URL_HOLD_TO_CARRIER[h]));
  if (plpFacetDefByKey('holdStyle').options) holds.forEach(h => PLP_URL_HOLD_TO_STYLE[h] && add('holdStyle', PLP_URL_HOLD_TO_STYLE[h]));
  else if (holds.length && carriers.size === 1 && !carriers.has(undefined)) add('carrierType', [...carriers][0]);
  // E-bike: its own "Carrying e-bikes?" filter where the page has one (Bike Racks, 2026-11-18),
  // otherwise the older Type of Carrier option.
  if (q.get('ebike') === '1') { if (plpFacetDefByKey('ebike').options) add('ebike', 'yes'); else add('carrierType', 'ebike'); }
  if (q.get('brand')) add('brand', q.get('brand'));
  [...(cfg.facets.priority || []), ...(cfg.facets.standard || [])].forEach(f => { if (q.get(f.key)) q.get(f.key).split(',').forEach(v => add(f.key, v)); });
}

// ==== Rack Friday Phase 1 (Graham, 2026-10-15, spec.md §24 items 1-4) ==========================
// The merch carousel + Featured Product sidebar, category videos, FAQs and Related Products are
// Phase 2 on every PLP-family page, and so are the hero buttons that jump to them. Marked here once
// instead of in every page's markup; the .rrg-phase2 rule (shared.css) hides them in Build Phase 1.
function plpMarkPhase2Sections() {
  document.querySelectorAll('#plpMerchSidebar, #plpVideoCarousel, #faqSection, .plp-layout ~ .related-section, .plp-hero-cta-row a[href="#faqSection"], .plp-hero-cta-row a[href="#plpVideoCarousel"]')
    .forEach(el => el.classList.add('rrg-phase2'));
}

// ==== Init ====================================================================
// PLPs + VPLPs launch in List view and switch to Grid a few weeks later (Tim, 2026-10-27, spec.md §25):
// changing the layout and the default view at once would hide which one moved the numbers. Flip this
// to 'grid' for step 2. Search results stays Grid; a page can still pin its own PLP_CONFIG.defaultView.
const PLP_DEFAULT_VIEW = 'list';
document.addEventListener('DOMContentLoaded', () => {
  if (!window.PLP_CONFIG) return;
  plpMarkPhase2Sections();
  // Facets flagged phase2 (search's Customer Rating, spec.md §23.7) only exist in Build Phase 2.
  if (plpBuildPhase() !== 2) ['priority', 'standard'].forEach(k => {
    if (window.PLP_CONFIG.facets?.[k]) window.PLP_CONFIG.facets[k] = window.PLP_CONFIG.facets[k].filter(f => !f.phase2);
  });
  plpState.view = window.PLP_CONFIG.defaultView || (window.PLP_CONFIG.isSearch ? 'grid' : PLP_DEFAULT_VIEW);
  if (window.PLP_CONFIG.defaultSort) plpState.sort = window.PLP_CONFIG.defaultSort;
  plpState.heroImageMode = 'none';
  // ?q= (set by the header search dropdown's "View All Results" link, 2026-09-22) takes
  // priority over the page's own demo default so a real typed query actually lands here.
  if (window.PLP_CONFIG.isSearch) {
    const urlQuery = new URLSearchParams(window.location.search).get('q');
    plpState.searchQuery = (urlQuery !== null ? urlQuery : window.PLP_CONFIG.initialQuery) || '';
  }
  plpApplyRackRangeUrl();
  plpApplyUrlFilters();
  plpRenderShopBy();
  if (window.PLP_CONFIG.isSearch) { plpInitSearchPage(); plpRenderSearchTabs(); }
  plpInitAvailabilityFacet();
  plpRenderFilters();
  plpBuildFilterDrawer();
  plpInitToolbar();
  plpRenderVideos();
  plpRenderMerchSidebar();
  plpBuildCompareDrawer();
  if (window.PLP_CONFIG.vrs) plpBuildRowFitGalleryDrawer();
  plpRenderHero();
  // The session vehicle's photo + badge on first render too, not only on a later session change —
  // shared.js dispatches the page-load rrg-session-change before this listener exists, so the
  // hero kept the markup's hardcoded Hilux for a Ford Ranger session (2026-09-29).
  applyPlpHeroImageFlag(plpState.heroImageMode);
  plpRenderResults();
  plpRenderFAQ();
  plpRenderCategoryContent();
  plpApplyDocumentTitle();
  window.addEventListener('resize', () => plpRenderResults());
  document.addEventListener('rrg-session-change', plpRenderHero);
  document.addEventListener('rrg-session-change', () => { plpRenderCategoryContent(); if (typeof applyPlpHeroImageFlag === 'function') applyPlpHeroImageFlag(plpState.heroImageMode || 'none'); });
  document.addEventListener('rrg-session-change', plpApplyCategoryImage);
  // A new vehicle turns the brand page's "Fits your {vehicle}" filter back on (brand-spec.md §4).
  document.addEventListener('rrg-session-change', () => { plpState.vehicleFilterOff = false; plpState.page = 1; if (window.PLP_CONFIG.vehicleFilter) plpRenderFilters(); });
  document.addEventListener('rrg-session-change', plpRenderResults);
  // Region switch (2026-11-18, Brenton — spec.md §32): region-only tabs, products, filter options
  // and wording (plpInRegion) need a re-render. Selected filter values the new region doesn't
  // offer (5 or 6 bikes in the UK) are dropped first so they can't silently empty the grid.
  document.addEventListener('rrg-region-change', () => {
    const cfg = window.PLP_CONFIG;
    [...(cfg.facets?.priority || []), ...(cfg.facets?.standard || [])].forEach(f => {
      const set = plpState.activeFilters[f.key];
      if (!set || !f.options) return;
      if (!plpInRegion(f)) { delete plpState.activeFilters[f.key]; return; }
      f.options.filter(o => !plpInRegion(o)).forEach(o => set.delete(String(o.value)));
    });
    plpState.page = 1;
    plpState.visibleCount = PLP_PAGE_SIZE;
    plpRenderShopBy();
    plpRenderFilters();
    plpSyncFilterDrawerFromMain();
    plpRenderResults();
    plpRenderMerchSidebar();
    plpRenderCategoryContent();
    plpApplyDocumentTitle();
  });
  // Vehicle-scoped page buttons/Pages results come and go with the session vehicle.
  if (window.PLP_CONFIG.isSearch) document.addEventListener('rrg-session-change', () => { plpRenderSearchHeadline(); plpRenderSearchScope(); });
});
