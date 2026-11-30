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
Content and proof: All cafe, bean, location, crowd, order, and price examples in the prototype are synthetic and visibly labeled. The project has no live operating data or external map/payment integration.
Constraints: Use the provided BEANMAP logo and product palette. Keep the product plan's five mobile tabs: Home / Cafe Search / Bean Market / Reservation / My Page. Use React + Vite, keep controls familiar, and design the web surface so it can expand to native iOS and Android clients. Do not claim exact seat availability or show estimated crowd as a measured count.

## Direction contract

THESIS: Keep cafe discovery familiar as map and list, and attach each cafe's beans to its result so visiting and buying form one journey.

OWN-WORLD: Espresso, Roast, Cream, Forest, and White from the supplied identity; the provided pin-and-bean mark; readable Korean sans typography; moderate information density. Use Roast for coffee details and Forest for meaningful selection or status. Every crowd status carries its plain-language source and update time.

STORY: The visitor searches the nearby area, compares cafes and crowd confidence, opens a cafe, then follows its linked beans to the market. Waiting appears only for a participating venue that can operate a queue.

FIRST VIEWPORT: At a 390×844 phone viewport, show the BEANMAP mark and sample district, a clear heading, a full-width search, purpose filters, a compact map preview with a visible list switch, then paired cafe and bean results. Keep the five-tab navigation fixed at the bottom. Each result puts cafe name and distance first, source and freshness beside crowd state, and the linked bean row directly underneath. Signature interaction: “원두 보기” opens the bean, and “카페에서 보기” returns to that bean's cafe. Motion: the selected map pin and paired result move together with one short position transition; reduced-motion turns it into an instant state change.

FORM: Familiar map and list navigation with each cafe paired to its beans, based on the user's direction.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Unresolved: Real launch region and store/product data, final brand name, crowd thresholds, partner eligibility, map provider, payments, and shipping remain undecided.
