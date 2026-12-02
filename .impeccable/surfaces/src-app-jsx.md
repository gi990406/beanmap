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
Content and proof: Cafe name, category, address, coordinates, and phone come from Kakao Places when `VITE_KAKAO_MAP_KEY` is configured; Kakao Maps renders the map with its built-in attribution. Cafe introductions, hours, tags, beans, prices, and cafe-to-bean links come from approved owner entries in MySQL. Signed-in customers can report only after high-accuracy device location confirms they are within 100 m of the cafe, with accuracy of 50 m or better; coordinates are checked in transit and not stored. Reports are tied to the place ID, and only reports from the last 30 minutes contribute to status. Recent manual reports always override passive estimates. Customers can separately opt in to foreground browser location; match coordinates to cafes locally and send only a place ID signal. The server keeps these signals in memory for at most 90 seconds. Show an estimate only when at least three signals are active, label it as an estimate, and leave the status unknown with fewer signals. The current surface is web/PWA; native iOS and Android clients are future work. When a cafe has an owner-set table count, reaching 2 or 4 recent reporters per table marks it busy. Waiting is unavailable. Cart state is local and payment, order, and shipping are not integrated.
Constraints: Use the provided BEANMAP logo and product palette. Keep the product plan's five mobile tabs: Home / Cafe Search / Bean Market / Reservation / My Page. Use React + Vite and the existing Node/MySQL API, keep controls familiar, and design the web surface so it can expand to native iOS and Android clients. Keep the Kakao Places data attribution separate from the map provider. Do not add redundant map-provider labels outside the map's built-in attribution. Do not claim exact seat availability or present one report as a verified measurement.

## Direction contract

THESIS: Pair familiar map and list discovery with recent customer crowd reports, then attach a BEANMAP bean only when the catalog has a verified relationship so visiting and buying form one journey.

OWN-WORLD: Espresso, Roast, Cream, Forest, and White from the supplied identity; the provided pin-and-bean mark; readable Korean sans typography; moderate information density. Use Roast for coffee details and Forest for meaningful selection or status. State whether information comes from Kakao Places or an approved cafe owner entry.

STORY: The visitor searches Kakao Places by area or keyword on the map, checks the latest customer crowd reports, opens a cafe, then follows a linked bean when an approved owner entry connects one. The interface distinguishes place-search facts, report source and freshness, and the cafe profile and catalog fields supplied by its owner. The map keeps its built-in attribution without repeating the provider name elsewhere on the customer screen.

FIRST VIEWPORT: At a 390×844 phone viewport, show the BEANMAP mark and selected search district, a clear heading, a full-width search, category refinements, a compact map preview with a visible list switch, then cafe results. Keep the five-tab navigation fixed at the bottom. Each result puts cafe name, category, current crowd status, report source, and freshness first; use Kakao Places address and phone where available. Keep the map's built-in attribution and omit custom map-provider badges. Show linked beans only for approved owner entries; otherwise say the owner has not published cafe information. Motion: the selected map label and matching result stay synchronized; reduced-motion turns scrolling into an instant state change.

FORM: Familiar map and list navigation, visible crowd report controls, and optional verified bean links.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Unresolved: Real launch region and owner-entered store/product data, final brand name, partner eligibility, Kakao key/domain and quota setup, payment provider, and shipping remain undecided.
