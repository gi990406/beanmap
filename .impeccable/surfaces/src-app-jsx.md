---
version: 1
slug: "src-app-jsx"
primary_target: "src/App.jsx"
related_targets: []
---

# Surface: BEANMAP customer mobile web

Scope: Customer-facing, mobile-first responsive web/PWA frontend. Partner and admin tools remain separate.
Mode: Operate.
Audience and job: Korean coffee consumers browse nearby cafes, decide whether to visit, and find beans used at a cafe.
Primary task: Search cafes by area and visit purpose, compare crowd information and its source, open a cafe or its linked beans, and use waiting only at participating venues.
Content and proof: Cafe name, category, address, coordinates, phone, and map link come from Kakao Places when `VITE_KAKAO_MAP_KEY` is configured. Cafe introductions, hours, tags, beans, prices, and cafe-to-bean links come from approved owner entries in MySQL. Crowd and waiting are unavailable. Cart state is local and payment, order, and shipping are not integrated.
Constraints: Use the provided BEANMAP logo and product palette. Keep the product plan's five mobile tabs: Home / Cafe Search / Bean Market / Reservation / My Page. Use React + Vite and the existing Node/MySQL API, keep controls familiar, and design the web surface so it can expand to native iOS and Android clients. Do not claim exact seat availability or show estimated crowd as a measured count.

## Direction contract

THESIS: Keep Kakao cafe discovery familiar as map and list, and attach a BEANMAP bean only when the catalog has a verified relationship so visiting and buying form one journey.

OWN-WORLD: Espresso, Roast, Cream, Forest, and White from the supplied identity; the provided pin-and-bean mark; readable Korean sans typography; moderate information density. Use Roast for coffee details and Forest for meaningful selection or status. State whether information comes from Kakao Places or an approved cafe owner entry.

STORY: The visitor searches Kakao places by area or keyword, opens a cafe, then follows a linked bean when an approved owner entry connects one. The interface distinguishes Kakao place facts from the cafe profile and catalog fields supplied by its owner.

FIRST VIEWPORT: At a 390×844 phone viewport, show the BEANMAP mark and selected search district, a clear heading, a full-width search, category refinements, a compact Kakao map preview with a visible list switch, then cafe results. Keep the five-tab navigation fixed at the bottom. Each result puts cafe name and category first; use Kakao address and phone where available. Show linked beans only for approved owner entries; otherwise say the owner has not published cafe information. Motion: the selected map label and matching result stay synchronized; reduced-motion turns scrolling into an instant state change.

FORM: Familiar Kakao map and list navigation, with optional verified bean links.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Unresolved: Real launch region and owner-entered store/product data, final brand name, crowd thresholds, partner eligibility, Kakao key/domain and quota setup, payment provider, and shipping remain undecided.
