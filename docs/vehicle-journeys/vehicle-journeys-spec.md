# Vehicle journeys: URLs, breadcrumbs and indexing

Source: meeting with Graham, 17 December 2026 ("Vehicle category pages URL structure and SEO strategy"), and Brenton's decisions afterwards. Prototype: `prototypes/vehicle-journeys/`, served at the real `/vehicles/…` URLs by `vercel.json`. Start page for Marc: `/prototypes/vehicle-journeys/`.

**Status:** built 2026-12-17 as a separate prototype for Marc to review. It is not linked from the main prototype, and the existing VCLP, MCLP, VLP and VPLP are unchanged. Once Marc approves, the main prototype and the developer briefs get updated to match.

## 1. The problem

Marc's build mixed two journeys. The Fit Finder on his vehicle pages went straight to roof racks, his popular-model links went to the hub (VLP) instead of roof rack results, and his top-level `/vehicle` pages had no product type in the URL, so they had nothing to rank for.

## 2. Two journeys

| | Vehicle journey (not indexed) | Roof rack journey (indexed) |
|---|---|---|
| Starts from | The Fit Finder on any page that isn't a roof rack page (home, header, PDPs) | Google, e.g. "Ford Ranger roof racks" |
| Intent | Not known yet | Roof racks |
| Lands on | The hub (VLP): every category for the vehicle | Make page, then model page |
| Hub in this path? | Yes | Never |

## 3. URLs

| Page | URL | Indexing | Breadcrumbs |
|---|---|---|---|
| Roof racks by vehicle | `/vehicles/roof-racks/` | noindex, follow | Home › Roof Racks by Vehicle |
| Make (MCLP) | `/vehicles/ford/roof-racks` | index, canonical = itself | Home › Ford Roof Racks |
| Model (VCLP) | `/vehicles/ford/ranger/roof-racks` | index, canonical = itself, sitemap | Home › Ford Roof Racks › Ford Ranger Roof Racks |
| Model, vehicle picked | `/vehicles/ford/ranger/roof-racks#4dr-ute-p703-bare-roof-2022` | Same page; Google ignores the hash | Same as the model page |
| Hub (VLP) | `/vehicles/ford/ranger/hub#4dr-ute-p703-bare-roof-2022` | noindex, follow | Home › Ford Ranger P703 |
| Later (stage 2, mid 2027) | `/vehicles/ford/ranger/roller-shutters#…`, `/towing-mirrors#…` | As the model page | Not built |

- Shape: `/vehicles/{make}/{model}/{category}`. The category is always the last segment, so analytics can filter on it, and `hub` only ever means the VLP.
- `hub` sits in the category slot. When the shopper picks a category on the hub, only that segment changes (`hub` → `roof-racks`) and the hash stays.
- Redirects (temporary): `/vehicles` → `/vehicles/roof-racks/`; `/vehicles/{make}` → `/vehicles/{make}/roof-racks`; `/vehicles/{make}/{model}` → `/vehicles/{make}/{model}/hub` (the hub with no vehicle picked).
- Routing must check category names before model names: at the make level, `roof-racks` sits where a model would. No category slug may ever equal a model slug.
- There are no generic make or model pages without a category. The hub is the only page without one.

### Roof racks by vehicle page layout (Brenton, 2026-12-17)

Copies Marc's live `/vehicle` page layout.
- **Popular Makes:** Marc's 12 makes, in his order: Toyota, Volkswagen, Mitsubishi, Subaru, Ford, Nissan, Hyundai, Kia, Mazda, BYD, Mercedes Benz, Land Rover. Cards are 4 across (3 under 1100px, 2 on phones). Each card has:
  - the make's logo
  - the make name
  - Marc's top models, each linking to `/vehicles/{make}/{model}/roof-racks`
  - the model count from Rackit
  - a "Shop {Make}" outline button to the make page
- **All Makes A–Z:**
  - A jump bar of letters. Letters with no makes are greyed out and not links.
  - Every make in the page, grouped by letter in 4 columns (2 on phones). Popular makes are in bold. There is no "Show all".
- The logos in the prototype (`img/makes/`) are stand-ins from Wikimedia Commons. The live site needs its own copies. Marc's server only has Toyota's so far (`/pub/media/wysiwyg/logos/logo-toyota.webp`).

## 4. The vehicle hash

- Format: body style, series, roof type, start year, slugged: `4dr-ute-p703-bare-roof-2022`. If the series is blank, that part is left out (`5dr-suv-raised-roof-rail-2005`).
- Always includes the start year (Brenton, 2026-12-17). Without it, 622 of the 4,539 Rackit master vehicles share a hash with another vehicle of the same model; with it, none do.
- **Rackit generates it once and stores it on the master vehicle.** It must never change when a name, series or end year is edited, because people share these links on forums.
- Unknown or out-of-date hash: the page loads with nothing picked, and a card asks the shopper to pick their vehicle. Graham was happy with this ("maybe it's good that the customer gets to check again").

