import { cafeCoordinates } from "./cafeDiscovery.js";

export const coffeeTasteOptions = [
  { id: "nutty", label: "고소·견과", keywords: ["고소", "견과", "아몬드", "헤이즐넛", "호두", "땅콩", "피칸", "nut"] },
  { id: "chocolate", label: "초콜릿·캐러멜", keywords: ["초콜릿", "초코", "코코아", "카카오", "카라멜", "캐러멜", "chocolate", "cocoa", "caramel"] },
  { id: "fruity", label: "과일·산미", keywords: ["과일", "베리", "딸기", "블루베리", "체리", "사과", "시트러스", "레몬", "자몽", "오렌지", "산미", "상큼", "fruity", "berry", "citrus", "lemon"] },
  { id: "floral", label: "꽃·허브", keywords: ["꽃", "플로럴", "자스민", "장미", "허브", "얼그레이", "floral", "herbal", "jasmine"] },
  { id: "sweet", label: "달콤·부드러운", keywords: ["달콤", "꿀", "바닐라", "흑설탕", "브라운슈가", "부드럽", "sweet", "honey", "vanilla", "sugar", "smooth"] },
  { id: "bold", label: "묵직·쌉쌀", keywords: ["묵직", "쌉쌀", "쓴맛", "다크", "스모키", "로스티", "바디감", "구운", "bold", "bitter", "dark", "smoky", "roasty", "body"] },
];

export const cafeAtmosphereOptions = [
  { id: "quiet", label: "조용한", keywords: ["조용", "차분", "고요", "한적", "quiet", "calm"] },
  { id: "work", label: "작업·공부", keywords: ["작업", "공부", "노트북", "콘센트", "와이파이", "워크", "study", "work", "laptop"] },
  { id: "conversation", label: "대화·모임", keywords: ["대화", "모임", "편안", "테이블", "conversation", "gather"] },
  { id: "cozy", label: "아늑한", keywords: ["아늑", "감성", "따뜻", "포근", "빈티지", "cozy", "mood"] },
  { id: "spacious", label: "넓고 쾌적한", keywords: ["넓", "쾌적", "탁트인", "개방", "spacious", "airy", "open"] },
  { id: "natural", label: "햇살·자연", keywords: ["햇살", "자연", "식물", "정원", "테라스", "창가", "nature", "sunlight", "green"] },
];

function normalized(value) {
  return String(value || "").toLocaleLowerCase("ko-KR").replace(/[^\p{L}\p{N}]/gu, "");
}

function terms(values) {
  return values.flatMap((value) => String(value || "").toLocaleLowerCase("ko-KR").split(/[\s,·/|、，]+/))
    .map(normalized)
    .filter((value) => value.length > 1);
}

function profileOf(cafe) {
  return cafe?.beanmapProfile || cafe || {};
}

function atmosphereValues(cafe) {
  const profile = profileOf(cafe);
  return Array.isArray(profile.atmosphereTags) ? profile.atmosphereTags : [];
}

function tasteValues(cafe) {
  const profile = profileOf(cafe);
  const beans = Array.isArray(profile.beans) ? profile.beans : [];
  return beans.flatMap((bean) => [bean.aroma, bean.flavor, bean.notes]);
}

function preferenceMatches(values, optionList, selectedIds) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const haystack = values.map(normalized).filter(Boolean).join(" ");
  return optionList.filter((option) => selected.has(option.id)
    && option.keywords.some((keyword) => haystack.includes(normalized(keyword))))
    .map((option) => option.label);
}

function sharedTerms(values, preferredTerms) {
  if (!preferredTerms.size) return [];
  return [...new Set(terms(values).filter((value) => [...preferredTerms].some((preferred) => value === preferred
    || value.includes(preferred) || preferred.includes(value))))];
}

function unique(values) {
  return [...new Set(values)];
}

function kakaoPlaceIdOf(cafe) {
  const directId = String(cafe?.kakaoId || cafe?.kakaoPlaceId || "").trim();
  if (directId) return directId.replace(/^kakao-/, "");
  const cafeId = String(cafe?.id || "");
  return cafeId.startsWith("kakao-") ? cafeId.slice("kakao-".length) : "";
}

export function recommendCafes(cafes, favorites = [], favoriteCafes = {}, position = null, limit = 3, preferences = {}) {
  const cafeByFavoriteId = new Map(cafes.flatMap((cafe) => {
    const placeId = kakaoPlaceIdOf(cafe);
    return placeId ? [[`kakao-${placeId}`, cafe]] : [];
  }));
  const liked = favorites.map((id) => cafeByFavoriteId.get(id) || favoriteCafes[id]).filter(Boolean);
  const savedPlaceIds = new Set(liked.map(kakaoPlaceIdOf).filter(Boolean));
  const favoriteAtmospheres = new Set(liked.flatMap((cafe) => terms(atmosphereValues(cafe))));
  const favoriteTastes = new Set(liked.flatMap((cafe) => terms(tasteValues(cafe))));
  const selectedAtmospheres = preferences.cafeAtmospheres || [];
  const selectedTastes = preferences.coffeeTastes || [];
  if (!favoriteAtmospheres.size && !favoriteTastes.size && !selectedAtmospheres.length && !selectedTastes.length) return [];
  const normalizedPosition = position ? cafeCoordinates(position) : null;

  return cafes.flatMap((cafe) => {
    if (savedPlaceIds.has(kakaoPlaceIdOf(cafe))) return [];
    const coordinates = normalizedPosition ? cafeCoordinates(cafe) : null;
    const distanceMeters = normalizedPosition && coordinates ? metersBetween(normalizedPosition, coordinates) : null;
    if (position && (!normalizedPosition || !coordinates || !Number.isFinite(distanceMeters) || distanceMeters > 10_000)) return [];

    const cafeAtmospheres = atmosphereValues(cafe);
    const cafeTastes = tasteValues(cafe);
    const atmosphereMatches = unique([
      ...preferenceMatches(cafeAtmospheres, cafeAtmosphereOptions, selectedAtmospheres),
      ...sharedTerms(cafeAtmospheres, favoriteAtmospheres),
    ]);
    const tasteMatches = unique([
      ...preferenceMatches(cafeTastes, coffeeTasteOptions, selectedTastes),
      ...sharedTerms(cafeTastes, favoriteTastes),
    ]);
    if (!atmosphereMatches.length && !tasteMatches.length) return [];

    const distanceScore = distanceMeters === null ? 0 : Math.max(0, 2 - distanceMeters / 5_000);
    const score = atmosphereMatches.length * 5 + tasteMatches.length * 3 + distanceScore;
    if (!Number.isFinite(score)) return [];
    return [{
      ...cafe,
      distanceMeters,
      atmosphereMatches,
      tasteMatches,
      score,
    }];
  }).sort((first, second) => second.score - first.score
    || (first.distanceMeters ?? Infinity) - (second.distanceMeters ?? Infinity)).slice(0, limit);
}

export function recommendBeans(beans, preferences, limit = 4) {
  const selectedTastes = preferences?.coffeeTastes || [];
  if (!selectedTastes.length) return [];

  return beans.flatMap((bean) => {
    if (bean.productType === "cold_brew") return [];
    const values = [bean.aroma, bean.flavor, bean.notes, bean.description, bean.roastProfile];
    const tasteMatches = preferenceMatches(values, coffeeTasteOptions, selectedTastes);
    if (!tasteMatches.length) return [];
    return [{ ...bean, tasteMatches, score: tasteMatches.length }];
  }).sort((first, second) => second.score - first.score).slice(0, limit);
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
