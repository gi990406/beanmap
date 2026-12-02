---
version: 1
slug: "src-businessops-jsx"
primary_target: "src/BusinessOps.jsx"
related_targets: ["src/App.jsx","src/styles.css","src/business-ops.css"]
---

# Surface: BEANMAP business operations

Scope: Authenticated web workspaces for cafe owners and platform administrators at `/owner` and `/admin`.
Mode: Operate.
Audience and job: Cafe owners manage only their own Kakao-verified cafes and beans. Platform administrators manage owner claims, owners and customer accounts, catalog visibility, and payment records.
Primary task: The admin opens the cafe and bean catalog, reviews cafe ownership and publication, and moves to member or payment work when needed. The owner signs in, edits their cafe profile and bean catalog, and sees whether each request is awaiting review.
Content and proof: Kakao Places supplies the cafe identity and location. Owners author profile, hours, tags, table count, crowd multiplier, bean details, prices, and cafe-to-bean links in MySQL. Owners can edit only after an active membership is approved. Profile changes require admin review; table count and the 2-or-4-people-per-table crowd threshold apply immediately. Pending owner claims, cafe profile changes, bean drafts, and new links stay private until review. No live customer data is supplied. Payments are viewable only when a provider writes verified records; no PG is connected.
Constraints: Use the existing React + Vite app, Node/MySQL API, Docker Compose, BEANMAP logo, and established palette. Keep admin and owner authorization separate. No sample cafes, members, beans, or payments. Do not expose payment controls that imply capture, cancellation, or refund.

## Direction contract

THESIS: Put cafe and bean review first for platform administrators, while giving each owner a separate workspace limited to cafes and beans they control.

OWN-WORLD: Espresso, Roast, Cream, Forest, and White; the supplied BEANMAP mark; Korean workhorse typography; compact lists with clear row hierarchy, a selected-item detail panel, and explicit review states.

STORY: Admins see which cafe claims, member accounts, catalog records, and payment records need attention. Owners find their own cafe, edit owner-authored fields, maintain beans and cafe links, and see what is pending review.

FIRST VIEWPORT: After admin sign-in, the admin opens on Cafe and Beans with a left rail, search and state filters, a dense cafe table in the main column, and a selected cafe detail panel on the right. After owner sign-in, the separate owner workspace puts the cafe list beside its editable profile and linked beans; pending owners see a read-only approval state. On phones, tables become readable rows and detail panels move below the selected record.

FORM: The third dealt structure, “카페·원두부터,” selected from the BEANMAP business-operations surface round (seed: 8128f6a1ef6dd8cd).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

QUALITY BAR: [BEANMAP 운영 화면 기준 카드](../quality-bar/beanmap-business-ops.md); authentic data, active-membership authorization, admin review before publication, readable mobile rows, accessible operational states, and consistency with the established BEANMAP system.

Unresolved: Kakao key and allowed domains, production deployment settings, payment gateway, shipping provider, and the first real cafe-owner accounts.
