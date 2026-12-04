import { cafeCoordinates } from "./cafeDiscovery.js";

function terms(values) {
  return values.flatMap((value) => String(value || "").toLocaleLowerCase("ko-KR").split(/[\s,·/|、，]+/))
    .map((value) => value.replace(/[^\p{L}\p{N}]/gu, "").trim())
    .filter((value) => value.length > 1);
}

function atmosphereTerms(cafe) {
  const profile = cafe?.beanmapProfile || cafe || {};
  return terms(Array.isArray(profile.atmosphereTags) ? profile.atmosphereTags : []);
}

function tasteTerms(cafe) {
  const profile = cafe?.beanmapProfile || cafe || {};
  const beans = Array.isArray(profile.beans) ? profile.beans : [];
  return terms(beans.flatMap((bean) => [bean.aroma, bean.flavor, bean.notes]));
}

function metersBetween(first, second) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const firstLatitude = radians(first.latitude);
  const secondLatitude = radians(second.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function recommendCafes(cafes, favorites, favoriteCafes, position, limit = 3) {
  if (!position || !favorites.length) return [];
  const cafeByFavoriteId = new Map(cafes.map((cafe) => [`kakao-${cafe.kakaoPlaceId}`, cafe]));
  const liked = favorites.map((id) => cafeByFavoriteId.get(id) || favoriteCafes[id]).filter(Boolean);
  const savedPlaceIds = new Set(liked.map((cafe) => String(cafe.kakaoId || cafe.kakaoPlaceId || "")));
  const preferredAtmospheres = new Set(liked.flatMap(atmosphereTerms));
  const preferredTastes = new Set(liked.flatMap(tasteTerms));
  if (!preferredAtmospheres.size && !preferredTastes.size) return [];

  return cafes.flatMap((cafe) => {
    if (savedPlaceIds.has(String(cafe.kakaoPlaceId))) return [];
    const coordinates = cafeCoordinates(cafe);
    if (!coordinates) return [];
    const distanceMeters = metersBetween(position, coordinates);
    if (distanceMeters > 10_000) return [];
    const atmosphereMatches = [...new Set(atmosphereTerms(cafe).filter((tag) => preferredAtmospheres.has(tag)))];
    const tasteMatches = [...new Set(tasteTerms(cafe).filter((taste) => preferredTastes.has(taste)))];
    if (!atmosphereMatches.length && !tasteMatches.length) return [];
    const distanceScore = Math.max(0, 2 - distanceMeters / 5_000);
    return [{
      ...cafe,
      distanceMeters,
      atmosphereMatches,
      tasteMatches,
      score: atmosphereMatches.length * 5 + tasteMatches.length * 3 + distanceScore,
    }];
  }).sort((first, second) => second.score - first.score || first.distanceMeters - second.distanceMeters).slice(0, limit);
}
