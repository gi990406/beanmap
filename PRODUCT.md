# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite customer, cafe-owner, and platform-admin surfaces. Kakao Maps JavaScript SDK supplies browser maps and cafe place search. A Node.js HTTP API and MySQL database run with Docker Compose. Payment gateway and shipping integrations remain undecided.

## Users

- Korean coffee consumers, including cafe explorers, specialty coffee enthusiasts, home brewers, people looking for a place to work or study, and travelers.
- Cafe owners who claim a Kakao place, then maintain their own cafe profile, hours, tags, menus, beans, and cafe-to-bean links.
- Platform administrators who review cafe claims and publication, manage owner and customer accounts, moderate cafe and bean data, and inspect payment records.

## Product Purpose

BEANMAP connects discovering a cafe, planning and completing a visit, and buying the coffee beans experienced there. Success means customers can move from local cafe discovery through a trustworthy visit decision to a related bean purchase, while cafes can participate without continuously maintaining crowd data.

## Positioning

A Korean coffee O2O service connecting cafe, bean, visit, and taste information across discovery, waiting, and commerce, rather than treating maps, queues, and coffee shopping as unrelated services.

## Operating Context

- Mobile-first responsive web/PWA is the initial customer channel; native Android and iOS apps are a later expansion.
- The customer journey is cafe search → cafe detail → crowd/waiting information → visit or queue → beans used by the cafe → purchase.
- Customer, cafe-owner, and platform-admin capabilities are separated by role. Owners can edit only cafes with an active approved membership; profile changes stay private until admin review. Platform admins manage member accounts, claims, publication, catalog relationships, and payment records.
- Cafe profile, menu, and product content is manually entered by owners. Cafe profiles support up to five photos and owner-entered atmosphere tags. Kakao Places is the source of place identity, address, phone, coordinates, and map links.
- Owners can add, edit, and remove cafe menu items with a name, optional category, description, optional price, and optional photo. A saved menu is published immediately when its cafe is public; menus stay out of customer views while the cafe itself is pending or hidden. Platform admins can hide or restore a menu.
- The product plan names five customer navigation items: Home, Cafe Search, Bean Market, Reservation/Waiting, and My Page. Coffee Life is reached from Home and My Page.
- Partner tools are optional for crowd exceptions and waiting operations; cafes are not expected to continuously enter seat or crowd updates.

## Capabilities and Constraints

- The customer experience covers regional/map cafe discovery, cafe details and owner-entered menus, customer crowd reports, approved cafe-to-product links, owner-entered bean and cold brew concentrate listings, customer accounts, a local cart, browser-stored favorites, location-based taste recommendations, and pickup reservation requests. A payment provider, prepayment, shipping, notifications, and live waiting are not connected yet.
- Cafe owners have a separate workspace to claim Kakao places, edit their own cafe profiles and atmosphere tags, add up to five cafe photos, manage cafe menus, enter beans or cold brew concentrate with descriptions and aroma/flavor details, request cafe-product links, and manage pickup reservation requests. Platform administrators have a separate workspace to approve claims, profile changes, and cafe/product visibility, hide or restore menus, manage customer and owner account access, and review payment records.
- Recommendation matching runs in the browser from public cafe/product profiles, browser-stored favorites, and foreground location. It must not send or store precise customer coordinates.
- Cafe discovery uses the Kakao Maps JavaScript SDK and its Places keyword search. A browser JavaScript key and registered SDK domains are required; Kakao supplies cafe name, category, address, phone, coordinates, and map links. Customer reports are keyed by the Kakao place ID, so they work for search results whether or not the cafe has an approved BEANMAP owner profile.
- Mobile bottom navigation uses Home / Cafe Search / Bean Market / Reservation / My Page.
- Planned follow-up capabilities include image-based cafe atmosphere recognition and recommendations, payment-provider integration for reservation prepayment, and subscriptions. Later expansion includes cafe diaries, community, advanced crowd prediction, POS/IoT integrations, and native apps.
- Crowd status uses verified reports from the last 30 minutes and refreshes every 30 seconds. A signed-in customer can report once per cafe every 10 minutes only after the web browser confirms the device is within 100 m of the Kakao place and location accuracy is 50 m or better. Use coordinates only for this check; do not store the customer's precise location. In Cafe Search, foreground location can contribute temporary presence signals only for cafes with a registered table count; for cafes without one, ignore location signals and update crowd status from reports only. Match device coordinates to eligible cafe places locally and send only a cafe place ID plus reported accuracy; keep active signals in server memory for at most 90 seconds and do not persist them. Recent manual reports always override presence estimates. Show a clearly labeled estimate only with at least three active signals. For cafes with a registered table count, use the configured table-count threshold for busy and show moderate below it from three signals. For manual reports, owners can choose a threshold of 2 or 4 people per table; below the threshold, use the leading report level. Keep status unknown when there are no active signals or reports; never interpret zero signals as calm. Show each source and freshness, and never promise an exact seat count. The current repository ships responsive web/PWA code only; native iOS/Android clients are future work.
- Waiting is available only at participating venues that can operate a queue. Do not offer remote registration when the venue has disabled or cannot manage waiting. Estimated wait time is shown only when there is enough history to support it.
- The attached plan's example products, prices, targets, schedules, and KPI values are hypotheses or illustrative data, not confirmed live offerings or operating results. Do not seed synthetic cafes or products in production data.
- Pickup reservations are stored and owners can accept, decline, and mark them ready or completed. Reservation requests do not capture payment; payment status stays `not_configured` until a payment provider is integrated. The admin payment screen reads rows already present in the `payments` table and stores admin notes. There is no provider ingestion, checkout, capture, cancellation, or refund integration yet.
- Legal duties, final pricing, launch region, partner terms, Kakao key/domain and quota setup, and payment/shipping providers remain open decisions.

## Brand Commitments

- Preserve the user-provided BEANMAP logo and bean-in-a-location-pin mark as the brand assets for this work. The plan calls BEANMAP a working name, so final naming remains undecided.
- The product plan supplies the palette Espresso `#35271F`, Roast `#8D674C`, Cream `#F4EFE6`, Forest `#6B8061`, and White `#FFFFFF`, and asks for readable typography, whitespace, and real cafe/roastery imagery.

## Evidence on Hand

- Product plan: `/Users/kiuk/Downloads/BEANMAP_서비스_기획서_v1.1.pdf`. The document explicitly identifies its prices, schedules, KPIs, and product examples as unverified hypotheses or illustrative content.
- Brand assets in the project root: `beanmap-logo.svg`, `beanmap-mark.svg`, `beanmap-logo-reversed.svg`, `beanmap-logo.png`, `beanmap-mark.png`, `beanmap-logo-lockup.png`, and preview variants.
- No live merchant, product, customer, review, crowd, payment, or order data is provided. Cafe place details are retrieved from Kakao at runtime when a JavaScript key is configured. Customer reports can populate crowd status after release. Owner-authored content starts empty in MySQL. Cafe profile changes, beans, and cafe-bean links keep their existing review flow; menu changes publish immediately after an active owner saves them.

## Product Principles

1. Connect cafe discovery, the visit, and the coffee used at the cafe.
2. Communicate where crowd information came from, when it was updated, and whether it is an estimate.
3. Do not shift continuous data-entry work to cafe staff.
4. Make the primary customer flows comfortable on a phone, with room to grow into native apps.
5. Keep unverified operational data and commercial claims clearly identified as examples or hypotheses.
