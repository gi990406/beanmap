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
  const matching = catalog.flatMap((cafe) => {
    const searchText = [cafe.name, cafe.address, cafe.roadAddress, cafe.description, cafe.category, ...(cafe.tags || []), ...(cafe.atmosphereTags || [])].join(" ").toLowerCase();
    const words = searchText.replace(/[^\p{L}\p{N}]+/gu, "");
    if (terms.some((term) => !words.includes(term)) || (refinement && !searchText.includes(refinement))) return [];
    const coordinates = cafeCoordinates(cafe);
    const distance = center && coordinates ? distanceMeters(center, coordinates) : null;
    if (center && (distance === null || distance > CAFE_SEARCH_RADIUS)) return [];
    return [{ cafe, distance }];
  }).sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));

  // Kakao may know a name/address alias that wasn't present in the saved profile.
  const registered = new Map();
  for (const { cafe, distance } of matching) {
    registered.set(cafe.id, { ...cafe, distance: distance === null ? cafe.distance
      : distance < 1000 ? `${Math.round(distance)}m` : `${(distance / 1000).toFixed(1)}km` });
  }
  for (const place of places) {
    if (place.beanmapCafeId) registered.set(place.id, { ...registered.get(place.id), ...place, distance: place.distance || registered.get(place.id)?.distance || "" });
  }
  return [...registered.values(), ...places.filter((place) => !registered.has(place.id))];
}
