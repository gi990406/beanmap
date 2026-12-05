export const kakaoMapKey = import.meta.env?.VITE_KAKAO_MAP_KEY?.trim() || "";

// Kakao Places does not expose a franchise flag, so exclude known chain names here.
const franchiseCafeBrands = [
  "스타벅스", "starbucks",
  "투썸플레이스", "twosomeplace", "twosome",
  "이디야커피", "이디야", "ediya",
  "메가mgc커피", "메가엠지씨커피", "메가커피", "mgc커피", "megacoffee",
  "컴포즈커피", "composecoffee",
  "빽다방", "paikdabang", "paikscoffee",
  "더벤티", "theventi",
  "할리스", "hollys",
  "엔제리너스", "angelinus",
  "파스쿠찌", "pascucci",
  "커피빈", "coffeebean",
  "탐앤탐스", "tomntoms",
  "폴바셋", "paulbasset",
  "블루보틀", "bluebottle",
  "커피베이", "coffeebay", "커피명가",
  "카페베네", "caffebene",
  "커피스미스", "coffeesmith",
  "커핀그루나루", "커피그루나루", "아티제", "백미당",
  "드롭탑", "droptop",
  "매머드커피", "매머드익스프레스", "mammothcoffee", "mammothexpress",
  "감성커피", "하삼동커피", "텐퍼센트커피", "카페051", "051카페",
  "더리터", "커피에반하다", "요거프레소", "달콤커피", "커피나무", "읍천리382", "카페인중독",
  "공차", "gongcha", "아마스빈", "amasvin", "설빙", "sulbing",
  "청자다방", "벌크커피", "bulkcoffee",
  "와플대학", "요거트월드", "요아정", "요거트아이스크림의정석", "앤티앤스",
  "크리스피크림", "krispykreme", "배스킨라빈스", "baskinrobbins", "던킨", "dunkin",
  "파리바게뜨", "파리바게트", "parisbaguette", "뚜레쥬르", "touslesjours",
];

const normalizePlaceName = (value) => String(value || "")
  .toLocaleLowerCase("ko-KR")
  .replace(/[^a-z0-9가-힣]/g, "");

const normalizedFranchiseCafeBrands = franchiseCafeBrands.map(normalizePlaceName);

function isStoreBranchSuffix(value) {
  return /^(?:[가-힣]{1,8}(?:점|지점|역점|본점|매장)|[0-9]+(?:호점|점)|(?:[a-z0-9]{1,16})?(?:store|branch))$/.test(value);
}

export function isFranchiseCafe(placeName) {
  const normalizedName = normalizePlaceName(placeName);
  if (!normalizedName) return false;
  return normalizedFranchiseCafeBrands.some((brand) => {
    const brandIndex = normalizedName.indexOf(brand);
    if (brandIndex < 0) return false;
    const suffix = normalizedName.slice(brandIndex + brand.length);
    if (!suffix) return true;
    if (brand === "커피베이" && /^(?:커리|커피|베이커리|카페|로스터리)/.test(suffix)) return false;
    return isStoreBranchSuffix(suffix);
  });
}

let kakaoMapsPromise;

export function loadKakaoMaps(apiKey = kakaoMapKey) {
  if (!apiKey) return Promise.reject(new Error("장소 검색 키가 설정되지 않았어요."));
  if (window.kakao?.maps?.services) return Promise.resolve(window.kakao);
  if (kakaoMapsPromise) return kakaoMapsPromise;

  kakaoMapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const params = new URLSearchParams({ appkey: apiKey, libraries: "services", autoload: "false" });
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?${params.toString()}`;
    script.async = true;
    const timeout = window.setTimeout(() => {
      kakaoMapsPromise = undefined;
      script.remove();
      reject(new Error("장소 검색 응답이 늦어지고 있어요. 검색 키와 허용 도메인, 네트워크 연결을 확인해 주세요."));
    }, 15000);
    script.onload = () => {
      if (!window.kakao?.maps?.load) {
        window.clearTimeout(timeout);
        kakaoMapsPromise = undefined;
        reject(new Error("장소 검색 서비스를 초기화하지 못했어요."));
        return;
      }
      window.kakao.maps.load(() => {
        window.clearTimeout(timeout);
        resolve(window.kakao);
      });
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      kakaoMapsPromise = undefined;
      script.remove();
      reject(new Error("장소 검색 서비스를 불러오지 못했어요."));
    };
    document.head.appendChild(script);
  });

  return kakaoMapsPromise;
}

export function normalizeKakaoPlace(place) {
  const address = place.address_name || place.road_address_name || "주소 정보 없음";
  const kakaoCategory = place.category_name || place.category_group_name || "";
  const distanceMeters = Number(place.distance);
  const coordinate = (value, minimum, maximum) => {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
  };
  const latitude = coordinate(place.y, -90, 90);
  const longitude = coordinate(place.x, -180, 180);
  const fallbackPlaceUrl = latitude !== null && longitude !== null
    ? `https://map.kakao.com/link/map/${encodeURIComponent(place.place_name || "카페")},${place.y},${place.x}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(place.place_name || "카페")}`;

  return {
    id: `kakao-${place.id}`,
    kakaoId: String(place.id),
    isKakaoPlace: true,
    name: place.place_name || "이름 없는 장소",
    district: address,
    subtitle: kakaoCategory || "카페",
    kakaoCategory,
    category: place.category_name?.split(" > ").at(-1) || place.category_group_name || "카페",
    address,
    roadAddress: place.road_address_name || "",
    phone: place.phone || "",
    placeUrl: place.place_url || fallbackPlaceUrl,
    latitude,
    longitude,
    distance: Number.isFinite(distanceMeters) && distanceMeters > 0
      ? distanceMeters < 1000 ? `${distanceMeters}m` : `${(distanceMeters / 1000).toFixed(1)}km`
      : "",
    status: "",
    statusTone: "",
    source: "",
    freshness: "",
    tags: [],
    image: "",
    beanId: "",
    queueEnabled: false,
  };
}