## 5. Model page (VCLP) with results on the page

Graham and Brenton agreed this after asking ChatGPT about canonicals, noindex and collapsed content: one indexed page per make and model, results loaded in place, no separate results page.

- **No vehicle picked (what Google sees):** hero, Fit Finder (make and model filled in), every roof rack for the model in a collapsed "Browse all N {model} roof racks" section next to the Fit Finder, the Fitment Gallery, the AEO content and the generation table (Rackit rows), the trust banner and the brands strip.
- The collapsed grid is rendered into the HTML on load: real `<a>` product links, plus CollectionPage + ItemList schema. Google's guidance says collapsed (accordion) content is fine as long as the links are in the rendered HTML. A grid that only loads on click would not be crawled.
- **Vehicle picked** (generation table row, Fit Finder, hub Roof Racks tile, or a shared link): the URL gets the `#fitment` hash and the page doesn't reload. The H1 becomes "Roof Racks for your {vehicle}". A fitment card (the "Fits your vehicle" card) shows the vehicle, with Change Vehicle and a roof-type switch where the same body and year comes with another roof (P703 Bare Roof ↔ P703 Wildtrak Raised Roof Rail). The Fit Finder hides, the results open and filter to the vehicle, and the AEO content and table collapse into one accordion. The table's row for the vehicle is highlighted.
- Change Vehicle removes the hash and brings the content and Fit Finder back. The browser's back button returns to the last pick.
- No racks for the vehicle: a card with the phone number and "send us a photo", plus Change Vehicle.
- The breadcrumbs don't change when a vehicle is picked. The exact vehicle shows in the fitment card, not as a crumb, so the make/model page keeps all the authority.
- Pagination uses buttons in the prototype. Production: crawlable links to the next pages if the grid is paginated.

## 6. Where the Fit Finder goes

- **On a roof rack page** (all makes, make, model): the page's Fit Finder and the header's Fit My Vehicle drawer both go to `/vehicles/{make}/{model}/roof-racks#{fitment}`. On the same model's page it filters in place.
- **Everywhere else**: `/vehicles/{make}/{model}/hub#{fitment}`.
- The hub's Roof Racks tile and "View all Roof Racks" go to the model page with the same hash.

## 7. Fit Finder fields

The prototype's Fit Finder is driven by the Rackit rows: Make → Model → Year → Body Style → Roof Type. The Year options show the series next to the years ("2022 onwards (P703 Wildtrak)"), because two series can share the same years (the Hilux N70 and N70 SR5), and the pick has to land on one master vehicle. Body Style and Roof Type fill themselves in when there's only one choice.

## 8. Feedback for Marc

1. Put the product type in every vehicle URL: `/vehicles/{make}/roof-racks`, `/vehicles/{make}/{model}/roof-racks`. Drop the category-less `/vehicle`, `/vehicle/{make}` and `/vehicle/{make}/{model}` pages (redirect them as in Section 3).
2. Popular-model / master-vehicle links on the model page go to that model's roof rack results (the same page with the hash), not to the hub.
3. The header Fit Finder goes to the hub, except on roof rack pages (Section 6).
4. The results grid moves onto the model page: no separate results page for roof racks (Section 5).
5. The hub's URL is `/vehicles/{make}/{model}/hub#{fitment}`, noindex.
6. Rackit needs a stored, never-changing fitment slug on every master vehicle (Section 4).

## 9. Prototype notes

- Files: `roof-racks.html`, `make.html`, `model.html`, `hub.html`, `index.html` (the start page), `journeys.js` (routes, URLs, breadcrumbs, Fit Finder, drawer takeover, products), `journeys-data.js` (generated by `tools/build-vj-data.mjs` from `vehicles_20261027_003426.csv`, the VPLP's products and the MCLP's make records), `journeys.css`.
- Each page has `<base href="/prototypes/vehicle-journeys/">` so the shared scripts' relative links work at the deep URLs. `journeys.js` keeps `href="#"` links inert under the base.
- Built: Toyota Hilux and Ford Ranger. Every other make or model link uses its real URL and lands on the make's demo model (Toyota for an unbuilt make).
- Products are demo data. The Hilux N80 4dr Ute has the VPLP's 25, the N70 4dr Ute has the Backbone, and the Ranger P703 4dr Ute has 5 bare-roof and 3 Wildtrak racks (real listings). Other vehicles show the no-racks card.
- The prototype doesn't change the session vehicle (Site Admin's), so the header's "Your Vehicle" doesn't follow the pick.

## 10. Open

- Graham is double-checking with Google: that forum links to a hashed URL pass their authority to the model page, and that a collapsed grid (loaded in the HTML) still counts as a product listing.
- Vehicles with no series: Graham suggested filling in a generation ("Gen 1") in Rackit. With the start year in the hash this isn't needed for uniqueness, but it would read better in the Year options and the generation table.
- Stage 2 (mid 2027): other categories per vehicle (`/vehicles/{make}/{model}/roller-shutters#…`).
