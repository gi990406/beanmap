# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite, selected by the user for the mobile-first responsive web/PWA frontend. Backend and external service integrations remain undecided.

## Users

- Korean coffee consumers, including cafe explorers, specialty coffee enthusiasts, home brewers, people looking for a place to work or study, and travelers.
- Independent cafes and roasteries that list their venues and sell coffee beans. Partner and platform-admin experiences are separate from the current customer frontend.

## Product Purpose

BEANMAP connects discovering a cafe, planning and completing a visit, and buying the coffee beans experienced there. Success means customers can move from local cafe discovery through a trustworthy visit decision to a related bean purchase, while cafes can participate without continuously maintaining crowd data.

## Positioning

A Korean coffee O2O service connecting cafe, bean, visit, and taste information across discovery, waiting, and commerce, rather than treating maps, queues, and coffee shopping as unrelated services.

## Operating Context

- Mobile-first responsive web/PWA is the initial customer channel; native Android and iOS apps are a later expansion.
- The customer journey is cafe search → cafe detail → crowd/waiting information → visit or queue → beans used by the cafe → purchase.
- The product plan names five customer navigation items: Home, Cafe Search, Bean Market, Reservation/Waiting, and My Page. Coffee Life is reached from Home and My Page.
- Partner tools are optional for crowd exceptions and waiting operations; cafes are not expected to continuously enter seat or crowd updates.

## Capabilities and Constraints

- The initial customer experience covers account entry, regional/map cafe discovery, cafe details, cafe-to-bean links, bean/product search, cart and checkout entry points, order/shipping history, verified crowd information, customer crowd reports, optional waiting, notifications, and favorites.
- Mobile bottom navigation uses Home / Cafe Search / Bean Market / Reservation / My Page.
- Planned follow-up capabilities include timed reservations, taste-based recommendations, and subscriptions. Later expansion includes cafe diaries, community, advanced crowd prediction, POS/IoT integrations, and native apps.
- Crowd status is categorical (available, moderate, busy, or unavailable), includes source and update time, distinguishes recent reports from time-pattern estimates, and must not promise an exact number of seats. Label measured status only when supported by verified measurement. When data is insufficient, stale, or unavailable, show that clearly.
- Waiting is available only at participating venues that can operate a queue. Do not offer remote registration when the venue has disabled or cannot manage waiting. Estimated wait time is shown only when there is enough history to support it.
- The attached plan's example products, prices, targets, schedules, and KPI values are hypotheses or illustrative data, not confirmed live offerings or operating results. Label demonstration content and synthetic data in the frontend.
- Legal duties, final pricing, launch region, partner terms, payment/shipping providers, and external API availability remain open decisions.

## Brand Commitments

- Preserve the user-provided BEANMAP logo and bean-in-a-location-pin mark as the brand assets for this work. The plan calls BEANMAP a working name, so final naming remains undecided.
- The product plan supplies the palette Espresso `#35271F`, Roast `#8D674C`, Cream `#F4EFE6`, Forest `#6B8061`, and White `#FFFFFF`, and asks for readable typography, whitespace, and real cafe/roastery imagery.

## Evidence on Hand

- Product plan: `/Users/kiuk/Downloads/BEANMAP_서비스_기획서_v1.1.pdf`. The document explicitly identifies its prices, schedules, KPIs, and product examples as unverified hypotheses or illustrative content.
- Brand assets in the project root: `beanmap-logo.svg`, `beanmap-mark.svg`, `beanmap-logo-reversed.svg`, `beanmap-logo.png`, `beanmap-mark.png`, `beanmap-logo-lockup.png`, and preview variants.
- No live cafe, merchant, product, customer, review, crowd, or order data is provided.

## Product Principles

1. Connect cafe discovery, the visit, and the coffee used at the cafe.
2. Communicate where crowd information came from, when it was updated, and whether it is an estimate.
3. Do not shift continuous data-entry work to cafe staff.
4. Make the primary customer flows comfortable on a phone, with room to grow into native apps.
5. Keep unverified operational data and commercial claims clearly identified as examples or hypotheses.
