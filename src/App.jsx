import React, { useEffect, useMemo, useRef, useState } from "react";
import KakaoMapScene from "./KakaoMapScene.jsx";
import KakaoPlaceMap from "./KakaoPlaceMap.jsx";
import { useKakaoCafeSearch } from "./useKakaoCafeSearch.js";
import { useCrowdReports } from "./useCrowdReports.js";
import { useCrowdPresence } from "./useCrowdPresence.js";
import { useForegroundLocation } from "./useForegroundLocation.js";
import { cafeCoordinates, mergeCafeResults, planCafeSearch } from "./cafeDiscovery.js";
import { cafeAtmosphereOptions, coffeeTasteOptions, recommendBeans, recommendCafes } from "./cafeRecommendations.js";
import { apiBase, apiRequest } from "./api.js";
import { safeExternalHttpUrl } from "./urlSafety.js";
import BusinessOps from "./BusinessOps.jsx";

const navItems = [
  { id: "home", label: "홈", icon: "home" },
  { id: "explore", label: "카페 찾기", icon: "map" },
  { id: "beans", label: "커피 마켓", icon: "bean" },
  { id: "waiting", label: "예약·대기", icon: "clock" },
  { id: "my", label: "마이", icon: "user" },
];

function Icon({ name, size = 20, className = "" }) {
  const shared = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className, "aria-hidden": true };
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /></>,
    bean: <><path d="M19.2 4.8c-4.7-2.8-11.8.1-14.5 5.4-2.1 4.1-.5 8.2 3.1 9.1 4.6 1.2 10.3-2.5 12-7.7.9-2.7.6-5.4-.6-6.8Z" /><path d="M7 18c1.9-3.9 4.9-6.8 9-9" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
    user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    back: <><path d="m15 18-6-6 6-6" /><path d="M9 12h11" /></>,
    heart: <path d="M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 14 3.2 8.7a4.5 4.5 0 0 1 8.8-1.3 4.5 4.5 0 0 1 8.8 1.3Z" />,
    cart: <><path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    minus: <path d="M5 12h14" />,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    filter: <><path d="M4 6h16M7 12h10m-7 6h4" /></>,
    coffee: <><path d="M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1a3 3 0 0 1 0 6h-2" /><path d="M8 4c0 1 1 1.4 1 2.4M12 4c0 1 1 1.4 1 2.4" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  };
  return <svg {...shared}>{paths[name] || paths.coffee}</svg>;
}

function formatPrice(price) {
  return Number.isFinite(Number(price)) && price !== null && price !== ""
    ? "₩" + Number(price).toLocaleString("ko-KR")
    : "가격 정보 없음";
}

function formatWeight(weightGrams) {
  return Number.isFinite(Number(weightGrams)) && Number(weightGrams) > 0
    ? `${Number(weightGrams).toLocaleString("ko-KR")}g`
    : "중량 정보 없음";
}

function formatProductQuantity(product) {
  if (product.productType === "cold_brew") {
    return Number(product.volumeMl) > 0 ? `${Number(product.volumeMl).toLocaleString("ko-KR")}ml` : "용량 정보 없음";
  }
  return formatWeight(product.weightGrams);
}

function productKind(product) {
  return product.productType === "cold_brew" ? "콜드브루 원액" : "원두";
}

function resourceUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${apiBase}${String(path).replace(/^\/api/, "")}`;
}

function formatCafeDistance(distanceMeters) {
  if (distanceMeters < 1000) return `${Math.max(10, Math.round(distanceMeters / 10) * 10)}m`;
  const distanceKm = distanceMeters / 1000;
  return `${distanceKm.toFixed(distanceKm < 10 ? 1 : 0)}km`;
}

function readSavedValue(key, fallback) {
  try {
    const saved = window.localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

function customerPasswordError(password) {
  if (password.length < 8 || password.length > 12) return "비밀번호는 8~12자로 입력해 주세요.";
  if (!/[A-Za-z]/.test(password)) return "영문을 1개 이상 포함해 주세요.";
  if (!/[0-9]/.test(password)) return "숫자를 1개 이상 포함해 주세요.";
  if (!/[\p{P}\p{S}]/u.test(password)) return "특수문자를 1개 이상 포함해 주세요.";
  return "";
}

const emptyCustomerPreferences = { coffeeTastes: [], cafeAtmospheres: [], completed: false, updatedAt: null };
const futureSocialLoginProviders = [
  { id: "kakao", label: "카카오" },
  { id: "naver", label: "네이버" },
];

function readInitialTab() {
  const requested = new URLSearchParams(window.location.search).get("tab");
  return navItems.some((item) => item.id === requested) ? requested : "explore";
}

function writeTabToUrl(tab) {
  const url = new URL(window.location.href);
  if (tab === "explore") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  if (url.href !== window.location.href) {
    window.history.pushState({ ...(window.history.state || {}), beanmapTab: tab }, "", `${url.pathname}${url.search}${url.hash}`);
  }
}

const crowdLabels = { calm: "여유", moderate: "보통", busy: "혼잡" };
const crowdReportRadiusMeters = 100;
const crowdLocationAccuracyMeters = 50;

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

function getVerifiedCafeLocation(cafe) {
  if (!navigator.geolocation) return Promise.reject(new Error("이 브라우저에서는 현재 위치를 확인할 수 없어요."));
  const placeLocation = { latitude: Number(cafe.latitude), longitude: Number(cafe.longitude) };
  if (!Number.isFinite(placeLocation.latitude) || !Number.isFinite(placeLocation.longitude)) {
    return Promise.reject(new Error("카페 위치 정보가 없어 현장 제보를 확인할 수 없어요."));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const location = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
      if (!Number.isFinite(location.accuracy) || location.accuracy > crowdLocationAccuracyMeters) {
        reject(new Error("정확한 위치를 확인하지 못했어요. 위치 서비스를 켜고 다시 시도해 주세요."));
        return;
      }
      if (metersBetween(location, placeLocation) > crowdReportRadiusMeters) {
        reject(new Error("카페에서 100m 안에 있을 때만 혼잡도를 제보할 수 있어요."));
        return;
      }
      resolve(location);
    }, (error) => {
      if (error.code === error.PERMISSION_DENIED) reject(new Error("현장 제보를 하려면 브라우저 위치 권한을 허용해 주세요."));
      else if (error.code === error.TIMEOUT) reject(new Error("위치 확인 시간이 지났어요. 다시 시도해 주세요."));
      else reject(new Error("현재 위치를 확인하지 못했어요. 위치 서비스를 켜고 다시 시도해 주세요."));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 });
  });
}

function relativeReportTime(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "시간 확인 필요";
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  return minutes === 0 ? "방금" : `${minutes}분 전`;
}

function CrowdStatus({ crowd, loading, error, compact = false }) {
  const tone = crowd?.level || "unknown";
  const reportOnly = !(Number(crowd?.tableCount) > 0);
  const hasPresence = Number(crowd?.presenceCount || 0) > 0;
  const statusLabel = crowd?.level ? crowdLabels[crowd.level] || "확인 필요"
    : hasPresence ? "위치 신호 수집 중"
      : error ? "확인 불가" : loading ? "확인 중" : "정보 없음";
  const source = crowd?.source === "reports" ? crowd.thresholdReached
    ? `최근 30분 현장 제보 ${crowd.reportCount}건 · 혼잡 기준 도달`
    : `최근 30분 현장 제보 ${crowd.reportCount}건`
    : crowd?.source === "presence" ? crowd.presenceThresholdReached
      ? `위치 기반 혼잡 추정 · 신호 ${crowd.presenceCount}건 · 기준 도달`
      : `위치 기반 혼잡 추정 · 신호 ${crowd.presenceCount}건`
      : crowd ? "최근 혼잡도 정보가 없어요."
    : error ? "혼잡도 정보를 불러오지 못했어요."
      : loading ? "혼잡도 정보를 확인하고 있어요."
        : "최근 혼잡도 정보가 없어요.";
  const freshnessAt = crowd?.source === "presence" ? crowd.presenceUpdatedAt : crowd?.updatedAt;
  return <div className={`crowd-status ${tone}${compact ? " compact" : ""}`}>
    <span className="crowd-dot" aria-hidden="true" />
    <strong>{statusLabel}</strong>
    <span className="crowd-meta">
      <span>{source}</span>
      {crowd?.busyThreshold && (crowd.source === "presence"
        ? <small>혼잡 추정 기준 {crowd.tableCount}개 × {crowd.crowdMultiplier}대 = {crowd.busyThreshold}대</small>
        : <small>혼잡 기준 {crowd.tableCount}개 × {crowd.crowdMultiplier}명 = {crowd.busyThreshold}명</small>)}
      {crowd && reportOnly && <small>테이블 수 미등록 · 현장 제보만 반영</small>}
      {freshnessAt && <small>{crowd?.source === "presence" ? "최근 신호 · " : "최근 제보 · "}{relativeReportTime(freshnessAt)}</small>}
    </span>
  </div>;
}

function CrowdReportControl({ cafe, onReport, onRequireLogin, compact = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const [accessState, setAccessState] = useState("idle");
  const [locationState, setLocationState] = useState("idle");
  const placeId = cafe.kakaoId || cafe.kakaoPlaceId;
  const placeIdRef = useRef(placeId);
  placeIdRef.current = placeId;
  const options = [
    ["calm", "여유로워요"],
    ["moderate", "보통이에요"],
    ["busy", "붐벼요"],
  ];

  useEffect(() => {
    setOpen(false);
    setAccessState("idle");
    setLocationState("idle");
    setMessage("");
    setLoginRequired(false);
  }, [placeId]);

  async function checkLocation() {
    const checkedPlaceId = placeId;
    setLocationState("checking");
    setMessage("");
    try {
      await getVerifiedCafeLocation(cafe);
      if (placeIdRef.current !== checkedPlaceId) return;
      setLocationState("verified");
    } catch (error) {
      if (placeIdRef.current !== checkedPlaceId) return;
      setLocationState("error");
      setMessage(error.message);
    }
  }

  async function startReporting() {
    const checkedPlaceId = placeId;
    setOpen(true);
    setAccessState("checking");
    setLocationState("idle");
    setMessage("");
    setLoginRequired(false);
    try {
      const { user } = await apiRequest("/auth/me");
      if (placeIdRef.current !== checkedPlaceId) return;
      if (user?.role !== "customer") {
        setAccessState("login");
        setLoginRequired(true);
        return;
      }
      setAccessState("ready");
    } catch (error) {
      if (placeIdRef.current !== checkedPlaceId) return;
      setAccessState("error");
      setMessage(error.message || "회원 정보를 확인하지 못했어요. 다시 시도해 주세요.");
    }
  }

  async function submit(level) {
    const submittedPlaceId = placeId;
    setBusy(true);
    setMessage("");
    setLoginRequired(false);
    try {
      const location = await getVerifiedCafeLocation(cafe);
      if (placeIdRef.current !== submittedPlaceId) return;
      setLocationState("verified");
      await onReport(submittedPlaceId, level, location, cafe);
      if (placeIdRef.current !== submittedPlaceId) return;
      setOpen(false);
      setMessage("제보를 반영했어요. 10분 뒤 다시 제보할 수 있어요.");
    } catch (error) {
      if (placeIdRef.current !== submittedPlaceId) return;
      if (error.message.includes("위치") || error.message.includes("카페에서") || error.message.includes("브라우저")) setLocationState("error");
      if (error.message === "먼저 로그인해 주세요.") {
        setAccessState("login");
        setLoginRequired(true);
      } else {
        setMessage(error.message || "제보를 저장하지 못했어요.");
      }
    } finally {
      setBusy(false);
    }
  }

  return <div className={`crowd-report-control${compact ? " compact" : ""}`}>
    <button type="button" className="crowd-report-toggle" onClick={() => {
      if (open) { setOpen(false); setMessage(""); }
      else { void startReporting(); }
    }} aria-expanded={open}>
      {open ? "닫기" : "혼잡도 제보"}
    </button>
    {open && <div className="crowd-report-options" role="group" aria-label={`${cafe.name} 현재 혼잡도`} aria-busy={busy || accessState === "checking" || locationState === "checking"}>
      <span role="status" aria-live="polite">{loginRequired ? "로그인한 일반 회원만 혼잡도를 제보할 수 있어요." : accessState === "checking" ? "회원 상태를 확인하고 있어요…" : accessState === "error" ? "회원 확인을 다시 시도해 주세요" : locationState === "verified" ? "현재 카페 현장으로 확인됐어요" : locationState === "checking" ? "카페 현장인지 확인하고 있어요…" : "현재 위치를 확인하면 제보할 수 있어요"}</span>
      {loginRequired && <button type="button" className="crowd-login-cta" onClick={onRequireLogin}>
        <Icon name="user" size={18} /><span>계정 확인하기</span><Icon name="arrow" size={17} />
      </button>}
      {accessState === "ready" && locationState === "verified"
        ? <div>{options.map(([level, label]) => <button type="button" key={level} onClick={() => submit(level)} disabled={busy}>{busy ? "전송 중…" : label}</button>)}</div>
        : accessState === "ready" && <button type="button" className="crowd-location-check" onClick={() => void checkLocation()} disabled={locationState === "checking"}>{locationState === "checking" ? "위치 확인 중…" : locationState === "error" ? "현재 위치 다시 확인" : "현재 위치 확인"}</button>}
      {accessState === "error" && <button type="button" className="crowd-location-check" onClick={() => void startReporting()}>회원 확인 다시 시도</button>}
      <small>BEANMAP 등록 여부와 관계없이 현장 확인 후 제보할 수 있어요.</small>
      <small>카페 100m 이내, 위치 정확도 50m 이내에서만 제보할 수 있어요. 좌표는 현장 확인에만 사용하고 저장하지 않아요.</small>
    </div>}
    {message && <p className="crowd-report-message" role="status">{message}</p>}
  </div>;
}

function toCustomerCafe(cafe) {
  return {
    id: `kakao-${cafe.kakaoPlaceId}`,
    kakaoId: String(cafe.kakaoPlaceId),
    isKakaoPlace: true,
    beanmapCafeId: String(cafe.id),
    beanmapProfile: cafe,
    name: cafe.name,
    category: cafe.category || "카페",
    subtitle: cafe.description || cafe.category || "카페",
    description: cafe.description || "",
    address: cafe.address,
    roadAddress: cafe.roadAddress,
    phone: cafe.phone,
    placeUrl: cafe.placeUrl,
    ...cafeCoordinates(cafe),
    tags: cafe.tags || [],
    atmosphereTags: cafe.atmosphereTags || [],
    images: cafe.images || [],
    openingHours: cafe.openingHours || "",
    beans: cafe.beans || [],
    menus: cafe.menus || [],
    distance: "",
  };
}

function beanOpenedFromCafe(bean, cafe) {
  const profile = cafe.beanmapProfile || cafe;
  const relatedCafe = {
    ...profile,
    id: cafe.beanmapCafeId || profile.id,
    kakaoPlaceId: profile.kakaoPlaceId || cafe.kakaoId || cafe.kakaoPlaceId,
    name: cafe.name || profile.name,
    address: cafe.address || profile.address,
    roadAddress: cafe.roadAddress || profile.roadAddress,
  };
  if (!relatedCafe.id || !relatedCafe.kakaoPlaceId) return bean;

  const cafes = [...(Array.isArray(bean.cafes) ? bean.cafes : [])];
  const existingIndex = cafes.findIndex((item) => String(item.id) === String(relatedCafe.id));
  if (existingIndex === -1) cafes.push(relatedCafe);
  else cafes[existingIndex] = { ...cafes[existingIndex], ...relatedCafe };
  return { ...bean, cafes };
}

function cafeMenuPhotoUrl(menu) {
  return menu?.hasPhoto ? `${apiBase}/menu-images/${menu.id}` : "";
}

function findNearestOwnerCafe(cafes, position) {
  if (!position) return null;

  return cafes.reduce((nearest, cafe) => {
    const coordinates = cafeCoordinates(cafe);
    if (!coordinates) return nearest;
    const distanceMeters = metersBetween(position, coordinates);
    return !nearest || distanceMeters < nearest.distanceMeters
      ? { cafe: toCustomerCafe(cafe), distanceMeters }
      : nearest;
  }, null);
}

function displayHours(hours) {
  if (!hours) return "영업 시간을 등록하지 않았어요.";
  if (typeof hours === "string") return hours;
  if (Array.isArray(hours)) return hours.map((item) => typeof item === "string" ? item : Object.values(item || {}).filter(Boolean).join(" · ")).filter(Boolean).join(" / ");
  if (typeof hours === "object") return Object.entries(hours).map(([day, value]) => `${day} ${Array.isArray(value) ? value.join("–") : value}`).join(" · ");
  return "영업 시간을 등록하지 않았어요.";
}

function CafeCard({ cafe, bean, crowd, crowdLoading, crowdError, onReport, onRequireLogin, onOpen, onOpenBean, isFavorite, onFavorite, isSelected }) {
  const tags = cafe.beanmapProfile?.tags || [];
  return <article id={"cafe-result-" + cafe.id} className={"cafe-row" + (isSelected ? " selected" : "")} aria-current={isSelected ? "true" : undefined}>
    <button className="cafe-image-button" onClick={() => onOpen(cafe)} aria-label={cafe.name + " 상세 보기"}>
      <KakaoPlaceMap cafe={cafe} />
    </button>
    <div className="cafe-copy">
      <div className="cafe-title-line">
        <div><div className="cafe-meta-line"><span className="district-label">{cafe.category}</span>{cafe.beanmapCafeId && <span className="district-label">BEANMAP 등록</span>}<span>{cafe.distance ? `거리 ${cafe.distance}` : "주변 장소"}</span></div><h3><button className="text-link" onClick={() => onOpen(cafe)}>{cafe.name}</button></h3></div>
        <button className={"icon-button favorite-button" + (isFavorite ? " selected" : "")} onClick={() => onFavorite(cafe.id, cafe)} aria-label={isFavorite ? "찜 해제" : "카페 찜하기"} aria-pressed={isFavorite}><Icon name="heart" size={19} /></button>
      </div>
      <p className="cafe-subtitle">{cafe.subtitle || cafe.category}</p>
      {tags.length > 0 && <div className="tag-row">{tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>}
      <div className="crowd-card-row"><CrowdStatus crowd={crowd} loading={crowdLoading} error={crowdError} compact /><CrowdReportControl cafe={cafe} onReport={onReport} onRequireLogin={onRequireLogin} compact /></div>
      {bean && <div className="bean-link-row">
        <button className="bean-thumb" onClick={() => onOpenBean(bean)} aria-label={bean.name + " 상품 보기"}>{bean.image ? <img src={bean.image} alt="" /> : <Icon name="bean" size={18} />}</button>
        <button className="bean-link-copy" onClick={() => onOpenBean(bean)}>
          <strong>{bean.name}</strong><span className="bean-link-source">{productKind(bean)} · {bean.roaster || "점주 등록 상품"}</span>
        </button>
        <button className="bean-open" onClick={() => onOpenBean(bean)} aria-label={bean.name + " 상품 상세"}><Icon name="chevron" size={17} /></button>
      </div>}
    </div>
  </article>;
}

function BeanCard({ bean, onOpen, onAdd, inCart = false }) {
  const canPurchase = bean.price !== null && bean.price !== undefined;
  return <article className="bean-card">
    <button className="bean-image" onClick={() => onOpen(bean)} aria-label={bean.name + " 상세 보기"}>
      {bean.image ? <img src={bean.image} alt="" /> : <span className="bean-photo-placeholder"><Icon name="bean" size={35} /><small>사진 없음</small></span>}
    </button>
    <div className="bean-card-copy">
      <span className="product-kind">{productKind(bean)}</span><h3><button className="text-link" onClick={() => onOpen(bean)}>{bean.name}</button></h3>
      <p className="bean-roaster">{bean.roaster || "로스터리 정보 없음"}</p>
      <p className="bean-notes">{bean.flavor || bean.notes || bean.description || "상품 정보 없음"}</p>
      <div className="bean-buy-line"><div><strong>{formatPrice(bean.price)}</strong><span>{formatProductQuantity(bean)}</span></div>
        <button className={"add-button" + (inCart ? " added" : "")} onClick={() => onAdd(bean)} aria-label={inCart ? "장바구니 수량 늘리기" : "장바구니에 담기"} disabled={!canPurchase}><Icon name={inCart ? "plus" : "cart"} size={17} /></button>
      </div>
    </div>
  </article>;
}

function CustomerApp() {
  const [activeTab, setActiveTab] = useState(readInitialTab);
  const [page, setPage] = useState(null);
  const [previousTab, setPreviousTab] = useState(readInitialTab);
  const [query, setQuery] = useState("");
  const [beanQuery, setBeanQuery] = useState("");
  const [productTypeFilter, setProductTypeFilter] = useState("all");
  const [filter, setFilter] = useState("전체");
  const [viewMode, setViewMode] = useState("list");
  const [searchCenter, setSearchCenter] = useState(null);
  const [viewportRevision, setViewportRevision] = useState(0);
  const [registeredSearch, setRegisteredSearch] = useState(null);
  const [registeredRetry, setRegisteredRetry] = useState(0);
  const [selectedCafe, setSelectedCafe] = useState(null);
  const [favorites, setFavorites] = useState(() => readSavedValue("beanmap:favorites", []));
  const [favoriteCafes, setFavoriteCafes] = useState(() => readSavedValue("beanmap:favorite-cafes", {}));
  const [cart, setCart] = useState({});
  const [cartProducts, setCartProducts] = useState({});
  const [toast, setToast] = useState("");
  const [cafes, setCafes] = useState([]);
  const [beans, setBeans] = useState([]);
  const [banners, setBanners] = useState([]);
  const [catalogState, setCatalogState] = useState("loading");
  const [catalogError, setCatalogError] = useState("");
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [account, setAccount] = useState(null);
  const [accountState, setAccountState] = useState("loading");
  const [accountError, setAccountError] = useState("");
  const [preferences, setPreferences] = useState(emptyCustomerPreferences);
  const [preferencesState, setPreferencesState] = useState("idle");
  const [preferencesError, setPreferencesError] = useState("");
  const [preferencesRevision, setPreferencesRevision] = useState(0);

  useEffect(() => {
    const syncTabFromHistory = () => {
      const tab = readInitialTab();
      setPage(null);
      setActiveTab(tab);
      setPreviousTab(tab);
    };
    window.addEventListener("popstate", syncTabFromHistory);
    return () => window.removeEventListener("popstate", syncTabFromHistory);
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiRequest("/auth/me").then(({ user }) => {
      if (cancelled) return;
      setAccount(user || null);
      setAccountError("");
    }).catch((error) => {
      if (cancelled) return;
      setAccount(null);
      setAccountError(error.message);
    }).finally(() => {
      if (!cancelled) setAccountState("ready");
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (accountState !== "ready") return undefined;
    if (account?.role !== "customer") {
      setPreferences(emptyCustomerPreferences);
      setPreferencesState("idle");
      setPreferencesError("");
      return undefined;
    }

    let cancelled = false;
    setPreferences(emptyCustomerPreferences);
    setPreferencesState("loading");
    setPreferencesError("");
    apiRequest("/my/preferences").then(({ preferences: savedPreferences }) => {
      if (cancelled) return;
      setPreferences(savedPreferences || emptyCustomerPreferences);
      setPreferencesState("ready");
    }).catch((error) => {
      if (cancelled) return;
      setPreferences(emptyCustomerPreferences);
      setPreferencesError(error.message);
      setPreferencesState("error");
    });
    return () => { cancelled = true; };
  }, [accountState, account?.id, account?.role, preferencesRevision]);

  const hasLocatedOwnerCafe = cafes.some((cafe) => cafeCoordinates(cafe) !== null);
  const foregroundLocation = useForegroundLocation(!page && activeTab === "home" && catalogState === "success" && hasLocatedOwnerCafe);
  const nearestOwnerCafe = useMemo(() => findNearestOwnerCafe(cafes, foregroundLocation.position), [cafes, foregroundLocation.position]);
  const cafeRecommendations = useMemo(
    () => recommendCafes(cafes, favorites, favoriteCafes, foregroundLocation.position, 3, preferences),
    [cafes, favorites, favoriteCafes, foregroundLocation.position, preferences],
  );

  const exploring = !page && activeTab === "explore";
  const mapLocation = useForegroundLocation(exploring, true);
  const [locationRefreshPending, setLocationRefreshPending] = useState(false);
  const locationRefreshStartedRef = useRef(false);
  const searchText = query.trim();
  const { center, keyword } = planCafeSearch({ query: searchText, filter, position: mapLocation.position, mapCenter: searchCenter });
  const locating = exploring && (locationRefreshPending || (!searchText && !searchCenter && ["idle", "requesting", "paused"].includes(mapLocation.status)));
  const cafeSearch = useKakaoCafeSearch({ enabled: exploring && !locating, keyword, center });

  useEffect(() => {
    if (!locationRefreshPending) return;
    if (["denied", "unavailable", "unsupported", "insecure"].includes(mapLocation.status)) {
      locationRefreshStartedRef.current = false;
      setLocationRefreshPending(false);
    } else if (mapLocation.status === "requesting") {
      locationRefreshStartedRef.current = true;
    } else if (locationRefreshStartedRef.current && mapLocation.status === "ready" && mapLocation.position) {
      locationRefreshStartedRef.current = false;
      setLocationRefreshPending(false);
      setViewportRevision((value) => value + 1);
    }
  }, [locationRefreshPending, mapLocation.status, mapLocation.position]);
  const registeredForQuery = registeredSearch?.query === searchText ? registeredSearch : null;
  const visibleCafes = useMemo(() => {
    if (!exploring || locating) return [];
    const catalog = [...new Map([...cafes, ...(registeredForQuery?.cafes || [])]
      .map((cafe) => [cafe.kakaoPlaceId, cafe])).values()].map(toCustomerCafe);
    return mergeCafeResults(catalog, cafeSearch.results, { query: searchText, filter, center });
  }, [exploring, locating, registeredForQuery, cafes, cafeSearch.results, searchText, filter, center?.latitude, center?.longitude]);

  useEffect(() => {
    if (!exploring || !searchText) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiRequest(`/cafes?search=${encodeURIComponent(searchText)}`, { signal: controller.signal })
        .then((response) => {
          if (!controller.signal.aborted) setRegisteredSearch({ query: searchText, cafes: response.cafes || [] });
        })
        .catch(() => {
          if (!controller.signal.aborted) setRegisteredSearch({ query: searchText, error: "카페 정보를 불러오지 못했어요. 다시 시도해 주세요." });
        });
    }, 320);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [exploring, searchText, registeredRetry]);

  function updateCafeQuery(value) {
    setQuery(value);
    setSearchCenter(null);
    setSelectedCafe(null);
  }

  function searchThisMap(center) {
    setSearchCenter(center);
    setSelectedCafe(null);
  }

  function returnToMyLocation() {
    updateCafeQuery("");
    locationRefreshStartedRef.current = false;
    setLocationRefreshPending(true);
    mapLocation.retry();
  }
  const savedCafeList = useMemo(() => Object.values(favoriteCafes).filter((cafe) => cafe?.isKakaoPlace && favorites.includes(cafe.id)), [favoriteCafes, favorites]);

  const visibleBeans = useMemo(() => beans.filter((bean) => {
    const typeMatches = productTypeFilter === "all" || (bean.productType || "beans") === productTypeFilter;
    const text = [bean.name, bean.roaster, bean.description, bean.aroma, bean.flavor, bean.notes, ...(bean.cafes || []).map((cafe) => cafe.name)].join(" ").toLocaleLowerCase("ko-KR");
    return typeMatches && text.includes(beanQuery.trim().toLocaleLowerCase("ko-KR"));
  }), [beans, beanQuery, productTypeFilter]);
  const beanRecommendations = useMemo(() => recommendBeans(beans, preferences, 4), [beans, preferences]);
  const visibleBeanRecommendations = useMemo(() => recommendBeans(visibleBeans, preferences, 4), [visibleBeans, preferences]);
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const cartLines = Object.entries(cart).map(([id, quantity]) => ({ bean: beans.find((item) => String(item.id) === String(id)) || cartProducts[id], quantity })).filter((line) => line.bean);
  const cartTotal = cartLines.every(({ bean }) => bean.price !== null && bean.price !== undefined)
    ? cartLines.reduce((sum, { bean, quantity }) => sum + Number(bean.price) * quantity, 0)
    : null;

  useEffect(() => {
    try {
      window.localStorage.setItem("beanmap:favorites", JSON.stringify(favorites));
      window.localStorage.setItem("beanmap:favorite-cafes", JSON.stringify(favoriteCafes));
    } catch {
      // Favorites stay available for the current session when storage is disabled or full.
    }
  }, [favorites, favoriteCafes]);

  useEffect(() => {
    let cancelled = false;
    setCatalogState("loading");
    setCatalogError("");
    Promise.all([apiRequest("/cafes"), apiRequest("/beans")])
      .then(([cafeResponse, beanResponse]) => {
        if (cancelled) return;
        setCafes(cafeResponse.cafes || []);
        setBeans(beanResponse.beans || []);
        setCatalogState("success");
      })
      .catch(() => {
        if (cancelled) return;
        setCatalogError("카페와 원두 정보를 불러오지 못했어요. 다시 시도해 주세요.");
        setCatalogState("error");
      });
    return () => { cancelled = true; };
  }, [catalogRetry]);

  useEffect(() => {
    let cancelled = false;
    apiRequest("/banners").then(({ banners: rows }) => {
      if (!cancelled) setBanners(rows || []);
    }).catch(() => {
      if (!cancelled) setBanners([]);
    });
    return () => { cancelled = true; };
  }, []);

  function notify(message) {
    setToast(message);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(""), 2600);
  }

  function openPage(type, data) {
    setPreviousTab(activeTab);
    setPage({ type, data });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closePage() {
    setPage(null);
    setActiveTab(previousTab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleFavorite(id, cafe) {
    const wasSaved = favorites.includes(id);
    setFavorites((current) => wasSaved ? current.filter((item) => item !== id) : [...current, id]);
    if (cafe?.isKakaoPlace) {
      setFavoriteCafes((current) => {
        const next = { ...current };
        if (wasSaved) delete next[id];
        else next[id] = cafe;
        return next;
      });
    }
    notify(wasSaved ? "찜 목록에서 뺐어요" : "찜한 카페에 저장했어요");
  }

  function addToCart(bean) {
    setCartProducts((current) => ({ ...current, [bean.id]: bean }));
    setCart((current) => ({ ...current, [bean.id]: (current[bean.id] || 0) + 1 }));
    notify("장바구니에 추가했어요: " + bean.name);
  }

  function changeQuantity(id, amount) {
    setCart((current) => {
      const next = { ...current, [id]: (current[id] || 0) + amount };
      if (next[id] <= 0) delete next[id];
      return next;
    });
  }

  const goTab = (tab) => {
    setPage(null);
    setActiveTab(tab);
    writeTabToUrl(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const currentBean = page?.type === "bean" ? page.data : null;
  const currentCafe = page?.type === "cafe" ? page.data : null;
  const crowdTargets = useMemo(() => [
    ...(currentCafe ? [currentCafe] : []),
    ...visibleCafes,
    ...cafes.map(toCustomerCafe),
  ], [currentCafe, visibleCafes, cafes]);
  const crowdStatusVisible = activeTab === "home" || activeTab === "explore" || page?.type === "cafe";
  const crowd = useCrowdReports(crowdTargets, crowdStatusVisible);
  useCrowdPresence(crowdTargets, exploring && Boolean(mapLocation.position) && account?.role === "customer", crowd.crowds);
  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand-button" onClick={() => goTab("home")} aria-label="BEANMAP 홈"><img src="/beanmap-logo.svg" alt="BEANMAP" /></button>
        <button className="cart-top-button" onClick={() => openPage("cart")} aria-label={"장바구니, " + cartCount + "개 상품"}><Icon name="cart" size={20} />{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
      </div>
    </header>

    <div className="desktop-frame">
      <aside className="side-nav" aria-label="주 메뉴"><img className="side-mark" src="/beanmap-mark.svg" alt="" />{navItems.map((item) => <button key={item.id} className={activeTab === item.id && !page ? "active" : ""} onClick={() => goTab(item.id)}><Icon name={item.icon} size={20} /><span>{item.label}</span></button>)}</aside>
      <main id="main-content" className="main-content">
        {page?.type === "cafe" && <CafeDetail cafe={currentCafe} beans={currentCafe.beans || []} account={account} crowd={crowd.crowds[currentCafe.kakaoId || currentCafe.kakaoPlaceId]} crowdLoading={crowd.loadState === "loading"} crowdError={crowd.loadError} onReport={crowd.submitReport} onRequireLogin={() => goTab("my")} favorite={favorites.includes(currentCafe.id)} onBack={closePage} onFavorite={() => toggleFavorite(currentCafe.id, currentCafe)} onOpenBean={(bean) => openPage("bean", beanOpenedFromCafe(bean, currentCafe))} />}
        {page?.type === "bean" && <BeanDetail bean={currentBean} cafes={(currentBean.cafes || []).map((cafe) => toCustomerCafe({ ...cafe, beans: [currentBean] }))} account={account} onRequireLogin={() => goTab("my")} onBack={closePage} onAdd={() => addToCart(currentBean)} onOpenCafe={(cafe) => openPage("cafe", cafe)} />}
        {page?.type === "cart" && <CartPage lines={cartLines} onBack={closePage} onQuantity={changeQuantity} onBrowse={() => goTab("beans")} total={cartTotal} onGoReservations={() => goTab("waiting")} onBooked={(ids) => {
          const bookedIds = new Set(ids.map(String));
          setCart((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !bookedIds.has(String(id)))));
          setCartProducts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !bookedIds.has(String(id)))));
        }} onRequireLogin={() => goTab("my")} />}
        {!page && activeTab === "explore" && <ExplorePage viewportRevision={viewportRevision} center={center} userPosition={mapLocation.position} locationStatus={mapLocation.status} searchCenter={searchCenter} locating={locating} onMyLocation={returnToMyLocation} query={query} setQuery={updateCafeQuery} filter={filter} setFilter={setFilter} viewMode={viewMode} setViewMode={setViewMode} cafes={visibleCafes} selectedCafe={selectedCafe} setSelectedCafe={setSelectedCafe} onOpenCafe={(cafe) => openPage("cafe", cafe)} onOpenBean={(bean) => openPage("bean", bean)} favorites={favorites} onFavorite={toggleFavorite} crowds={crowd.crowds} crowdLoading={crowd.loadState === "loading"} crowdError={crowd.loadError} onReport={crowd.submitReport} onRequireLogin={() => goTab("my")} searchState={locating || (searchText && !registeredForQuery && cafeSearch.status !== "error") ? "loading" : cafeSearch.status} searchError={cafeSearch.error} profileError={registeredForQuery?.error || cafeSearch.profileError} searchConfigured={cafeSearch.configured} onRetrySearch={() => { cafeSearch.retry(); setRegisteredRetry((count) => count + 1); }} onLoadMore={cafeSearch.loadMore} hasMore={cafeSearch.hasMore} onSearchHere={searchThisMap} />}
        {!page && activeTab === "home" && <HomePage cafes={cafes.map(toCustomerCafe)} banners={banners} nearestCafe={nearestOwnerCafe} recommendations={cafeRecommendations} beanRecommendations={beanRecommendations} preferences={preferences} account={account} favorites={favorites} location={foregroundLocation} beans={beans} state={catalogState} error={catalogError} onRetry={() => setCatalogRetry((count) => count + 1)} onRetryLocation={foregroundLocation.retry} onGoExplore={() => goTab("explore")} onGoBeans={() => goTab("beans")} onGoMy={() => goTab("my")} onOpenCafe={(cafe) => openPage("cafe", cafe)} onOpenBean={(bean) => openPage("bean", bean)} />}
        {!page && activeTab === "beans" && <BeansPage beans={visibleBeans} recommendations={visibleBeanRecommendations} query={beanQuery} setQuery={setBeanQuery} productType={productTypeFilter} setProductType={setProductTypeFilter} cart={cart} state={catalogState} error={catalogError} onRetry={() => setCatalogRetry((count) => count + 1)} onOpenBean={(bean) => openPage("bean", bean)} onAdd={addToCart} />}
        {!page && activeTab === "waiting" && <WaitingPage onExplore={() => goTab("explore")} onGoBeans={() => goTab("beans")} onGoMy={() => goTab("my")} />}
        {!page && activeTab === "my" && <MyPage cafes={savedCafeList} favorites={favorites} onOpenCafe={(cafe) => openPage("cafe", cafe)} onGoBeans={() => goTab("beans")} cartCount={cartCount} account={account} accountState={accountState} accountError={accountError} onAccountChange={(user) => { setAccount(user); setAccountError(""); }} preferences={preferences} preferencesState={preferencesState} preferencesError={preferencesError} onPreferencesChange={setPreferences} onRetryPreferences={() => setPreferencesRevision((revision) => revision + 1)} />}
      </main>
    </div>

    {!page && <nav className="bottom-nav" aria-label="하단 메뉴">{navItems.map((item) => <button key={item.id} className={activeTab === item.id ? "active" : ""} onClick={() => goTab(item.id)} aria-current={activeTab === item.id ? "page" : undefined}><Icon name={item.icon} size={21} /><span>{item.label}</span></button>)}</nav>}
    {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
  </div>;
}

function PageHeading({ title, lead, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{action}</div>;
}

function SearchField({ value, onChange, placeholder, label = "검색", id, maxLength }) {
  return <div className="search-field"><Icon name="search" size={20} /><label className="sr-only" htmlFor={id}>{label}</label><input id={id} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /><button type="button" className={value ? "clear-search visible" : "clear-search"} onClick={() => onChange("")} aria-label="검색어 지우기"><Icon name="close" size={16} /></button></div>;
}

function ExplorePage({ viewportRevision, center, userPosition, locationStatus, searchCenter, locating, onMyLocation, query, setQuery, filter, setFilter, viewMode, setViewMode, cafes, selectedCafe, setSelectedCafe, onOpenCafe, onOpenBean, favorites, onFavorite, crowds, crowdLoading, crowdError, onReport, onRequireLogin, searchState, searchError, profileError, searchConfigured, onRetrySearch, onLoadMore, hasMore, onSearchHere }) {
  useEffect(() => {
    if (viewMode === "map" && hasMore && searchState === "success") onLoadMore();
  }, [viewMode, hasMore, searchState, onLoadMore]);

  const selected = cafes.find((item) => item.id === selectedCafe?.id) || cafes[0] || null;
  const selectCafe = (cafe, scrollToResult = false) => {
    setSelectedCafe(cafe);
    if (scrollToResult) {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.requestAnimationFrame(() => document.getElementById("cafe-result-" + cafe.id)?.scrollIntoView({ behavior, block: "center" }));
    }
  };
  const emptyCopy = searchState === "unconfigured"
    ? ["카페 검색을 이용할 수 없어요", "현재 카페 정보를 불러올 수 없습니다."]
    : ["조건에 맞는 카페가 없어요", "지역이나 검색어를 바꿔 다시 찾아보세요."];
  const resultMessage = searchState === "loading" ? "카페 장소를 찾고 있어요…"
    : searchState === "unconfigured" ? "카페 검색을 이용할 수 없어요"
      : searchState === "error" ? "검색을 완료하지 못했어요"
        : `${cafes.length}곳 · 등록 카페 우선`;

  return <section className="explore-page">
    <div className="page-heading explore-heading"><div><h1>카페 찾기</h1><p>동네나 카페 이름으로 검색하세요.</p></div></div>
    <SearchField id="cafe-search" value={query} onChange={setQuery} label="카페나 지역 검색" placeholder="동네 또는 카페 이름" maxLength={120} />
    <div className="explore-controls"><div className="filter-scroll" role="group" aria-label="카페 검색어">{["전체", "로스터리", "디저트", "브런치"].map((item) => <button className={filter === item ? "filter-chip active" : "filter-chip"} key={item} onClick={() => setFilter(item)} aria-pressed={filter === item}>{item}</button>)}</div><div className="view-switch" role="group" aria-label="보기 방식"><button className={viewMode === "map" ? "active" : ""} onClick={() => setViewMode("map")} aria-pressed={viewMode === "map"}><Icon name="map" size={15} />지도</button><button className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")} aria-pressed={viewMode === "list"}>목록</button></div></div>
    <div className="result-summary discovery-location">
      <div><strong>{searchCenter ? "현재 지도 범위" : query.trim() ? `“${query.trim()}” 검색 결과` : locating ? "현재 위치 확인 중…" : userPosition ? "내 위치 주변" : "기본 지도 범위"}</strong>
      <span>{locationStatus === "denied" && !query.trim() && !searchCenter ? "위치 권한을 허용하면 내 위치 주변과 혼잡도를 확인할 수 있어요." : !query.trim() && !searchCenter && !userPosition && !locating ? "지역을 검색하거나 지도에서 내 위치를 확인해 보세요." : "BEANMAP에 등록된 카페를 먼저 보여드려요."}</span></div>
    </div>
    {profileError && <div className="search-error" role="status"><span>{profileError}</span><button type="button" onClick={onRetrySearch}>다시 시도</button></div>}
    {viewMode === "list" ? <>
      <div className="map-preview-wrap"><KakaoMapScene viewportRevision={viewportRevision} cafes={cafes} selectedId={selected?.id} onSelect={(cafe) => selectCafe(cafe, true)} center={center} userPosition={userPosition} onSearchHere={onSearchHere} searchHereLabel="이 위치에서 재검색" onMyLocation={onMyLocation} myLocationLabel="현위치 재검색" locating={locating} onOpenMap={() => setViewMode("map")} /></div>
      <div className="results-heading"><h2>{query.trim() ? "검색한 카페" : "이 근처 카페"}</h2><span>{resultMessage}</span></div>
      {searchState === "error" && <div className="search-error" role="alert"><span>{searchError}</span><button type="button" onClick={onRetrySearch}>다시 검색</button></div>}
      {cafes.length ? <><div className="cafe-list">{cafes.map((cafe) => <CafeCard key={cafe.id} cafe={cafe} bean={cafe.beans?.[0]} crowd={crowds[cafe.kakaoId || cafe.kakaoPlaceId]} crowdLoading={crowdLoading} crowdError={crowdError} onReport={onReport} onRequireLogin={onRequireLogin} onOpen={onOpenCafe} onOpenBean={onOpenBean} isFavorite={favorites.includes(cafe.id)} onFavorite={onFavorite} isSelected={selected?.id === cafe.id} />)}</div>{hasMore && <button className="load-more-button" onClick={onLoadMore} disabled={searchState === "loading"}>{searchState === "loading" ? "불러오는 중…" : "카페 더 보기"}</button>}</>
        : searchState === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />카페 장소를 찾고 있어요…</div>
          : searchState === "error" ? null
            : <EmptyState title={emptyCopy[0]} body={searchState === "empty" ? emptyCopy[1] : emptyCopy[1]} action={searchState === "empty" ? () => { setFilter("전체"); setQuery(""); } : undefined} label="검색 조건 지우기" />}
    </> : <div className="map-results-layout"><KakaoMapScene viewportRevision={viewportRevision} cafes={cafes} selectedId={selected?.id} onSelect={(cafe) => selectCafe(cafe)} expanded center={center} userPosition={userPosition} onSearchHere={onSearchHere} onMyLocation={onMyLocation} locating={locating} /><div className="map-selection-panel">{selected ? <><div className="selection-meta"><span>{selected.category || selected.district}</span><span>{selected.distance ? `거리 ${selected.distance}` : "주변 장소"}</span></div><div className="selection-main"><div><h2>{selected.name}</h2><p>{selected.subtitle}</p></div><button className="small-round-button" onClick={() => onOpenCafe(selected)} aria-label="카페 상세 보기"><Icon name="arrow" size={17} /></button></div><p className="selection-address">{selected.address}</p>{selected.phone && <a className="selection-phone" href={`tel:${selected.phone}`}>{selected.phone}</a>}<CrowdStatus crowd={crowds[selected.kakaoId || selected.kakaoPlaceId]} loading={crowdLoading} error={crowdError} /><CrowdReportControl cafe={selected} onReport={onReport} onRequireLogin={onRequireLogin} /><button className="button-primary full" onClick={() => onOpenCafe(selected)}>카페 정보 보기</button></> : searchState === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />카페 장소를 찾고 있어요…</div> : <EmptyState title={emptyCopy[0]} body={searchState === "error" ? searchError : emptyCopy[1]} action={searchState === "error" ? onRetrySearch : undefined} label="다시 검색" />}</div><div className="map-list-under"><div className="results-heading"><h2>지도에 표시된 카페</h2><span>{resultMessage}</span></div>{cafes.map((cafe) => <div className={"map-list-row" + (selected?.id === cafe.id ? " selected" : "")} key={cafe.id}>
        <button type="button" className="map-list-row-select" onClick={() => selectCafe(cafe)} aria-pressed={selected?.id === cafe.id}>
          <Icon name="pin" size={17} /><span className="map-list-row-copy"><strong>{cafe.name}</strong>{cafe.beanmapCafeId && <small>BEANMAP 등록</small>}<small>{cafe.address}</small>{cafe.phone && <small>{cafe.phone}</small>}</span>
        </button>
        <div className="map-list-row-crowd"><CrowdStatus crowd={crowds[cafe.kakaoId || cafe.kakaoPlaceId]} loading={crowdLoading} error={crowdError} compact /><CrowdReportControl cafe={cafe} onReport={onReport} onRequireLogin={onRequireLogin} compact /></div>
      </div>)}{!cafes.length && searchState !== "loading" && <EmptyState title={emptyCopy[0]} body={searchState === "error" ? searchError : emptyCopy[1]} action={searchState === "error" ? onRetrySearch : undefined} label="다시 검색" />}{searchState === "loading" && <div className="search-progress" role="status"><span className="loading-dot" />카페 장소를 찾고 있어요…</div>}{hasMore && <button className="load-more-button" onClick={onLoadMore} disabled={searchState === "loading"}>{searchState === "loading" ? "불러오는 중…" : "카페 더 보기"}</button>}</div></div>}
    <div className="explore-source">
      <p className="source-note"><Icon name="pin" size={15} />{searchConfigured ? "카페 이름·분류·주소·전화번호는 카카오 장소 정보, 소개·영업시간·메뉴·상품은 카페가 등록해 공개한 정보예요." : "카페 검색을 현재 이용할 수 없어요. BEANMAP에 공개된 카페 정보를 확인해 주세요."}</p>
      <details className="crowd-privacy-note"><summary>위치 기반 혼잡도 안내</summary><p>위치 권한을 허용하면 테이블 수가 등록된 주변 카페의 혼잡도를 추정해요. 테이블 수가 등록되지 않은 카페는 현장 제보만 반영해요. 정확한 좌표는 기기에서 카페와 대조하며 저장하지 않고, 카페 ID와 위치 정확도만 전송해요. 위치 신호는 서버에서 최대 90초 동안 처리해요.</p></details>
    </div>
  </section>;
}

function EmptyState({ title, body, action, label }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name="search" size={24} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="button-secondary" onClick={action}>{label}</button>}</div>;
}

function NearbyLoadingCard({ title, detail }) {
  return <div className="nearby-loading-card" role="status">
    <span className="loading-dot" aria-hidden="true" />
    <div><strong>{title}</strong><p>{detail}</p></div>
  </div>;
}

function HomeLocationPanel({ location, onRetry }) {
  const messages = {
    idle: ["위치 권한이 필요해요", "주변 카페를 보려면 현재 위치를 확인해 주세요."],
    requesting: ["현재 위치를 확인하고 있어요", "확인 후 가까운 카페를 보여드려요."],
    ready: ["현재 위치를 확인했어요", "가까운 BEANMAP 공개 카페를 보여드려요."],
    paused: ["위치 확인을 멈췄어요", "화면을 다시 열면 확인을 이어갈게요."],
  };
  const failed = ["denied", "unavailable", "unsupported", "insecure"].includes(location.status);
  const [title, detail] = messages[location.status] || ["현재 위치를 확인해 주세요", "주변 카페를 찾으려면 위치 권한이 필요해요."];
  const failedTitle = location.status === "denied" ? "위치 권한을 확인해 주세요" : "현재 위치를 확인하지 못했어요";
  const canRetry = ["denied", "unavailable", "ready"].includes(location.status);

  return <div className={`home-location-panel${failed ? " failed" : ""}`} role="group" aria-label="현재 위치 확인">
    <span className="home-location-icon"><Icon name="pin" size={21} /></span>
    <div className="home-location-copy">
      <strong aria-live="polite" aria-atomic="true">{failed ? failedTitle : title}</strong>
      <p>{failed ? location.error : detail}</p>
    </div>
    {canRetry && <button type="button" className="home-location-retry" onClick={onRetry}>{location.status === "ready" ? "위치 새로고침" : "다시 확인"}</button>}
    <details className="home-location-privacy"><summary>위치 정보 안내</summary><p>위치는 이 기기에서 거리 계산에만 사용하고 저장하거나 서버로 보내지 않아요. 화면을 벗어나면 확인을 멈춰요.</p></details>
  </div>;
}

function HomePage({ cafes, banners, nearestCafe, recommendations, beanRecommendations, preferences, account, favorites, location, beans, state, error, onRetry, onRetryLocation, onGoExplore, onGoBeans, onGoMy, onOpenCafe, onOpenBean }) {
  const featuredBean = beanRecommendations[0] || beans[0];
  const hasLocatedCafe = cafes.some((cafe) => cafeCoordinates(cafe) !== null);
  const locationFailed = ["denied", "unavailable", "unsupported", "insecure"].includes(location.status);
  const hasSelectedPreferences = Boolean(preferences.coffeeTastes?.length || preferences.cafeAtmospheres?.length);
  const hasRecommendationSources = favorites.length > 0 || hasSelectedPreferences;

  return <section className="home-page">
    <div className="home-section-head"><div><h1>내 주변 카페</h1><p>BEANMAP에 공개된 카페를 가까운 순으로 보여드려요.</p></div><button className="text-action" onClick={onGoExplore}>카페 찾기<Icon name="arrow" size={15} /></button></div>
    {banners?.length > 0 && <section className="home-banner-ads" aria-label="카페 배너 광고">{banners.slice(0, 2).map((banner) => <button type="button" className="home-banner-card" key={banner.id} onClick={() => onOpenCafe(toCustomerCafe(banner.cafe))}>
      <span className="home-banner-image"><img src={resourceUrl(banner.imageUrl)} alt="" loading="lazy" /></span>
      <span className="home-banner-copy"><span className="home-banner-ad-label">광고</span><strong>{banner.cafe?.name || banner.cafeName}</strong><small>{banner.cafe?.address || banner.cafeAddress || "카페 자세히 보기"}</small></span>
      <Icon name="arrow" size={18} />
    </button>)}</section>}
    {state === "loading" ? <NearbyLoadingCard title="공개된 카페 정보를 불러오고 있어요" detail="승인된 점주 등록 카페를 확인하고 있어요." />
      : state === "error" ? <div className="search-error" role="alert"><span>{error}</span><button type="button" onClick={onRetry}>다시 불러오기</button></div>
        : <>
          {hasLocatedCafe && <HomeLocationPanel location={location} onRetry={onRetryLocation} />}
          {location.status === "ready" && nearestCafe
            ? <button className="featured-cafe" onClick={() => onOpenCafe(nearestCafe.cafe)} aria-label={`${nearestCafe.cafe.name}, 약 ${formatCafeDistance(nearestCafe.distanceMeters)} 거리, 카페 상세 보기`}>
              <span className="featured-place-art"><Icon name="pin" size={29} /><small>{nearestCafe.cafe.category}</small></span>
              <div>
                <div className="featured-cafe-meta"><span className="district-label">점주 등록 카페</span><span className="nearby-distance">약 {formatCafeDistance(nearestCafe.distanceMeters)}</span></div>
                <h3>{nearestCafe.cafe.name}</h3>
                <p>{nearestCafe.cafe.address}</p>
                <span className="featured-link">카페 자세히 보기<Icon name="arrow" size={15} /></span>
              </div>
            </button>
            : !hasLocatedCafe && cafes.length > 0
              ? <EmptyState title="주변 카페를 찾을 수 없어요" body="공개된 카페에 위치 정보가 등록되면 가까운 순으로 보여드려요." action={onGoExplore} label="카페 둘러보기" />
            : location.status === "ready" && nearestCafe === null && cafes.length > 0
              ? <EmptyState title="주변 카페를 찾을 수 없어요" body="공개된 카페에 위치 정보가 등록되면 가까운 순으로 보여드려요." action={onGoExplore} label="카페 둘러보기" />
              : locationFailed && hasLocatedCafe
                ? null
                : cafes.length === 0
                  ? <EmptyState title="공개된 카페가 없어요" body="카페가 공개되면 이곳에서 확인할 수 있어요." action={onGoExplore} label="카페 찾아보기" />
                  : <NearbyLoadingCard title="가까운 카페를 찾고 있어요" detail="위치 확인이 끝나면 점주가 공개한 카페를 보여드려요." />}
        </>}
    <section className="recommendation-section" aria-labelledby="recommendation-heading">
      <div className="home-section-head"><div><h2 id="recommendation-heading">{hasSelectedPreferences ? "내 취향에 맞는 카페" : "찜한 취향에 가까운 카페"}</h2><p>{hasSelectedPreferences ? "고른 커피 향미와 공간 분위기를 카페가 공개한 정보와 비교해요." : "찜한 카페의 분위기와 원두 향미를 공개된 정보와 비교해요."}</p></div><button className="text-action" onClick={onGoExplore}>카페 찾기<Icon name="arrow" size={15} /></button></div>
      {!hasRecommendationSources
        ? <div className="recommendation-empty"><span>{account?.role === "customer" ? "커피와 카페 분위기를 선택하면 취향에 맞는 곳을 찾아드려요." : account ? "일반 회원으로 로그인하면 취향 추천을 받을 수 있어요." : "로그인 후 커피와 카페 분위기를 고르면 취향에 맞는 곳을 찾아드려요."}</span><button type="button" onClick={onGoMy}>{account?.role === "customer" ? "취향 설정" : account ? "회원 로그인" : "로그인하기"}</button></div>
        : recommendations.length
            ? <div className="recommendation-list">{recommendations.map((cafe) => <button className="recommendation-row" key={cafe.id} onClick={() => onOpenCafe(toCustomerCafe(cafe))}>
              <span className="recommendation-photo">{cafe.images?.[0] ? <img src={resourceUrl(cafe.images[0].url)} alt="" loading="lazy" /> : <KakaoPlaceMap cafe={toCustomerCafe(cafe)} />}</span>
              <span className="recommendation-copy"><strong>{cafe.name}</strong><small>{cafe.address || cafe.roadAddress}</small><span className="recommendation-reasons">{cafe.atmosphereMatches?.length > 0 && <span>분위기 {cafe.atmosphereMatches[0]}</span>}{cafe.tasteMatches?.length > 0 && <span>향미 {cafe.tasteMatches.slice(0, 2).join(" · ")}</span>}</span></span>
              <span className="recommendation-distance">{Number.isFinite(cafe.distanceMeters) ? `약 ${formatCafeDistance(cafe.distanceMeters)}` : "취향 일치"}</span>
            </button>)}</div>
            : <p className="recommendation-empty">{hasSelectedPreferences ? "선택한 취향과 맞는 카페 정보를 아직 찾지 못했어요. 카페가 분위기와 원두 정보를 공개하면 추천에 반영돼요." : "찜한 카페와 비슷한 분위기나 커피 향미를 가진 카페를 찾지 못했어요. 카페를 더 찜하면 추천이 구체적으로 바뀌어요."}</p>}
    </section>
    <div className="home-section-head beans-head"><div><h2>{beanRecommendations.length ? "내 취향에 맞는 원두" : "카페에서 만난 커피"}</h2><p>{beanRecommendations.length ? "선택한 커피 취향과 향미 정보가 맞는 원두예요." : "카페가 공개한 원두와 콜드브루를 확인하세요."}</p></div><button className="text-action" onClick={onGoBeans}>마켓 보기<Icon name="arrow" size={15} /></button></div>
    {state === "success" && featuredBean ? <div className="featured-bean-line"><button className="featured-bean-photo" onClick={() => onOpenBean(featuredBean)} aria-label={featuredBean.name + " 상세 보기"}>{featuredBean.image ? <img src={featuredBean.image} alt="" /> : <Icon name="bean" size={30} />}</button><div><span className="product-kind">{productKind(featuredBean)}</span><h3><button className="text-link" onClick={() => onOpenBean(featuredBean)}>{featuredBean.name}</button></h3><span className="bean-roaster">{featuredBean.roaster || "로스터리 정보 없음"}</span><p>{featuredBean.flavor || featuredBean.notes || featuredBean.description || "상품 정보 없음"}</p><button className="text-action" onClick={() => onOpenBean(featuredBean)}>상품 자세히 보기<Icon name="arrow" size={15} /></button></div></div>
      : state === "success" && <p className="muted-copy">공개된 원두가 없어요.</p>}
  </section>;
}

function BeansPage({ beans, recommendations, query, setQuery, productType, setProductType, cart, state, error, onRetry, onOpenBean, onAdd }) {
  return <section className="beans-page"><PageHeading title="커피 마켓" lead="BEANMAP에 공개된 원두와 콜드브루 원액을 확인하세요." action={<button className="market-sort" onClick={() => { setQuery(""); setProductType("all"); }}><Icon name="filter" size={17} />전체 보기</button>} />
    <SearchField id="bean-search" value={query} onChange={setQuery} label="상품 검색" placeholder="상품, 로스터리, 향미 검색" />
    <div className="product-filter" role="group" aria-label="상품 종류">
      {[{ id: "all", label: "전체" }, { id: "beans", label: "원두" }, { id: "cold_brew", label: "콜드브루 원액" }].map((option) => <button key={option.id} type="button" className={productType === option.id ? "selected" : ""} aria-pressed={productType === option.id} onClick={() => setProductType(option.id)}>{option.label}</button>)}
    </div>
    {state === "success" && !query && recommendations.length > 0 && <section className="bean-recommendation-section" aria-labelledby="bean-recommendation-heading"><div className="results-heading"><h2 id="bean-recommendation-heading">내 취향에 맞는 원두</h2><span>{recommendations.length}종</span></div><div className="bean-grid">{recommendations.map((bean) => <BeanCard key={bean.id} bean={bean} inCart={Boolean(cart[bean.id])} onOpen={onOpenBean} onAdd={onAdd} />)}</div></section>}
    <div className="results-heading"><h2>{query ? "검색 결과" : "등록된 상품"}</h2><span>{beans.length}종</span></div>
    {state === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />상품 정보를 불러오고 있어요…</div>
      : state === "error" ? <div className="search-error" role="alert"><span>{error}</span><button type="button" onClick={onRetry}>다시 불러오기</button></div>
        : beans.length ? <div className="bean-grid">{beans.map((bean) => <BeanCard key={bean.id} bean={bean} inCart={Boolean(cart[bean.id])} onOpen={onOpenBean} onAdd={onAdd} />)}</div>
          : <EmptyState title={query ? "검색 결과가 없어요" : productType !== "all" ? "이 종류의 상품이 없어요" : "공개된 상품이 없어요"} body={query ? "상품명, 로스터리, 설명과 향미를 다시 살펴보세요." : "카페가 원두나 콜드브루 원액을 공개하면 이곳에서 확인할 수 있어요."} action={query || productType !== "all" ? () => { setQuery(""); setProductType("all"); } : undefined} label="전체 상품 보기" />}
    <p className="content-disclaimer">상품과 가격은 점주가 공개한 정보예요. 장바구니에서 매장 수령 예약을 요청할 수 있어요.</p>
  </section>;
}

const reservationStatusLabels = {
  requested: "카페 확인 대기", accepted: "예약 확정", declined: "예약 거절", ready: "수령 준비 완료",
  completed: "수령 완료", cancelled: "취소됨",
};

function ReservationRow({ reservation, onCancel, busy }) {
  return <article className="customer-reservation-row">
    <div className="customer-reservation-heading"><div><strong>{reservation.cafeName}</strong><small>{new Date(reservation.pickupAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" })}</small></div><span className={`reservation-status reservation-status-${reservation.status}`}>{reservationStatusLabels[reservation.status] || "상태 확인"}</span></div>
    <div className="customer-reservation-items">{reservation.items.map((item) => <span key={item.id}>{item.productName || item.name} · {item.quantity}개</span>)}</div>
    <div className="customer-reservation-foot"><span>합계 {formatPrice(reservation.total)}</span><span>선결제 미연동</span></div>
    {reservation.status === "requested" || reservation.status === "accepted" ? <button type="button" className="reservation-cancel" onClick={() => onCancel(reservation.id)} disabled={busy}>예약 취소</button> : null}
  </article>;
}

function WaitingPage({ onExplore, onGoBeans, onGoMy }) {
  const [accountState, setAccountState] = useState("loading");
  const [reservations, setReservations] = useState([]);
  const [error, setError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setAccountState("loading");
    setError("");
    setCancelError("");
    async function loadReservations() {
      try {
        const { user } = await apiRequest("/auth/me");
        if (cancelled) return;
        if (!user) {
          setReservations([]);
          setAccountState("guest");
          return;
        }
        if (user.role !== "customer") {
          setReservations([]);
          setAccountState("not-customer");
          return;
        }
        const response = await apiRequest("/my/reservations");
        if (!cancelled) {
          setReservations(response.reservations || []);
          setAccountState("ready");
        }
      } catch (requestError) {
        if (!cancelled) {
          setReservations([]);
          setError(requestError.message);
          setAccountState("error");
        }
      }
    }
    loadReservations();
    return () => { cancelled = true; };
  }, [revision]);

  async function cancelReservation(id) {
    setBusyId(id);
    setCancelError("");
    try {
      await apiRequest(`/my/reservations/${id}`, { method: "PATCH", body: { status: "cancelled" } });
      setRevision((current) => current + 1);
    } catch (requestError) { setCancelError(requestError.message); }
    finally { setBusyId(""); }
  }

  return <section className="waiting-page"><PageHeading title="예약 · 대기" lead="카페 상품을 현장 수령으로 예약하고 진행 상태를 확인해요." />
    <div className="wait-intro"><span className="wait-icon"><Icon name="clock" size={25} /></span><h2>카페에서 만나 받아 가세요</h2><p>원두와 콜드브루 원액은 장바구니에서 카페와 방문 시간을 골라 예약할 수 있어요. 선결제는 결제사 연동 후 제공됩니다.</p><button type="button" className="button-secondary" onClick={onGoBeans}>상품 둘러보기<Icon name="arrow" size={16} /></button></div>
    {accountState === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />내 예약을 불러오고 있어요…</div>
      : accountState === "guest" ? <div className="reservation-login-prompt"><strong>로그인하면 예약할 수 있어요.</strong><p>일반 회원 계정으로 로그인한 뒤 예약을 요청해 주세요.</p><button type="button" className="button-secondary" onClick={onGoMy}>마이페이지에서 로그인</button></div>
        : accountState === "not-customer" ? <div className="reservation-login-prompt"><strong>일반 회원 계정에서 예약 내역을 확인할 수 있어요.</strong><p>현재 계정에는 고객 예약 메뉴가 제공되지 않습니다.</p><button type="button" className="button-secondary" onClick={onGoMy}>마이페이지에서 계정 확인</button></div>
          : accountState === "error" ? <div className="search-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRevision((current) => current + 1)}>다시 불러오기</button></div>
            : <>{cancelError && <p className="reservation-error" role="alert">{cancelError}</p>}{reservations.length ? <section className="customer-reservations"><div className="results-heading"><h2>내 예약</h2><span>{reservations.length}건</span></div><div className="customer-reservation-list">{reservations.map((reservation) => <ReservationRow key={reservation.id} reservation={reservation} onCancel={cancelReservation} busy={busyId === reservation.id} />)}</div></section>
              : <EmptyState title="예약 내역이 없어요" body="공개된 상품을 담고 카페와 방문 시간을 정해 보세요." action={onExplore} label="카페 찾아보기" />}</>}
  </section>;
}

function PreferenceChoiceGroup({ label, help, options, selected, onToggle }) {
  return <fieldset className="preference-choice-group">
    <legend>{label}<small>최대 3개</small></legend>
    <p>{help}</p>
    <div className="preference-chip-list">{options.map((option) => {
      const isSelected = selected.includes(option.id);
      return <button key={option.id} type="button" className={isSelected ? "selected" : ""} aria-pressed={isSelected} disabled={!isSelected && selected.length >= 3} onClick={() => onToggle(option.id)}>{option.label}</button>;
    })}</div>
  </fieldset>;
}

function MyPage({ cafes, favorites, onOpenCafe, onGoBeans, cartCount, account, accountState, accountError, onAccountChange, preferences, preferencesState, preferencesError, onPreferencesChange, onRetryPreferences }) {
  const saved = cafes.filter((cafe) => favorites.includes(cafe.id));
  const [accountMode, setAccountMode] = useState("login");
  const [accountName, setAccountName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountActionError, setAccountActionError] = useState("");
  const [preferenceDraft, setPreferenceDraft] = useState({ coffeeTastes: [], cafeAtmospheres: [] });
  const [preferencesEditing, setPreferencesEditing] = useState(false);
  const [preferencesBusy, setPreferencesBusy] = useState(false);
  const [preferencesSaveError, setPreferencesSaveError] = useState("");

  useEffect(() => {
    if (preferencesState !== "ready") return;
    setPreferenceDraft({
      coffeeTastes: preferences.coffeeTastes || [],
      cafeAtmospheres: preferences.cafeAtmospheres || [],
    });
    setPreferencesEditing(!preferences.completed);
  }, [preferences, preferencesState]);

  async function submitAccount(event) {
    event.preventDefault();
    if (accountMode === "register") {
      const passwordError = customerPasswordError(accountPassword);
      if (passwordError) {
        setAccountActionError(passwordError);
        return;
      }
    }
    setAccountBusy(true);
    setAccountActionError("");
    try {
      const endpoint = accountMode === "register" ? "/auth/register" : "/auth/login";
      const body = accountMode === "register"
        ? { name: accountName, email: accountEmail, password: accountPassword }
        : { email: accountEmail, password: accountPassword };
      const { user } = await apiRequest(endpoint, { method: "POST", body });
      onAccountChange(user);
      setAccountPassword("");
    } catch (error) {
      setAccountActionError(error.message);
    } finally {
      setAccountBusy(false);
    }
  }

  async function logoutAccount() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
      onAccountChange(null);
      setAccountActionError("");
    } catch (error) {
      setAccountActionError(error.message);
    }
  }

  function togglePreference(group, id) {
    setPreferenceDraft((current) => {
      const selected = current[group];
      if (selected.includes(id)) return { ...current, [group]: selected.filter((value) => value !== id) };
      if (selected.length >= 3) return current;
      return { ...current, [group]: [...selected, id] };
    });
  }

  async function savePreferences({ skip = false } = {}) {
    setPreferencesBusy(true);
    setPreferencesSaveError("");
    const selected = skip ? { coffeeTastes: [], cafeAtmospheres: [] } : preferenceDraft;
    try {
      const { preferences: savedPreferences } = await apiRequest("/my/preferences", {
        method: "PATCH",
        body: { ...selected, completed: true },
      });
      onPreferencesChange(savedPreferences);
      setPreferencesEditing(false);
    } catch (error) {
      setPreferencesSaveError(error.message);
    } finally {
      setPreferencesBusy(false);
    }
  }

  function cancelPreferenceEdit() {
    setPreferenceDraft({
      coffeeTastes: preferences.coffeeTastes || [],
      cafeAtmospheres: preferences.cafeAtmospheres || [],
    });
    setPreferencesEditing(false);
    setPreferencesSaveError("");
  }

  const tasteLabels = new Map(coffeeTasteOptions.map((option) => [option.id, option.label]));
  const atmosphereLabels = new Map(cafeAtmosphereOptions.map((option) => [option.id, option.label]));
  const accountRoleLabel = account?.role === "owner" ? "카페 점주" : account?.role === "admin" ? "플랫폼 관리자" : "일반 회원";
  const hasPreferenceSelection = preferenceDraft.coffeeTastes.length > 0 || preferenceDraft.cafeAtmospheres.length > 0;

  return <section className="my-page"><PageHeading title="마이페이지" lead="회원 정보와 찜한 카페를 확인하세요." />
    {accountState === "loading" ? <div className="profile-card"><div className="profile-avatar"><Icon name="user" size={25} /></div><div><h2>회원 정보를 확인하고 있어요</h2><p>잠시만 기다려 주세요.</p></div></div>
      : account ? <div className="profile-card my-account-card"><div className="profile-avatar"><Icon name="user" size={25} /></div><div className="my-account-identity"><h2>{account.name}</h2><p className="my-account-email">{account.email}</p><small className="my-account-role">{accountRoleLabel}</small></div><button className="my-account-logout" onClick={logoutAccount}>로그아웃</button></div>
        : <div className="my-account-panel"><div className="my-account-heading"><div><h2>BEANMAP 회원</h2><p>로그인하면 카페 혼잡도를 제보하고 취향 맞춤 추천을 받을 수 있어요.</p></div><div className="my-account-toggle"><button type="button" className={accountMode === "login" ? "active" : ""} onClick={() => { setAccountMode("login"); setAccountActionError(""); }}>로그인</button><button type="button" className={accountMode === "register" ? "active" : ""} onClick={() => { setAccountMode("register"); setAccountActionError(""); }}>회원가입</button></div></div>
          {(accountActionError || accountError) && <p className="my-account-error" role="alert">{accountActionError || accountError}</p>}
          <form className={`my-account-form${accountMode === "register" ? " is-registering" : ""}`} onSubmit={submitAccount}>
            {accountMode === "register" && <label className="my-account-field"><span>이름</span><input value={accountName} onChange={(event) => setAccountName(event.target.value)} autoComplete="name" placeholder="이름을 입력해 주세요" required /></label>}
            <label className="my-account-field"><span>이메일</span><input type="email" value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} autoComplete="email" placeholder="name@example.com" required /></label>
            <label className="my-account-field"><span>비밀번호</span><input type="password" value={accountPassword} onChange={(event) => { setAccountPassword(event.target.value); setAccountActionError(""); }} autoComplete={accountMode === "register" ? "new-password" : "current-password"} maxLength={accountMode === "register" ? 12 : undefined} placeholder={accountMode === "register" ? "8~12자 입력" : "비밀번호를 입력해 주세요"} required />{accountMode === "register" && <small>영문·숫자·특수문자를 각각 1개 이상 포함해 주세요.</small>}</label>
            <button className="button-primary" disabled={accountBusy}>{accountBusy ? "처리 중…" : accountMode === "register" ? "일반 회원으로 가입" : "로그인"}</button>
          </form>
          <section className="my-account-social" aria-label="간편 로그인">
            <div className="my-account-social-heading"><strong>간편 로그인</strong><span>지원 준비 중</span></div>
            <div className="my-account-social-options">
              {futureSocialLoginProviders.map((provider) => <button type="button" className="my-account-social-button" data-provider={provider.id} key={provider.id} disabled>
                <span>{provider.label}</span><small>준비 중</small>
              </button>)}
            </div>
            <p className="my-account-social-note">카카오·네이버 계정 연결은 준비 중이에요.</p>
          </section>
        </div>}
    {account?.role === "customer" && <section className="customer-preferences" aria-labelledby="preferences-heading">
      <div className="customer-preferences-heading"><div><h2 id="preferences-heading">{preferences.completed ? "내 커피 취향" : "내 취향을 알려주세요"}</h2><p>선택한 향미와 공간 분위기를 카페·원두의 공개 정보와 비교해 추천해요.</p></div></div>
      {preferencesState === "loading" ? <p className="preference-status" role="status">저장한 취향을 불러오고 있어요…</p>
        : preferencesState === "ready" && preferencesEditing ? <form className="preferences-form" onSubmit={(event) => { event.preventDefault(); savePreferences(); }}>
          <PreferenceChoiceGroup label="좋아하는 커피 맛" help="향미가 소개된 원두 추천에 반영돼요." options={coffeeTasteOptions} selected={preferenceDraft.coffeeTastes} onToggle={(id) => togglePreference("coffeeTastes", id)} />
          <PreferenceChoiceGroup label="찾고 싶은 카페 분위기" help="카페가 등록한 분위기 정보와 비교해요." options={cafeAtmosphereOptions} selected={preferenceDraft.cafeAtmospheres} onToggle={(id) => togglePreference("cafeAtmospheres", id)} />
          {!hasPreferenceSelection && <p className="preference-selection-hint">하나 이상 고르면 맞춤 추천을 시작해요.</p>}
          {preferencesError && <p className="preference-error" role="alert">{preferencesError}<button type="button" onClick={onRetryPreferences}>다시 불러오기</button></p>}
          {preferencesSaveError && <p className="preference-error" role="alert">{preferencesSaveError}</p>}
          <div className="preferences-actions"><button type="submit" className="button-primary" disabled={preferencesBusy || !hasPreferenceSelection}>{preferencesBusy ? "저장 중…" : "취향 저장"}</button>{!preferences.completed ? <button type="button" className="button-secondary" onClick={() => savePreferences({ skip: true })} disabled={preferencesBusy}>나중에</button> : <button type="button" className="button-secondary" onClick={cancelPreferenceEdit} disabled={preferencesBusy}>취소</button>}</div>
        </form>
          : preferencesState === "error" ? <div className="preference-error" role="alert"><span>{preferencesError || "취향 정보를 불러오지 못했어요."}</span><button type="button" onClick={onRetryPreferences}>다시 불러오기</button></div>
            : preferencesState === "ready" ? <div className="preferences-summary">
              <div><strong>커피 맛</strong><span>{preferences.coffeeTastes.length ? preferences.coffeeTastes.map((id) => tasteLabels.get(id)).filter(Boolean).map((label) => <span className="preference-summary-chip" key={label}>{label}</span>) : <small>아직 선택하지 않았어요</small>}</span></div>
              <div><strong>카페 분위기</strong><span>{preferences.cafeAtmospheres.length ? preferences.cafeAtmospheres.map((id) => atmosphereLabels.get(id)).filter(Boolean).map((label) => <span className="preference-summary-chip" key={label}>{label}</span>) : <small>아직 선택하지 않았어요</small>}</span></div>
              <button type="button" className="button-secondary" onClick={() => { setPreferencesEditing(true); setPreferencesSaveError(""); }}>취향 수정</button>
            </div> : null}
    </section>}
    <a className="owner-entry-link" href="/owner"><span><Icon name="coffee" size={19} /><span><strong>카페 사장님이신가요?</strong><small>점주 페이지에서 카페와 원두를 관리해요.</small></span></span><Icon name="chevron" size={17} /></a>
    <div className="my-menu-list"><button onClick={onGoBeans}><span className="my-menu-icon"><Icon name="cart" size={18} /></span><span><strong>장바구니</strong><small>{cartCount ? `${cartCount}개 담김` : "담은 원두가 없어요"}</small></span><Icon name="chevron" size={17} /></button></div>
    <div className="results-heading saved-heading"><h2>찜한 카페</h2><span>{saved.length}곳</span></div>
    {saved.length ? <div className="saved-list">{saved.map((cafe) => <button className="saved-row" key={cafe.id} onClick={() => onOpenCafe(cafe)}><span className="saved-place-art"><KakaoPlaceMap cafe={cafe} /></span><span><strong>{cafe.name}</strong><small>{cafe.roadAddress || cafe.address || "주소 정보 없음"}</small></span><Icon name="chevron" size={17} /></button>)}</div> : <EmptyState title="찜한 카페가 없어요" body="마음에 드는 카페를 하트로 저장하면 이곳에서 볼 수 있어요." />}
    <p className="content-disclaimer">찜 목록은 이 브라우저에 저장돼요.</p>
  </section>;
}

function BackHeading({ label, onBack, right }) {
  return <div className="back-heading"><button className="back-button" onClick={onBack}><Icon name="back" size={19} />뒤로</button><span>{label}</span>{right || <span className="back-spacer" />}</div>;
}

function ReviewSection({ targetType, targetId, targetName, title, account, onRequireLogin }) {
  const textareaId = useId();
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [reviewData, setReviewData] = useState({ summary: { count: 0, average: 0 }, reviews: [], myReview: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const isCustomer = account?.role === "customer";

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ targetType, targetId: String(targetId), targetName: targetName || "" });
    setLoading(true);
    setError("");
    apiRequest("/reviews?" + params.toString()).then((response) => {
      if (cancelled) return;
      const data = {
        summary: response.summary || { count: 0, average: 0 },
        reviews: response.reviews || [],
        myReview: response.myReview || null,
      };
      setReviewData(data);
      setRating(data.myReview?.rating || 5);
      setContent(data.myReview?.content || "");
    }).catch((requestError) => {
      if (!cancelled) setError(requestError.message);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [targetType, targetId, targetName, account?.id, account?.role, revision]);

  async function submit(event) {
    event.preventDefault();
    if (!isCustomer) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/reviews", {
        method: "POST",
        body: { targetType, targetId: String(targetId), targetName, rating, content },
      });
      setNotice(reviewData.myReview ? "리뷰를 수정했어요." : "리뷰를 등록했어요.");
      setRevision((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="customer-review-section" aria-label={title}>
    <div className="detail-section-head"><div><h2>{title}</h2><p>별점과 이용 경험을 남겨 주세요.</p></div></div>
    <div className="customer-review-summary">
      <strong>{reviewData.summary.count ? Number(reviewData.summary.average).toFixed(1) : "—"}</strong>
      <span className="customer-review-summary-stars" aria-label={`평균 ${reviewData.summary.average}점`}>
        {"★".repeat(Math.round(Number(reviewData.summary.average || 0)))}{"☆".repeat(5 - Math.round(Number(reviewData.summary.average || 0)))}
      </span>
      <small>{reviewData.summary.count}개 리뷰</small>
    </div>
    {isCustomer ? <form className="customer-review-form" onSubmit={submit}>
      <fieldset className="customer-review-rating">
        <legend>별점 선택</legend>
        <div role="radiogroup" aria-label="별점 선택">{[1, 2, 3, 4, 5].map((score) => <button type="button" role="radio" aria-checked={rating === score} aria-label={score + "점"} key={score} onClick={() => setRating(score)}>{score <= rating ? "★" : "☆"}</button>)}</div>
        <span>{rating}점</span>
      </fieldset>
      <label className="customer-review-content" htmlFor={textareaId}>
        <span>리뷰 내용</span>
        <textarea id={textareaId} value={content} onChange={(event) => setContent(event.target.value)} minLength={5} maxLength={1000} rows={4} required placeholder="어떤 점이 좋았는지 경험을 나눠 주세요." />
        <small>{content.length}/1000자 · 5자 이상</small>
      </label>
      {error && <p className="customer-review-error" role="alert">{error}</p>}
      {notice && <p className="customer-review-notice" role="status">{notice}</p>}
      <button className="button-primary customer-review-submit" type="submit" disabled={saving || loading || content.trim().length < 5}>{saving ? "저장 중…" : reviewData.myReview ? "리뷰 수정" : "리뷰 등록"}</button>
      <small className="customer-review-edit-hint">리뷰는 공개되며, 대상별로 한 번 작성한 뒤 수정할 수 있어요.</small>
    </form> : <div className="customer-review-login"><p>일반 회원으로 로그인하면 리뷰를 남길 수 있어요.</p><button type="button" className="button-secondary" onClick={onRequireLogin}>로그인하기</button></div>}
    {!isCustomer && error && <p className="customer-review-error" role="alert">{error}</p>}
    <div className="customer-review-list" aria-live="polite">
      {loading ? <p className="customer-review-state">리뷰를 불러오고 있어요…</p>
        : error ? <button type="button" className="customer-review-retry" onClick={() => setRevision((value) => value + 1)}>리뷰 다시 불러오기</button>
          : reviewData.reviews.length ? reviewData.reviews.map((review) => <article className="customer-review-item" key={review.id}>
            <div className="customer-review-item-head"><strong>{review.reviewerName}</strong><span className="customer-review-item-stars" aria-label={review.rating + "점"}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span><time>{new Date(review.updatedAt || review.createdAt).toLocaleDateString("ko-KR")}</time></div>
            <p>{review.content}</p>
          </article>) : <p className="customer-review-state">아직 리뷰가 없어요. 첫 리뷰를 남겨 주세요.</p>}
    </div>
  </section>;
}

function CafeDetail({ cafe, beans, account, crowd, crowdLoading, crowdError, onReport, onRequireLogin, favorite, onBack, onFavorite, onOpenBean }) {
  const profile = cafe.beanmapProfile || null;
  const ownerTags = profile?.tags || cafe.tags || [];
  const atmosphereTags = profile?.atmosphereTags || cafe.atmosphereTags || [];
  const profileImages = profile?.images || cafe.images || [];
  const menus = cafe.menus || profile?.menus || [];
  const menuReviewSelectId = useId();
  const [selectedMenuReviewId, setSelectedMenuReviewId] = useState("");
  const selectedMenuReview = menus.find((menu) => String(menu.id) === selectedMenuReviewId) || null;
  const address = cafe.roadAddress || cafe.address || "주소를 확인할 수 없어요.";
  return <section className="detail-page cafe-detail"><BackHeading label="카페 정보" onBack={onBack} right={<button className={"icon-button" + (favorite ? " selected" : "")} onClick={onFavorite} aria-label={favorite ? "찜 해제" : "카페 찜하기"}><Icon name="heart" size={19} /></button>} />
    <div className="detail-hero live-place-hero"><KakaoPlaceMap cafe={cafe} /></div>
    <div className="detail-overview"><span className="district-label">{cafe.kakaoCategory || cafe.category || "카페"}</span><h1>{cafe.name}</h1><p>{profile?.description || "카페 소개 정보가 없어요."}</p>{ownerTags.length > 0 && <div className="detail-tags">{ownerTags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>}</div>
    {profileImages.length > 0 && <section className="cafe-gallery" aria-label={`${cafe.name} 사진`}>
      {profileImages.map((image) => <img key={image.position} src={resourceUrl(image.url)} alt={`${cafe.name} 공간 사진`} loading="lazy" />)}
    </section>}
    {atmosphereTags.length > 0 && <div className="cafe-atmosphere"><span>카페 분위기</span><div className="detail-tags">{atmosphereTags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div></div>}
    <section className="crowd-detail-section"><div className="detail-section-head"><div><h2>지금 혼잡도</h2><p>최근 현장 제보를 표시해요. 테이블 수가 등록된 카페는 위치 기반 추정도 제공해요.</p></div></div><CrowdStatus crowd={crowd} loading={crowdLoading} error={crowdError} /><CrowdReportControl cafe={cafe} onReport={onReport} onRequireLogin={onRequireLogin} /></section>
    <div className="detail-facts"><div><span>카테고리</span><strong>{cafe.kakaoCategory || cafe.category || "카페"}</strong><small>카카오 장소 정보</small></div>{cafe.roadAddress && <div><span>도로명 주소</span><strong>{cafe.roadAddress}</strong><small>카카오 장소 정보</small></div>}{(!cafe.roadAddress || (cafe.address && cafe.address !== cafe.roadAddress)) && <div><span>{cafe.roadAddress ? "지번 주소" : "주소"}</span><strong>{cafe.address || address}</strong><small>카카오 장소 정보</small></div>}<div><span>전화번호</span><strong>{cafe.phone || "전화번호 정보 없음"}</strong><small>{cafe.phone ? "카카오 장소 정보" : ""}</small></div><div><span>영업 시간</span><strong>{displayHours(profile?.openingHours)}</strong><small>{profile ? "카페 공개 정보 · 방문 전 매장에 확인해 주세요." : "영업시간 정보 없음"}</small></div></div>
    {(menus.length > 0 || cafe.beanmapCafeId) && <section className="cafe-menu-section"><div className="detail-section-head"><div><h2>카페 메뉴</h2><p>카페가 공개한 메뉴와 설명이에요.</p></div></div>
      {menus.length ? <div className="cafe-menu-list">{menus.map((menu) => <article className={`cafe-menu-row${menu.hasPhoto ? " has-photo" : ""}`} key={menu.id}>
        {menu.hasPhoto && <img className="cafe-menu-image" src={cafeMenuPhotoUrl(menu)} alt="" loading="lazy" />}
        <div className="cafe-menu-copy"><div className="cafe-menu-heading">{menu.category && <span>{menu.category}</span>}<h3>{menu.name}</h3></div>{menu.description && <p>{menu.description}</p>}</div>
        <strong className="cafe-menu-price">{formatPrice(menu.price)}</strong>
      </article>)}</div> : <p className="muted-copy no-linked-bean">공개된 메뉴가 없어요.</p>}
    </section>}
    {menus.length > 0 && <div className="cafe-menu-review-picker">
      <label htmlFor={menuReviewSelectId}>메뉴 리뷰 읽기·쓰기</label>
      <select id={menuReviewSelectId} value={selectedMenuReviewId} onChange={(event) => setSelectedMenuReviewId(event.target.value)}>
        <option value="">메뉴를 선택해 주세요</option>
        {menus.map((menu) => <option key={menu.id} value={String(menu.id)}>{menu.name}</option>)}
      </select>
    </div>}
    {selectedMenuReview && <ReviewSection key={selectedMenuReview.id} targetType="menu" targetId={selectedMenuReview.id} targetName={selectedMenuReview.name} title={selectedMenuReview.name + " 리뷰"} account={account} onRequireLogin={onRequireLogin} />}
    <ReviewSection targetType="cafe" targetId={cafe.kakaoId || cafe.kakaoPlaceId} targetName={cafe.name} title="카페 리뷰" account={account} onRequireLogin={onRequireLogin} />
    <div className="trust-panel"><Icon name="pin" size={18} /><div><strong>정보 출처</strong><p>장소·주소·전화번호는 카카오 장소 정보, 소개·영업시간·메뉴·상품은 카페가 공개한 정보예요. 영업 여부와 최신 운영 시간은 방문 전에 확인해 주세요.</p></div></div>
    {safeExternalHttpUrl(cafe.placeUrl) && <a className="button-primary full place-info-link" href={safeExternalHttpUrl(cafe.placeUrl)} target="_blank" rel="noreferrer">장소 사진·정보 보기<Icon name="arrow" size={17} /></a>}
    <div className="detail-section-head"><div><h2>이 카페의 커피</h2><p>카페가 공개한 원두와 콜드브루 원액이에요.</p></div></div>
    {beans.length ? beans.map((bean) => <button className="linked-bean-card" key={bean.id} onClick={() => onOpenBean(bean)}>{bean.image ? <img src={bean.image} alt="" /> : <span className="linked-bean-placeholder"><Icon name="bean" size={23} /></span>}<div><span>{productKind(bean)} · {bean.roaster || "로스터리 정보 없음"}</span><h3>{bean.name}</h3><p>{bean.flavor || bean.notes || bean.description || "상품 정보 없음"}</p><strong>{formatPrice(bean.price)} <small>· {formatProductQuantity(bean)}</small></strong></div><Icon name="chevron" size={18} /></button>)
      : <p className="muted-copy no-linked-bean">공개된 상품이 없어요.</p>}
  </section>;
}

function BeanDetail({ bean, cafes, account, onRequireLogin, onBack, onAdd, onOpenCafe }) {
  const canPurchase = bean.price !== null && bean.price !== undefined;
  const specs = [
    ...(bean.productType === "cold_brew" ? [["용량", formatProductQuantity(bean)]] : [
      ["원산지", bean.origin], ["가공 방식", bean.process], ["로스팅", bean.roastProfile], ["중량", formatProductQuantity(bean)],
    ]),
  ];
  return <section className="detail-page bean-detail"><BackHeading label={productKind(bean)} onBack={onBack} right={<span className="detail-bag"><Icon name="cart" size={17} /></span>} />
    <div className="bean-detail-image">{bean.image ? <img src={bean.image} alt="" /> : <div className="bean-photo-placeholder"><Icon name="bean" size={42} /><small>사진 없음</small></div>}</div>
    <div className="detail-overview bean-overview"><h1>{bean.name}</h1><p className="bean-roaster bean-detail-roaster">{bean.roaster || "로스터리 정보 없음"}</p><p className="bean-notes-large">{bean.flavor || bean.notes || "향미 정보 없음"}</p>{bean.description && <p className="bean-description">{bean.description}</p>}<div className="bean-detail-price"><strong>{formatPrice(bean.price)}</strong><span>{formatProductQuantity(bean)}</span></div><button className="button-primary full" onClick={onAdd} disabled={!canPurchase}><Icon name="cart" size={18} />{canPurchase ? "장바구니에 담기" : "가격 정보 없음"}</button><p className="muted-copy">장바구니에서 카페를 선택해 현장 수령 예약을 요청할 수 있어요.</p></div>
    <div className="bean-specs">{bean.aroma && <div><span>향</span><strong>{bean.aroma}</strong></div>}{specs.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || "정보 없음"}</strong></div>)}<div><span>향미</span><strong>{bean.flavor || bean.notes || "정보 없음"}</strong></div></div>
    <div className="trust-panel"><Icon name="coffee" size={18} /><div><strong>점주가 등록한 상품 정보</strong><p>상품 종류, 설명, 향, 향미, 용량과 가격은 점주가 입력하고 공개한 정보예요.</p></div></div>
    <ReviewSection targetType="bean" targetId={bean.id} targetName={bean.name} title={bean.productType === "cold_brew" ? "콜드브루 리뷰" : "원두 리뷰"} account={account} onRequireLogin={onRequireLogin} />
    <div className="detail-section-head"><div><h2>이 상품을 만날 수 있는 곳</h2><p>이 상품을 공개한 카페예요.</p></div></div>
    {cafes.length ? cafes.map((cafe) => <button className="linked-cafe-card" key={cafe.id} onClick={() => onOpenCafe(cafe)}><span className="linked-cafe-placeholder"><Icon name="pin" size={19} /></span><span><strong>{cafe.name}</strong><small>{cafe.roadAddress || cafe.address}</small></span><Icon name="chevron" size={18} /></button>) : <p className="muted-copy">이 상품을 공개한 카페 정보가 없어요.</p>}
  </section>;
}

function localDateTimeInputValue(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function CartPage({ lines, onBack, onQuantity, onBrowse, total, onBooked, onRequireLogin, onGoReservations }) {
  const [pickupCafeId, setPickupCafeId] = useState("");
  const [pickupAt, setPickupAt] = useState(() => localDateTimeInputValue(new Date(Date.now() + 60 * 60_000)));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reservation, setReservation] = useState(null);
  const cafes = useMemo(() => [...new Map(lines.flatMap(({ bean }) => (bean.cafes || []).map((cafe) => [String(cafe.id), cafe]))).values()], [lines]);
  const reservationLines = useMemo(() => lines.filter(({ bean }) => (bean.cafes || []).some((cafe) => String(cafe.id) === String(pickupCafeId))), [lines, pickupCafeId]);
  const reservationTotal = reservationLines.every(({ bean }) => bean.price !== null && bean.price !== undefined)
    ? reservationLines.reduce((sum, { bean, quantity }) => sum + Number(bean.price) * quantity, 0)
    : null;
  useEffect(() => {
    setPickupCafeId((current) => cafes.some((cafe) => String(cafe.id) === String(current)) ? current : String(cafes[0]?.id || ""));
  }, [cafes]);

  async function submitReservation(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { reservation: created } = await apiRequest("/reservations", {
        method: "POST",
        body: {
          cafeId: Number(pickupCafeId),
          pickupAt: new Date(pickupAt).toISOString(),
          note,
          items: reservationLines.map(({ bean, quantity }) => ({ productId: bean.id, quantity })),
        },
      });
      setReservation(created);
      setNote("");
      onBooked(reservationLines.map(({ bean }) => String(bean.id)));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="detail-page cart-page"><BackHeading label="장바구니" onBack={onBack} />
    {reservation && <div className="reservation-confirmation" role="status"><strong>{reservation.cafeName}에 예약 요청을 보냈어요.</strong><span>카페가 확인하면 예약 상태가 바뀝니다. 선결제는 결제사 연동 후 이용할 수 있어요.</span><button className="text-action" onClick={onGoReservations}>내 예약 확인<Icon name="arrow" size={15} /></button></div>}
    {lines.length ? <>
      <div className="cart-status-note"><Icon name="coffee" size={16} />상품을 고른 뒤 카페와 방문 시간을 정해 현장 수령을 예약해 보세요.</div>
      <div className="cart-lines">{lines.map(({ bean, quantity }) => <article className="cart-line" key={bean.id}>{bean.image ? <img src={bean.image} alt="" /> : <span className="cart-bean-placeholder"><Icon name="bean" size={25} /></span>}<div className="cart-line-copy"><span>{productKind(bean)} · {bean.roaster || "로스터리 정보 없음"}</span><h3>{bean.name}</h3><strong>{formatPrice(bean.price)} <small>· {formatProductQuantity(bean)}</small></strong><div className="quantity-stepper"><button onClick={() => onQuantity(bean.id, -1)} aria-label={bean.name + " 수량 줄이기"}><Icon name="minus" size={15} /></button><span>{quantity}</span><button onClick={() => onQuantity(bean.id, 1)} aria-label={bean.name + " 수량 늘리기"}><Icon name="plus" size={15} /></button></div></div></article>)}</div>
      <div className="cart-total"><span>장바구니 합계</span><strong>{total === null ? "가격 정보 없음" : formatPrice(total)}</strong></div>
      <form className="reservation-form" onSubmit={submitReservation}>
        <div className="detail-section-head"><div><h2>현장 수령 예약</h2><p>예약 요청은 카페 확인 후 확정돼요.</p></div></div>
        {cafes.length > 0 ? <>
          <label className="reservation-field"><span>수령 카페</span><select value={pickupCafeId} onChange={(event) => setPickupCafeId(event.target.value)} required>{cafes.map((cafe) => <option key={cafe.id} value={cafe.id}>{cafe.name}</option>)}</select></label>
          <label className="reservation-field"><span>방문 시간</span><input type="datetime-local" min={localDateTimeInputValue(new Date(Date.now() + 15 * 60_000))} value={pickupAt} onChange={(event) => setPickupAt(event.target.value)} required /><small>15분 이후부터 30일 이내 시간을 선택해 주세요.</small></label>
          <label className="reservation-field"><span>요청 사항 <small>선택</small></span><textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="수령에 필요한 내용을 적어 주세요." /></label>
          {reservationLines.length < lines.length && <p className="reservation-note">선택한 카페에서 받을 수 있는 상품만 이번 예약에 포함돼요. 다른 카페의 상품은 장바구니에 남습니다.</p>}
          <div className="reservation-payment-note"><strong>결제 안내</strong><span>선결제는 결제사 연동 후 제공됩니다. 현재는 예약 요청만 접수해요.</span></div>
          <div className="reservation-total"><span>이번 예약 상품 합계</span><strong>{reservationTotal === null ? "가격 확인 필요" : formatPrice(reservationTotal)}</strong></div>
          <p className="reservation-error" role="alert">{error}</p>
          <button className="button-primary full" disabled={busy || !pickupCafeId || !reservationLines.length || reservationTotal === null}>{busy ? "예약 요청 중…" : "현장 수령 예약 요청"}</button>
          {error.includes("로그인") && <button type="button" className="button-secondary full" onClick={onRequireLogin}>로그인하러 가기</button>}
        </> : <div className="reservation-empty">카페가 공개한 원두와 콜드브루 원액만 현장 수령을 예약할 수 있어요.<button type="button" className="text-action" onClick={onBrowse}>상품 둘러보기<Icon name="arrow" size={15} /></button></div>}
      </form>
    </> : <EmptyState title="장바구니가 비어 있어요" body="가격이 등록된 상품을 담으면 카페와 방문 시간을 골라 예약할 수 있어요." action={onBrowse} label="상품 둘러보기" />}
  </section>;
}

function App() {
  const path = window.location.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) return <BusinessOps />;
  if (path === "/owner" || path.startsWith("/owner/")) return <BusinessOps />;
  return <CustomerApp />;
}

export default App;
