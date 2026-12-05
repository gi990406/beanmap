---
name: BEANMAP
description: 카페를 지도와 목록으로 찾고, 그곳에서 만난 원두까지 이어가는 모바일 커피 탐색 서비스
colors:
  espresso: "#35271F"
  roast: "#8D674C"
  cream: "#F4EFE6"
  forest: "#6B8061"
  paper: "#FFFEFA"
  page: "#F8F6F2"
  muted: "#74685F"
  line: "#E6DFD5"
  soft-line: "#EEE9E1"
typography:
  display:
    fontFamily: "Noto Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "clamp(29px, 3.9vw, 42px)"
    fontWeight: 700
    lineHeight: 1.2
  headline:
    fontFamily: "Noto Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "clamp(27px, 3.5vw, 38px)"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Noto Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "19px"
    fontWeight: 700
    lineHeight: 1.35
  body:
    fontFamily: "Noto Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Noto Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
    fontSize: "10px"
    fontWeight: 500
rounded:
  sm: "9px"
  md: "12px"
  lg: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.espresso}"
    textColor: "#FFFFFF"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "43px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.espresso}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "43px"
  search-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.espresso}"
    rounded: "{rounded.md}"
    padding: "0 15px"
    height: "52px"
  filter-chip:
    backgroundColor: "transparent"
    textColor: "{colors.espresso}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "36px"
  cafe-bean-row:
    backgroundColor: "#F1EEE8"
    textColor: "{colors.espresso}"
    rounded: "10px"
    padding: "7px 9px"
  bottom-navigation-active:
    backgroundColor: "transparent"
    textColor: "{colors.forest}"
    rounded: "9px"
    height: "50px"
  map-pin:
    backgroundColor: "{colors.roast}"
    textColor: "#FFFFFF"
    rounded: "9px 9px 9px 2px"
    maxWidth: "180px"
    padding: "7px 10px"
    width: "31px"
    height: "31px"
---

# Design System: BEANMAP

## Overview

**Creative North Star: "The Neighborhood Coffee Atlas"** — a documentation synthesis of the agreed map/list-to-bean journey, not a user-provided brand line.

BEANMAP keeps cafe discovery familiar: a visitor can search Kakao places by area, switch between map and list, then open a cafe result. A linked bean appears when BEANMAP has a real catalog relationship for that cafe. The visual system uses the supplied coffee-pin mark and palette, Korean sans-serif typography, clear labels, and moderate information density.

Warm cream and paper surfaces carry the browsing experience. Espresso provides strong text and primary actions; roast colors identify coffee details, and forest marks selection and active navigation. Cafe names, categories, addresses, coordinates, and map links in Cafe Search come from Kakao Places when a JavaScript key is configured. Introductions, hours, tags, beans, and cafe-to-bean links come from approved owner entries. Active owners publish cafe menus as soon as they save them; a menu appears to customers only while its cafe is public. Crowd status prefers recent reports by signed-in visitors whose device location was confirmed at the cafe. If no report exists, it may show an explicitly labeled estimate from visitors who opted in to foreground web location. Coordinates stay on the device for this estimate; the server temporarily holds only a cafe ID signal and expires it after 90 seconds. The interface does not claim exact seat counts.

**Key Characteristics:**
- Familiar Kakao map and list controls, with a BEANMAP bean link only when one is associated with the selected cafe.
- Plain-language crowd status that gives recent reports priority and labels opt-in foreground location estimates with their source and freshness.
- Warm, restrained surfaces with forest selection states.
- Clear source labels for Kakao place data and sample labels for illustrative crowd, bean, and price details.
- Responsive web/PWA structure with five mobile tabs.
- Direct cafe menu management: owners enter menu names and descriptions, with optional categories, prices, and photos. Customer detail uses compact rows and shows a photo thumbnail only when the owner supplies one.

## Colors

The supplied espresso, roast, cream, and forest colors lead; quiet paper and page neutrals support readable Korean copy and compact browsing.

