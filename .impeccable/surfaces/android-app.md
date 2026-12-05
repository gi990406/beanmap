---
version: 1
slug: android-app
primary_target: android/app/src/main/java/com/beanmap/android/ui/BeanmapApp.kt
related_targets:
  - android/app/src/main/java/com/beanmap/android/ui/Screens.kt
  - android/app/src/main/java/com/beanmap/android/ui/KakaoMapPanel.kt
---

# Surface: BEANMAP Android customer app

Scope: Native Android customer app, independent of the web/PWA client. Cafe-owner and platform-admin tools remain web surfaces. Mode: Operate.

Audience and job: Korean coffee consumers search nearby cafes on a phone, decide whether to visit, and find beans or cold brew products connected to a real cafe profile.

Primary task: Search Kakao places by area or keyword, read cafe and crowd information with its source and freshness, open a cafe, then follow an approved cafe-to-bean relationship. Customers can save favorites, manage account preferences, add catalog products to a local cart, and request cafe pickup reservations.

Content and proof: Kakao supplies place name, category, address, phone, coordinates, and place link. Approved owner entries supply cafe profile, opening hours, menus, photos, bean descriptions, and prices. Crowd reports are accepted only for signed-in customers at published BEANMAP cafes whose Android device verifies location within 100 m and accuracy of 50 m or better. Coordinates are used for this check and are not stored. Crowd reports are keyed by Kakao place ID, use the last 30 minutes, and may be submitted once every 10 minutes per cafe. Payment and live waiting are not connected.

Constraints: Reuse the existing Node/MySQL API and its customer cookie session. Keep the Kakao REST key on the server. Keep the five product destinations: Home, Cafe Search, Bean Market, Reservation/Waiting, My Page. Preserve Kakao's native map logo. Do not invent cafe, menu, crowd, or product data.

## Direction contract

THESIS: Keep the five familiar BEANMAP destinations, then make map search the first practical task: scan a map, compare a list, and open verified cafe details before following a bean link.

OWN-WORLD: Extend the established BEANMAP identity through Material 3 roles. Use espresso for primary actions, forest for selection, roast for coffee details, paper surfaces in light mode, and tuned espresso surfaces in dark mode. Use native Android system typography with Korean glyph support and the existing BEANMAP mark.

STORY: Search cafes by place or area, inspect the source and age of crowd information, open the cafe, and follow owner-published menus and beans. The app shows explicit empty, loading, permission, and connection-error states without sample venues or photos.

FIRST VIEWPORT: Launch to Cafe Search with a context-aware top app bar, a full-width place search, a compact native Kakao map, a clear map/list switch, then cafe rows. Keep the five Material destinations at the bottom on compact width and move them to a navigation rail on expanded width. Cafe rows put name, category, crowd level, source, and freshness before secondary details.

FORM: Use Material 3 text fields, chips, buttons, navigation, snackbars, and dialogs. Honor system Back and predictive Back. Ask for location only after a location or on-site report action. Keep crowd proof near its status and never claim an exact seat count.

FINISH: The customer app must call the shared backend for real data, preserve server-side key handling, render dark mode and larger system text without clipping, and retain visible map attribution. No demo data.
