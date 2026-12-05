export const DEFAULT_CAFE_MAP_CENTER = { latitude: 35.1535, longitude: 126.9195 };
export const CAFE_SEARCH_RADIUS = 5000;

export function cafeCoordinates(cafe) {
  if (cafe.latitude == null || cafe.longitude == null || cafe.latitude === "" || cafe.longitude === "") return null;
  const latitude = Number(cafe.latitude);
  const longitude = Number(cafe.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? { latitude, longitude } : null;
}

function distanceMeters(start, end) {
  const rad = Math.PI / 180;
  const lat = (end.latitude - start.latitude) * rad;
  const lng = (end.longitude - start.longitude) * rad;
  const a = Math.sin(lat / 2) ** 2
    + Math.cos(start.latitude * rad) * Math.cos(end.latitude * rad) * Math.sin(lng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function planCafeSearch({ query, filter, position, mapCenter }) {
  const text = query.trim();
  const refinement = filter === "전체" ? "" : filter;
  return {
    center: mapCenter || (text ? null : position || DEFAULT_CAFE_MAP_CENTER),
    keyword: [text, refinement, /카페|cafe|café/i.test(text) ? "" : "카페"].filter(Boolean).join(" "),
  };
}

export function mergeCafeResults(catalog, places, { query, filter, center }) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter((term) => !/^(카페|cafe|café)$/.test(term))
    .map((term) => term.replace(/[^\p{L}\p{N}]+/gu, "")).filter(Boolean);
  const refinement = filter === "전체" ? "" : filter.toLowerCase();
  const matchCatalogCafe = (cafe) => {
    const searchText = [cafe.name, cafe.address, cafe.roadAddress, cafe.description, cafe.category, ...(cafe.tags || []), ...(cafe.atmosphereTags || [])].join(" ").toLowerCase();
    const words = searchText.replace(/[^\p{L}\p{N}]+/gu, "");
    if (terms.some((term) => !words.includes(term)) || (refinement && !searchText.includes(refinement))) return null;
    const coordinates = cafeCoordinates(cafe);
    const distance = center && coordinates ? distanceMeters(center, coordinates) : null;
    if (center && (!Number.isFinite(distance) || distance > CAFE_SEARCH_RADIUS)) return null;
    return { cafe, distance };
  };
  const matching = catalog.flatMap((cafe) => {
    const result = matchCatalogCafe(cafe);
    return result ? [result] : [];
  }).sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  const hasUsefulValue = (key, value) => value !== null && value !== undefined && value !== ""
    && !(Array.isArray(value) && !value.length)
    && !(typeof value === "number" && !Number.isFinite(value))
    && !(key === "name" && value === "이름 없는 장소")
    && !(key === "address" && value === "주소 정보 없음");

  const registered = new Map();
  const matchingByPlaceId = new Map();
  for (const { cafe, distance } of matching) {
    registered.set(String(cafe.id), { ...cafe, distance: distance === null ? cafe.distance
      : distance < 1000 ? `${Math.round(distance)}m` : `${(distance / 1000).toFixed(1)}km` });
    const kakaoId = String(cafe.kakaoId || cafe.kakaoPlaceId || "");
    if (kakaoId) matchingByPlaceId.set(kakaoId, { cafe, distance });
  }
  const excludedLinkedPlaceIds = new Set();
  for (const place of places) {
    if (!place.beanmapCafeId) continue;
    const kakaoId = String(place.kakaoId || place.kakaoPlaceId || "");
    const catalogMatch = matchingByPlaceId.get(kakaoId);
    const sameCatalogCafe = catalogMatch
      && String(catalogMatch.cafe.beanmapCafeId || catalogMatch.cafe.id) === String(place.beanmapCafeId);
    const profile = place.beanmapProfile;
    const sameProfileCafe = profile && String(profile.id) === String(place.beanmapCafeId);
    const matched = sameCatalogCafe ? catalogMatch : sameProfileCafe ? matchCatalogCafe(profile) : null;
    if (!matched) {
      excludedLinkedPlaceIds.add(String(place.id));
      continue;
    }

    const base = registered.get(String(matched.cafe.id)) || place;
    const merged = { ...base };
    for (const [key, value] of Object.entries(place)) {
      if (!hasUsefulValue(key, value)) continue;
      if (key === "beanmapProfile" && typeof value === "object" && !Array.isArray(value)) {
        const profile = { ...(merged.beanmapProfile || {}) };
        for (const [profileKey, profileValue] of Object.entries(value)) {
          if (!hasUsefulValue(profileKey, profileValue)) continue;
          profile[profileKey] = profileValue;
        }
        merged.beanmapProfile = profile;
        continue;
      }
      merged[key] = value;
    }
    merged.id = place.id;
    merged.beanmapCafeId = place.beanmapCafeId;
    const distance = matched.distance === null
      ? (place.distance || base.distance || "")
      : matched.distance < 1000 ? `${Math.round(matched.distance)}m` : `${(matched.distance / 1000).toFixed(1)}km`;
    merged.distance = distance;
    registered.set(String(place.id), merged);
  }
  return [...registered.values(), ...places.filter((place) => !registered.has(String(place.id))
    && !excludedLinkedPlaceIds.has(String(place.id)))];
}