### Primary
- **Espresso** (#35271F): Main text, active filter chips, and primary buttons.
- **Forest** (#6B8061): Selected map pins, active navigation, and calm crowd state.
- **Roast** (#8D674C): Coffee details, map-pin fill, and brand accents.

### Secondary
- **Cream** (#F4EFE6): Brand background and warm surface treatment.

### Neutral
- **Paper** (#FFFEFA): Search fields, cards, and raised content surfaces.
- **Page** (#F8F6F2): Main canvas behind the browsing surfaces.
- **Muted** (#74685F): Supporting copy and secondary labels.
- **Line** (#E6DFD5): Card and section boundaries.
- **Soft line** (#EEE9E1): Quiet dividers in repeated results.

**The Status Evidence Rule.** Every crowd state stays beside its plain-language source and freshness. State that app or web location is checked only to confirm the visitor is at the cafe, and that precise coordinates are not stored. Show the table-count threshold when configured without claiming an exact seat count.

## Typography

**Display Font:** Noto Sans KR (local Latin subsets), with Apple SD Gothic Neo, Malgun Gothic, and sans-serif fallbacks.
**Body Font:** The same stack, with system Korean glyph fallback.
**Label/Mono Font:** No separate label or monospaced family.

**Character:** A straightforward Korean sans-serif voice keeps names, distances, freshness, and actions easy to scan. The downloaded Noto Sans KR files cover Latin and Latin Extended; Korean glyphs use the declared platform fallbacks.

### Hierarchy
- **Display** (700, clamp(29px, 3.9vw, 42px), 1.2): Cafe-search first heading.
- **Headline** (700, clamp(27px, 3.5vw, 38px), 1.25): Page and detail headings.
- **Title** (700, 19px, 1.35): Section headings and prominent result labels.
- **Body** (400, 14px, 1.6): Search and explanatory copy, reduced for compact mobile controls.
- **Label** (500, 10px): District, source, freshness, tags, and navigation captions; selected compact labels scale down at narrow widths.

## Layout

The desktop shell is capped at 1260px and pairs a left navigation rail with a centered content column. Cafe discovery uses a map preview above list results and a two-part map view with a selected-cafe panel and result rows. At widths up to 760px the rail becomes a fixed five-tab bottom navigation. The 380px breakpoint reduces the map preview and result density so the first cafe result fits in a 320×740 first view. Map/list controls stay available at every width.

Spacing is built from compact 4–8px groups, 12–16px control and card insets, and larger section gaps. Sample cafe results use a two-column image and information layout; Kakao results use a location-category block instead of invented imagery. A verified bean row sits directly below cafe details when one is available. Search, filter, view-switch, source, and result labels remain in the natural reading order.

## Android application

The native Android customer app inherits the espresso, roast, cream, forest, and paper palette through Material 3 color roles, with separate light and dark schemes. Use the BEANMAP mark in the top app bar and keep Korean copy, source labels, and crowd freshness beside the facts they qualify. Compact layouts use the five-destination Material navigation bar; expanded layouts use a navigation rail. System Back, predictive Back, system font scaling, and safe drawing insets remain native. Keep touch targets at least 48 dp. Kakao's map logo stays visible and unobscured inside the native map.

## Elevation & Depth

Depth is a hybrid of warm tonal surfaces, fine borders, and selective soft shadows. Cards and rows mostly sit flat on the page; the map pins, view switch, region menu, and toast use shadows to clarify their layer or interaction. Avoid adding shadow to every surface.

### Shadow Vocabulary
- **Shared ambient surface** (`0 12px 30px rgba(53, 39, 31, .09)`): Region menu.
- **Map pin** (`0 3px 9px rgba(47, 38, 29, .25)`): Cafe labels over the Kakao map.
- **Toast** (`0 8px 20px rgba(42, 32, 24, .2)`): Temporary feedback above the fixed navigation.

## Shapes

Cards use 12–16px corners; controls use 8–12px corners, and filter chips use a full pill radius. Dividers are thin and warm. Map labels use a compact rounded shape, while cafe images and linked-bean rows use modest rounded corners.

## Components

### Buttons
- **Shape:** Compact rounded rectangles (9px).
- **Primary:** Espresso fill with white text, 43px minimum height, and 16px horizontal padding.
- **Hover / Focus:** Primary hover darkens to a warm brown and lifts slightly. Keyboard focus uses a visible 3px outline with offset.
- **Secondary:** Transparent with an espresso border; hover adds a cream tint.

### Chips
- **Style:** Transparent surface, warm border, espresso text, and pill shape.
- **State:** The active filter becomes espresso with white text; the view switch uses a paper surface for its active option.

### Cards / Containers
- **Corner Style:** 12–16px for larger surfaces; 10px for the cafe-to-bean row.
- **Background:** Paper for content surfaces and a soft warm tint for linked beans.
- **Shadow Strategy:** Use borders and tonal contrast for the resting state; reserve shadows for floating controls.
- **Internal Padding:** Most result groups use 8–16px; the cafe result aligns its image, metadata, crowd status, and linked bean as one unit.

### Inputs / Fields
- **Style:** 52px paper field with a warm border and 12px radius; it compacts to 48px on mobile and 42px at the narrow breakpoint.
- **Focus:** Forest border and a soft forest ring.
- **Error / Disabled:** No distinct error or disabled field state is implemented yet.

### Navigation
- **Style:** Desktop uses a left rail. Mobile uses five fixed tabs for Home, Cafe Search, Bean Market, Reservation/Waiting, and My Page. Forest marks the active item.

### Cafe and Bean Result
- Cafe image or location-category block and facts share a two-column row. A verified bean title and direct open action sit below the cafe information when a catalog link exists.
- Selecting a map label highlights the matching cafe, updates the map selection panel, and scrolls the corresponding list result into view. Reduced-motion preferences switch the scroll to an instant state change.

### Cafe Menu
- Customer cafe detail lists public menu items after cafe facts. Each row shows the owner-entered name, category when present, description when present, and price; a supplied photo appears as a small square thumbnail.
- Owner menu controls use the existing business workspace forms and responsive list/detail layout. Saving publishes immediately when the cafe itself is public; administrators can hide or restore a menu.
- Do not create placeholder imagery or sample menu content when an owner has not supplied it.

### Map Pin
- The cafe label uses the roast surface and a short transform/background transition. Its selected state uses forest, matching the selected result.

## Do's and Don'ts

### Do:
- **Do** keep map and list switching visible and familiar on phone layouts.
- **Do** show a cafe's linked bean beside its result when a verified catalog relationship exists.
- **Do** show owner-entered cafe menus in cafe details and respect the cafe's own visibility state.
- **Do** show source, freshness, recent on-site reporter count, and the configured table-count threshold for crowd status.
- **Do** explain the location check when offering crowd reports, and say that precise coordinates are not stored.
- **Do** mark illustrative locations, distances, crowd data, products, and prices as examples.
- **Do** respect reduced-motion preferences for selection and scrolling.

### Don't:
- **Don't** present sample venues or freshness values as live operating data.
- **Don't** guarantee an exact seat count or seat availability from crowd status.
- **Don't** imply a real map, account, queue, order, or payment integration where none is connected.
