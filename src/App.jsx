import React, { useEffect, useMemo, useRef, useState } from "react";
import KakaoMapScene from "./KakaoMapScene.jsx";
import KakaoPlaceMap from "./KakaoPlaceMap.jsx";
import { useKakaoCafeSearch } from "./useKakaoCafeSearch.js";
import { useCrowdReports } from "./useCrowdReports.js";
import { useCrowdPresence } from "./useCrowdPresence.js";
import { useForegroundLocation } from "./useForegroundLocation.js";
import { cafeCoordinates, mergeCafeResults, planCafeSearch } from "./cafeDiscovery.js";
import { apiBase, apiRequest } from "./api.js";
import BusinessOps from "./BusinessOps.jsx";

const navItems = [
  { id: "home", label: "홈", icon: "home" },
  { id: "explore", label: "카페 찾기", icon: "map" },
  { id: "beans", label: "원두 마켓", icon: "bean" },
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
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  };
  return <svg {...shared}>{paths[name] || paths.coffee}</svg>;
}

function formatPrice(price) {
  return Number.isFinite(Number(price)) && price !== null && price !== ""
    ? "₩" + Number(price).toLocaleString("ko-KR")
    : "가격 미등록";
}

function formatWeight(weightGrams) {
  return Number.isFinite(Number(weightGrams)) && Number(weightGrams) > 0
    ? `${Number(weightGrams).toLocaleString("ko-KR")}g`
    : "중량 미등록";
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

function readInitialTab() {
  const requested = new URLSearchParams(window.location.search).get("tab");
  return navItems.some((item) => item.id === requested) ? requested : "explore";
}

function writeTabToUrl(tab) {
  const url = new URL(window.location.href);
  if (tab === "explore") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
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
  const hasReports = Number(crowd?.reportCount || 0) > 0;
  const hasPresence = Number(crowd?.presenceCount || 0) > 0;
  const statusLabel = crowd?.level ? crowdLabels[crowd.level] || "확인 필요"
    : hasPresence ? "위치 신호 수집 중"
      : error ? "확인 불가" : loading ? "확인 중" : "정보 없음";
  const source = crowd?.source === "reports" ? crowd.thresholdReached
    ? `최근 30분 현장 제보 ${crowd.reportCount}건 · 혼잡 기준 도달`
    : `최근 30분 현장 제보 ${crowd.reportCount}건`
    : crowd?.source === "presence" ? crowd.presenceThresholdReached
      ? `최근 90초 주변 위치 신호 ${crowd.presenceCount}대 · 혼잡 기준 도달 · 추정`
      : `최근 90초 주변 위치 신호 ${crowd.presenceCount}대 · 참고용 추정`
      : crowd ? "최근 제보나 위치 기반 신호가 없어요."
    : error ? "혼잡도 정보를 불러오지 못했어요."
      : loading ? "혼잡도 정보를 확인하고 있어요."
        : "최근 제보나 위치 기반 신호가 없어요.";
  const freshnessAt = crowd?.source === "presence" ? crowd.presenceUpdatedAt : crowd?.updatedAt;
  return <div className={`crowd-status ${tone}${compact ? " compact" : ""}`}>
    <span className="crowd-dot" aria-hidden="true" />
    <strong>{statusLabel}</strong>
    <span className="crowd-meta">
      <span>{source}</span>
      {crowd?.busyThreshold && (crowd.source === "presence"
        ? <small>혼잡 추정 기준 {crowd.tableCount}개 × {crowd.crowdMultiplier}대 = {crowd.busyThreshold}대</small>
        : <small>혼잡 기준 {crowd.tableCount}개 × {crowd.crowdMultiplier}명 = {crowd.busyThreshold}명</small>)}
      {freshnessAt && <small>{hasReports ? "최근 제보 · " : "최근 신호 · "}{relativeReportTime(freshnessAt)}</small>}
    </span>
  </div>;
}

function CrowdPresenceControl({ presence }) {
  const statusCopy = {
    starting: "기기 위치를 확인하고 있어요.",
    searching: "카페 근처의 위치 신호를 찾고 있어요.",
    tracking: "가까운 카페의 익명 위치 신호를 반영 중이에요.",
    paused: "화면이 보이지 않아 위치 확인을 잠시 멈췄어요.",
    error: presence.error || "기기 위치를 확인하지 못했어요.",
  };
  const statusMessage = presence.error || statusCopy[presence.status] || "위치 추정이 켜져 있어요.";
  return <section className="presence-control" aria-label="위치 기반 혼잡도 추정">
    <div className="presence-control-copy">
      <strong>주변 위치로 혼잡도 추정</strong>
      <p>직접 켜면 브라우저가 위치 권한을 물어요. 화면이 보일 때만 위치를 쓰고, 좌표는 기기 안에서 가까운 카페와 대조해 카페 ID와 위치 정확도만 전송해요. 신호는 서버 메모리에 최대 90초만 남아요.</p>
    </div>
    <button type="button" className="presence-toggle" onClick={presence.enabled ? presence.disable : presence.enable} aria-pressed={presence.enabled}>
      {presence.enabled ? "위치 추정 끄기" : "위치 추정 켜기"}
    </button>
    {presence.enabled && <p className={`presence-state${presence.status === "error" || presence.error ? " error" : ""}`} role="status">{statusMessage}</p>}
  </section>;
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
        setMessage("로그인한 일반 회원만 혼잡도를 제보할 수 있어요.");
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
      await onReport(submittedPlaceId, level, location, { latitude: Number(cafe.latitude), longitude: Number(cafe.longitude) });
      if (placeIdRef.current !== submittedPlaceId) return;
      setOpen(false);
      setMessage("제보를 반영했어요. 10분 뒤 다시 제보할 수 있어요.");
    } catch (error) {
      if (placeIdRef.current !== submittedPlaceId) return;
      if (error.message.includes("위치") || error.message.includes("카페에서") || error.message.includes("브라우저")) setLocationState("error");
      if (error.message === "먼저 로그인해 주세요.") {
        setAccessState("login");
        setLoginRequired(true);
        setMessage("로그인한 일반 회원만 혼잡도를 제보할 수 있어요.");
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
      <span role="status" aria-live="polite">{loginRequired ? "일반 회원으로 로그인하면 제보할 수 있어요" : accessState === "checking" ? "회원 상태를 확인하고 있어요…" : accessState === "error" ? "회원 확인을 다시 시도해 주세요" : locationState === "verified" ? "현재 카페 현장으로 확인됐어요" : locationState === "checking" ? "카페 현장인지 확인하고 있어요…" : "현재 위치를 확인하면 제보할 수 있어요"}</span>
      {accessState === "ready" && locationState === "verified"
        ? <div>{options.map(([level, label]) => <button type="button" key={level} onClick={() => submit(level)} disabled={busy}>{busy ? "전송 중…" : label}</button>)}</div>
        : accessState === "ready" && <button type="button" className="crowd-location-check" onClick={() => void checkLocation()} disabled={locationState === "checking"}>{locationState === "checking" ? "위치 확인 중…" : locationState === "error" ? "현재 위치 다시 확인" : "현재 위치 확인"}</button>}
      {accessState === "error" && <button type="button" className="crowd-location-check" onClick={() => void startReporting()}>회원 확인 다시 시도</button>}
      <small>카페 100m 이내, 위치 정확도 50m 이내에서만 제보할 수 있어요. 좌표는 현장 확인에만 사용하고 저장하지 않아요.</small>
    </div>}
    {message && <p className="crowd-report-message" role="status">{message}</p>}
    {loginRequired && <button type="button" className="crowd-login-link" onClick={onRequireLogin}>계정 확인하기</button>}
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
    openingHours: cafe.openingHours || "",
    beans: cafe.beans || [],
    menus: cafe.menus || [],
    distance: "",
  };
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
        <div><div className="cafe-meta-line"><span className="district-label">{cafe.category}</span>{cafe.beanmapCafeId && <span className="district-label">Beanmap 등록</span>}<span>{cafe.distance ? `거리 ${cafe.distance}` : "주변 장소"}</span></div><h3><button className="text-link" onClick={() => onOpen(cafe)}>{cafe.name}</button></h3></div>
        <button className={"icon-button favorite-button" + (isFavorite ? " selected" : "")} onClick={() => onFavorite(cafe.id, cafe)} aria-label={isFavorite ? "찜 해제" : "카페 찜하기"} aria-pressed={isFavorite}><Icon name="heart" size={19} /></button>
      </div>
      <p className="cafe-subtitle">{cafe.subtitle || cafe.category}</p>
      {tags.length > 0 && <div className="tag-row">{tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>}
      <div className="crowd-card-row"><CrowdStatus crowd={crowd} loading={crowdLoading} error={crowdError} compact /><CrowdReportControl cafe={cafe} onReport={onReport} onRequireLogin={onRequireLogin} compact /></div>
      {bean && <div className="bean-link-row">
        <button className="bean-thumb" onClick={() => onOpenBean(bean)} aria-label={bean.name + " 원두 보기"}>{bean.image ? <img src={bean.image} alt="" /> : <Icon name="bean" size={18} />}</button>
        <button className="bean-link-copy" onClick={() => onOpenBean(bean)}>
          <strong>{bean.name}</strong><span className="bean-link-source">{bean.roaster || "점주 등록 원두"}</span>
        </button>
        <button className="bean-open" onClick={() => onOpenBean(bean)} aria-label={bean.name + " 원두 상세"}><Icon name="chevron" size={17} /></button>
      </div>}
    </div>
  </article>;
}

function BeanCard({ bean, onOpen, onAdd, inCart = false }) {
  const canPurchase = bean.price !== null && bean.price !== undefined;
  return <article className="bean-card">
    <button className="bean-image" onClick={() => onOpen(bean)} aria-label={bean.name + " 상세 보기"}>
      {bean.image ? <img src={bean.image} alt="" /> : <span className="bean-photo-placeholder"><Icon name="bean" size={35} /><small>사진 미등록</small></span>}
    </button>
    <div className="bean-card-copy">
      <h3><button className="text-link" onClick={() => onOpen(bean)}>{bean.name}</button></h3>
      <p className="bean-roaster">{bean.roaster || "로스터리 미등록"}</p>
      <p className="bean-notes">{bean.notes || "맛 정보가 아직 등록되지 않았어요."}</p>
      <div className="bean-buy-line"><div><strong>{formatPrice(bean.price)}</strong><span>{formatWeight(bean.weightGrams)}</span></div>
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
  const [catalogState, setCatalogState] = useState("loading");
  const [catalogError, setCatalogError] = useState("");
  const [catalogRetry, setCatalogRetry] = useState(0);

  const hasLocatedOwnerCafe = cafes.some((cafe) => cafeCoordinates(cafe) !== null);
  const foregroundLocation = useForegroundLocation(!page && activeTab === "home" && catalogState === "success" && hasLocatedOwnerCafe);
  const nearestOwnerCafe = useMemo(() => findNearestOwnerCafe(cafes, foregroundLocation.position), [cafes, foregroundLocation.position]);

  const exploring = !page && activeTab === "explore";
  const mapLocation = useForegroundLocation(exploring, true);
  const searchText = query.trim();
  const { center, keyword } = planCafeSearch({ query: searchText, filter, position: mapLocation.position, mapCenter: searchCenter });
  const locating = exploring && !searchText && !searchCenter && ["idle", "requesting", "paused"].includes(mapLocation.status);
  const cafeSearch = useKakaoCafeSearch({ enabled: exploring && !locating, keyword, center });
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
        .catch((error) => {
          if (!controller.signal.aborted) setRegisteredSearch({ query: searchText, error: error.message });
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
    setViewportRevision((value) => value + 1);
    if (!mapLocation.position) mapLocation.retry();
  }
  const savedCafeList = useMemo(() => Object.values(favoriteCafes).filter((cafe) => cafe?.isKakaoPlace && favorites.includes(cafe.id)), [favoriteCafes, favorites]);

  const visibleBeans = useMemo(() => beans.filter((bean) => (bean.name + bean.roaster + bean.notes + (bean.cafes || []).map((cafe) => cafe.name).join(" ")).toLowerCase().includes(beanQuery.trim().toLowerCase())), [beans, beanQuery]);
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const cartLines = Object.entries(cart).map(([id, quantity]) => ({ bean: beans.find((item) => String(item.id) === String(id)) || cartProducts[id], quantity })).filter((line) => line.bean);
  const cartTotal = cartLines.every(({ bean }) => bean.price !== null && bean.price !== undefined)
    ? cartLines.reduce((sum, { bean, quantity }) => sum + Number(bean.price) * quantity, 0)
    : null;

  useEffect(() => {
    window.localStorage.setItem("beanmap:favorites", JSON.stringify(favorites));
    window.localStorage.setItem("beanmap:favorite-cafes", JSON.stringify(favoriteCafes));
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
      .catch((error) => {
        if (cancelled) return;
        setCatalogError(error.message || "카페와 원두 정보를 불러오지 못했어요.");
        setCatalogState("error");
      });
    return () => { cancelled = true; };
  }, [catalogRetry]);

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
  const crowd = useCrowdReports(crowdTargets);
  const crowdPresence = useCrowdPresence(crowdTargets, !page && activeTab === "explore");
  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand-button" onClick={() => goTab("home")} aria-label="BEANMAP 홈"><img src="/beanmap-logo.svg" alt="BEANMAP" /></button>
        <button className="cart-top-button" onClick={() => openPage("cart")} aria-label={"장바구니, " + cartCount + "개 상품"}><Icon name="cart" size={20} />{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
      </div>
    </header>

    <div className="desktop-frame">
      <aside className="side-nav" aria-label="주 메뉴"><img className="side-mark" src="/beanmap-mark.svg" alt="" />{navItems.map((item) => <button key={item.id} className={activeTab === item.id && !page ? "active" : ""} onClick={() => goTab(item.id)}><Icon name={item.icon} size={20} /><span>{item.label}</span></button>)}<div className="side-note"><Icon name="coffee" size={17} /><span>한 잔의 취향,<br />한 곳의 발견</span></div></aside>
      <main id="main-content" className="main-content">
        {page?.type === "cafe" && <CafeDetail cafe={currentCafe} beans={currentCafe.beans || []} crowd={crowd.crowds[currentCafe.kakaoId || currentCafe.kakaoPlaceId]} crowdLoading={crowd.loadState === "loading"} crowdError={crowd.loadError} onReport={crowd.submitReport} onRequireLogin={() => goTab("my")} favorite={favorites.includes(currentCafe.id)} onBack={closePage} onFavorite={() => toggleFavorite(currentCafe.id, currentCafe)} onOpenBean={(bean) => openPage("bean", bean)} />}
        {page?.type === "bean" && <BeanDetail bean={currentBean} cafes={(currentBean.cafes || []).map((cafe) => toCustomerCafe({ ...cafe, beans: [currentBean] }))} onBack={closePage} onAdd={() => addToCart(currentBean)} onOpenCafe={(cafe) => openPage("cafe", cafe)} />}
        {page?.type === "cart" && <CartPage lines={cartLines} onBack={closePage} onQuantity={changeQuantity} onBrowse={() => goTab("beans")} total={cartTotal} />}
        {!page && activeTab === "explore" && <ExplorePage viewportRevision={viewportRevision} center={center} userPosition={mapLocation.position} searchCenter={searchCenter} locating={locating} onMyLocation={returnToMyLocation} query={query} setQuery={updateCafeQuery} filter={filter} setFilter={setFilter} viewMode={viewMode} setViewMode={setViewMode} cafes={visibleCafes} selectedCafe={selectedCafe} setSelectedCafe={setSelectedCafe} onOpenCafe={(cafe) => openPage("cafe", cafe)} onOpenBean={(bean) => openPage("bean", bean)} favorites={favorites} onFavorite={toggleFavorite} crowds={crowd.crowds} crowdLoading={crowd.loadState === "loading"} crowdError={crowd.loadError} onReport={crowd.submitReport} onRequireLogin={() => goTab("my")} searchState={locating || (searchText && !registeredForQuery && cafeSearch.status !== "error") ? "loading" : cafeSearch.status} searchError={cafeSearch.error} profileError={registeredForQuery?.error || cafeSearch.profileError} searchConfigured={cafeSearch.configured} onRetrySearch={() => { cafeSearch.retry(); setRegisteredRetry((count) => count + 1); }} onLoadMore={cafeSearch.loadMore} hasMore={cafeSearch.hasMore} onSearchHere={searchThisMap} crowdPresence={crowdPresence} />}
        {!page && activeTab === "home" && <HomePage cafes={cafes.map(toCustomerCafe)} nearestCafe={nearestOwnerCafe} location={foregroundLocation} beans={beans} state={catalogState} error={catalogError} onRetry={() => setCatalogRetry((count) => count + 1)} onRetryLocation={foregroundLocation.retry} onGoExplore={() => goTab("explore")} onGoBeans={() => goTab("beans")} onOpenCafe={(cafe) => openPage("cafe", cafe)} onOpenBean={(bean) => openPage("bean", bean)} />}
        {!page && activeTab === "beans" && <BeansPage beans={visibleBeans} query={beanQuery} setQuery={setBeanQuery} cart={cart} state={catalogState} error={catalogError} onRetry={() => setCatalogRetry((count) => count + 1)} onOpenBean={(bean) => openPage("bean", bean)} onAdd={addToCart} />}
        {!page && activeTab === "waiting" && <WaitingPage onExplore={() => goTab("explore")} />}
        {!page && activeTab === "my" && <MyPage cafes={savedCafeList} favorites={favorites} onOpenCafe={(cafe) => openPage("cafe", cafe)} onGoBeans={() => goTab("beans")} cartCount={cartCount} />}
      </main>
    </div>

    {!page && <nav className="bottom-nav" aria-label="하단 메뉴">{navItems.map((item) => <button key={item.id} className={activeTab === item.id ? "active" : ""} onClick={() => goTab(item.id)} aria-current={activeTab === item.id ? "page" : undefined}><Icon name={item.icon} size={21} /><span>{item.label}</span></button>)}</nav>}
    {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
    <footer className="global-disclaimer">{!cafeSearch.configured && !page && activeTab === "explore" ? "장소 검색 설정을 연결하면 주변 카페를 찾을 수 있어요." : page?.type === "cafe" || (!page && activeTab === "explore") ? "장소 정보와 점주 공개 정보를 구분해 보여드려요." : "원두 정보는 점주가 입력한 실제 등록 정보입니다. 주문과 결제는 아직 연결되지 않았어요."}</footer>
  </div>;
}

function PageHeading({ title, lead, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{action}</div>;
}

function SearchField({ value, onChange, placeholder, label = "검색", id, maxLength }) {
  return <div className="search-field"><Icon name="search" size={20} /><label className="sr-only" htmlFor={id}>{label}</label><input id={id} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /><button type="button" className={value ? "clear-search visible" : "clear-search"} onClick={() => onChange("")} aria-label="검색어 지우기"><Icon name="close" size={16} /></button></div>;
}

function ExplorePage({ viewportRevision, center, userPosition, searchCenter, locating, onMyLocation, query, setQuery, filter, setFilter, viewMode, setViewMode, cafes, selectedCafe, setSelectedCafe, onOpenCafe, onOpenBean, favorites, onFavorite, crowds, crowdLoading, crowdError, onReport, onRequireLogin, searchState, searchError, profileError, searchConfigured, onRetrySearch, onLoadMore, hasMore, onSearchHere, crowdPresence }) {
  const selected = cafes.find((item) => item.id === selectedCafe?.id) || cafes[0] || null;
  const selectCafe = (cafe, scrollToResult = false) => {
    setSelectedCafe(cafe);
    if (scrollToResult) {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.requestAnimationFrame(() => document.getElementById("cafe-result-" + cafe.id)?.scrollIntoView({ behavior, block: "center" }));
    }
  };
  const emptyCopy = searchState === "unconfigured"
    ? ["장소 검색을 연결해 주세요", "검색 설정을 연결하면 주변 카페를 찾을 수 있어요."]
    : ["조건에 맞는 카페가 없어요", "지역이나 검색어를 바꿔 다시 찾아보세요."];
  const resultMessage = searchState === "loading" ? "카페 장소를 찾고 있어요…"
    : searchState === "unconfigured" ? "지도 설정이 필요해요"
      : searchState === "error" ? "검색을 완료하지 못했어요"
        : `${cafes.length}곳 · 등록 카페 우선`;

  return <section className="explore-page">
    <div className="page-heading explore-heading"><div><h1>카페와 원두를<br className="mobile-break" /> 함께 찾아요</h1><p>지금 가고 싶은 곳에서, 다음 한 잔까지</p></div></div>
    <SearchField id="cafe-search" value={query} onChange={setQuery} label="카페나 지역 검색" placeholder="예: 성수동, 수원 인계동, 카페 이름" maxLength={120} />
    <div className="explore-controls"><div className="filter-scroll" role="group" aria-label="카페 검색어">{["전체", "로스터리", "디저트", "브런치"].map((item) => <button className={filter === item ? "filter-chip active" : "filter-chip"} key={item} onClick={() => setFilter(item)} aria-pressed={filter === item}>{item}</button>)}</div><div className="view-switch" role="group" aria-label="보기 방식"><button className={viewMode === "map" ? "active" : ""} onClick={() => setViewMode("map")} aria-pressed={viewMode === "map"}><Icon name="map" size={15} />지도</button><button className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")} aria-pressed={viewMode === "list"}>목록</button></div></div>
    <div className="result-summary discovery-location">
      <div><strong>{searchCenter ? "현재 지도 범위" : query.trim() ? `“${query.trim()}” 검색 결과` : locating ? "현재 위치 확인 중…" : userPosition ? "내 위치 주변" : "기본 지도 범위"}</strong>
      <span>{!query.trim() && !searchCenter && !userPosition && !locating ? "위치를 확인하지 못했어요. 동네를 검색하거나 위치 권한을 확인해 주세요." : "검색 결과에 Beanmap 등록 카페를 먼저 표시해요."}</span></div>
      <button type="button" className="button-secondary discovery-location-button" onClick={onMyLocation} disabled={locating}><Icon name="pin" size={16} />내 위치로</button>
    </div>
    <CrowdPresenceControl presence={crowdPresence} />
    {profileError && <div className="search-error" role="status"><span>점주가 등록한 카페 소개와 원두 정보를 불러오지 못했어요. {profileError}</span><button type="button" onClick={onRetrySearch}>다시 연결</button></div>}
    {viewMode === "list" ? <>
      <div className="map-preview-wrap"><KakaoMapScene viewportRevision={viewportRevision} cafes={cafes} selectedId={selected?.id} onSelect={(cafe) => selectCafe(cafe, true)} center={center} userPosition={userPosition} /><button className="map-preview-button" onClick={() => setViewMode("map")}><Icon name="map" size={15} />지도에서 찾아보기<Icon name="arrow" size={15} /></button></div>
      <div className="results-heading"><h2>{query.trim() ? "검색한 카페" : "이 근처 카페"}</h2><span>{resultMessage}</span></div>
      {searchState === "error" && <div className="search-error" role="alert"><span>{searchError}</span><button type="button" onClick={onRetrySearch}>다시 검색</button></div>}
      {cafes.length ? <><div className="cafe-list">{cafes.map((cafe) => <CafeCard key={cafe.id} cafe={cafe} bean={cafe.beans?.[0]} crowd={crowds[cafe.kakaoId || cafe.kakaoPlaceId]} crowdLoading={crowdLoading} crowdError={crowdError} onReport={onReport} onRequireLogin={onRequireLogin} onOpen={onOpenCafe} onOpenBean={onOpenBean} isFavorite={favorites.includes(cafe.id)} onFavorite={onFavorite} isSelected={selected?.id === cafe.id} />)}</div>{hasMore && <button className="load-more-button" onClick={onLoadMore} disabled={searchState === "loading"}>{searchState === "loading" ? "불러오는 중…" : "카페 더 보기"}</button>}</>
        : searchState === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />카페 장소를 찾고 있어요…</div>
          : searchState === "error" ? null
            : <EmptyState title={emptyCopy[0]} body={searchState === "empty" ? emptyCopy[1] : emptyCopy[1]} action={searchState === "empty" ? () => { setFilter("전체"); setQuery(""); } : undefined} label="검색 조건 지우기" />}
    </> : <div className="map-results-layout"><KakaoMapScene viewportRevision={viewportRevision} cafes={cafes} selectedId={selected?.id} onSelect={(cafe) => selectCafe(cafe)} expanded center={center} userPosition={userPosition} onSearchHere={onSearchHere} /><div className="map-selection-panel">{selected ? <><div className="selection-meta"><span>{selected.category || selected.district}</span><span>{selected.distance ? `거리 ${selected.distance}` : "주변 장소"}</span></div><div className="selection-main"><div><h2>{selected.name}</h2><p>{selected.subtitle}</p></div><button className="small-round-button" onClick={() => onOpenCafe(selected)} aria-label="카페 상세 보기"><Icon name="arrow" size={17} /></button></div><p className="selection-address">{selected.address}</p>{selected.phone && <a className="selection-phone" href={`tel:${selected.phone}`}>{selected.phone}</a>}<CrowdStatus crowd={crowds[selected.kakaoId || selected.kakaoPlaceId]} loading={crowdLoading} error={crowdError} /><CrowdReportControl cafe={selected} onReport={onReport} onRequireLogin={onRequireLogin} /><button className="button-primary full" onClick={() => onOpenCafe(selected)}>카페 정보 보기</button></> : searchState === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />카페 장소를 찾고 있어요…</div> : <EmptyState title={emptyCopy[0]} body={searchState === "error" ? searchError : emptyCopy[1]} action={searchState === "error" ? onRetrySearch : undefined} label="다시 검색" />}</div><div className="map-list-under"><div className="results-heading"><h2>지도에 표시된 카페</h2><span>{resultMessage}</span></div>{cafes.map((cafe) => <button className={"map-list-row" + (selected?.id === cafe.id ? " selected" : "")} key={cafe.id} onClick={() => selectCafe(cafe)} aria-pressed={selected?.id === cafe.id}><Icon name="pin" size={17} /><span><strong>{cafe.name}</strong>{cafe.beanmapCafeId && <small>Beanmap 등록</small>}<small>{cafe.address}</small><CrowdStatus crowd={crowds[cafe.kakaoId || cafe.kakaoPlaceId]} loading={crowdLoading} error={crowdError} compact />{cafe.phone && <small>{cafe.phone}</small>}</span></button>)}{!cafes.length && searchState !== "loading" && <EmptyState title={emptyCopy[0]} body={searchState === "error" ? searchError : emptyCopy[1]} action={searchState === "error" ? onRetrySearch : undefined} label="다시 검색" />}{searchState === "loading" && <div className="search-progress" role="status"><span className="loading-dot" />카페 장소를 찾고 있어요…</div>}{hasMore && <button className="load-more-button" onClick={onLoadMore} disabled={searchState === "loading"}>{searchState === "loading" ? "불러오는 중…" : "카페 더 보기"}</button>}</div></div>}
    <p className="source-note"><Icon name="spark" size={15} />{searchConfigured ? "카페 이름·분류·주소·전화번호는 장소 검색 결과, 소개와 원두는 점주가 공개한 정보예요." : "장소 검색 설정을 연결하면 실제 카페 장소를 찾을 수 있어요."}</p>
  </section>;
}

function EmptyState({ title, body, action, label }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name="search" size={24} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="button-secondary" onClick={action}>{label}</button>}</div>;
}

function NearbyLoadingCard({ title, detail }) {
  return <div className="nearby-loading-card" role="status">
    <span className="nearby-loading-art" aria-hidden="true"><Icon name="pin" size={25} /></span>
    <div><strong>{title}</strong><p>{detail}</p></div>
  </div>;
}

function HomeLocationPanel({ location, onRetry }) {
  const messages = {
    idle: ["주변 카페를 찾을 준비를 하고 있어요", "브라우저에서 위치 접근을 허용하면 가까운 카페를 보여드려요."],
    requesting: ["현재 위치를 확인하고 있어요", "브라우저에서 위치 접근을 허용하면 가까운 카페를 찾을게요."],
    ready: ["현재 위치로 가까운 카페를 찾았어요", "홈을 보고 있는 동안 기기 안에서 카페까지 거리를 계산해요."],
    paused: ["위치 확인을 잠시 멈췄어요", "홈 화면이 다시 보이면 위치 확인을 이어갈게요."],
  };
  const failed = ["denied", "unavailable", "unsupported", "insecure"].includes(location.status);
  const [title, detail] = messages[location.status] || ["현재 위치를 확인해 주세요", "가까운 점주 등록 카페를 찾으려면 위치 권한이 필요해요."];
  const failedTitle = location.status === "denied" ? "위치 권한을 확인해 주세요" : "현재 위치를 확인하지 못했어요";
  const canRetry = ["denied", "unavailable", "ready"].includes(location.status);

  return <div className={`home-location-panel${failed ? " failed" : ""}`} role="group" aria-label="현재 위치 확인">
    <span className="home-location-icon"><Icon name="pin" size={21} /></span>
    <div className="home-location-copy">
      <strong aria-live="polite" aria-atomic="true">{failed ? failedTitle : title}</strong>
      <p>{failed ? location.error : detail}</p>
    </div>
    {canRetry && <button type="button" className="home-location-retry" onClick={onRetry}>{location.status === "ready" ? "위치 새로고침" : "다시 확인"}</button>}
    <p className="home-location-privacy">좌표는 이 기기에서 거리 계산에만 사용하고 저장하거나 서버로 보내지 않아요. 홈을 벗어나거나 화면이 숨겨지면 확인을 멈춰요.</p>
  </div>;
}

function HomePage({ cafes, nearestCafe, location, beans, state, error, onRetry, onRetryLocation, onGoExplore, onGoBeans, onOpenCafe, onOpenBean }) {
  const featuredBean = beans[0];
  const hasLocatedCafe = cafes.some((cafe) => cafeCoordinates(cafe) !== null);
  const locationFailed = ["denied", "unavailable", "unsupported", "insecure"].includes(location.status);

  return <section className="home-page">
    <div className="home-section-head"><div><h1>내 주변 점주 등록 카페</h1><p>위치 정보가 등록된 공개 카페 중 가장 가까운 곳이에요</p></div><button className="text-action" onClick={onGoExplore}>카페 찾기<Icon name="arrow" size={15} /></button></div>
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
              ? <EmptyState title="카페 위치 정보가 아직 없어요" body="점주가 위치 정보를 등록하면 내 주변에서 가까운 순서로 보여드려요." action={onGoExplore} label="카페 둘러보기" />
            : location.status === "ready" && nearestCafe === null && cafes.length > 0
              ? <EmptyState title="거리 계산이 가능한 카페가 없어요" body="점주가 위치 정보를 등록하면 가까운 카페를 찾을 수 있어요." action={onGoExplore} label="카페 둘러보기" />
              : locationFailed && hasLocatedCafe
                ? null
                : cafes.length === 0
                  ? <EmptyState title="아직 공개된 점주 등록 카페가 없어요" body="점주가 카페를 등록하고 공개 승인을 받으면 가까운 순서로 보여드릴게요." action={onGoExplore} label="주변 카페 찾기" />
                  : <NearbyLoadingCard title="가까운 카페를 찾고 있어요" detail="위치 확인이 끝나면 점주가 공개한 카페를 보여드려요." />}
        </>}
    <div className="home-intro"><div className="home-copy"><h2>오늘의 한 잔을<br />동네에서 만나보세요</h2><p>카페에서 발견한 취향을 점주가 소개한 원두로 이어가요.</p><button className="button-primary" onClick={onGoExplore}>카페 둘러보기<Icon name="arrow" size={17} /></button></div><div className="home-art"><img src="/images/coffee-brewing.jpg" alt="" /><span>BEANMAP COFFEE NOTE</span></div></div>
    <div className="home-section-head beans-head"><div><h2>카페에서 만난 원두</h2><p>점주가 등록하고 카페와 연결한 원두</p></div><button className="text-action" onClick={onGoBeans}>원두 보기<Icon name="arrow" size={15} /></button></div>
    {state === "success" && featuredBean ? <div className="featured-bean-line"><button className="featured-bean-photo" onClick={() => onOpenBean(featuredBean)} aria-label={featuredBean.name + " 상세 보기"}>{featuredBean.image ? <img src={featuredBean.image} alt="" /> : <Icon name="bean" size={30} />}</button><div><h3><button className="text-link" onClick={() => onOpenBean(featuredBean)}>{featuredBean.name}</button></h3><span className="bean-roaster">{featuredBean.roaster || "로스터리 미등록"}</span><p>{featuredBean.notes || "맛 정보가 아직 등록되지 않았어요."}</p><button className="text-action" onClick={() => onOpenBean(featuredBean)}>원두 자세히 보기<Icon name="arrow" size={15} /></button></div></div>
      : state === "success" && <p className="muted-copy">공개된 원두가 아직 없어요.</p>}
    <p className="content-disclaimer">카페 장소와 점주 공개 정보를 구분해 보여드려요.</p>
  </section>;
}

function BeansPage({ beans, query, setQuery, cart, state, error, onRetry, onOpenBean, onAdd }) {
  return <section className="beans-page"><PageHeading title="원두 마켓" lead="카페에서 맛본 커피를 집에서도 이어서" action={<button className="market-sort" onClick={() => setQuery("")}><Icon name="filter" size={17} />전체 보기</button>} />
    <SearchField id="bean-search" value={query} onChange={setQuery} label="원두 검색" placeholder="원두, 로스터리, 맛 노트 검색" />
    <div className="market-intro"><div><h2>취향이 머문 카페,<br />그곳의 원두</h2><p>카페 카드에서 이어진 원두를 한 곳에서 살펴보세요.</p></div><div className="market-bean-art"><Icon name="bean" size={35} /></div></div>
    <div className="results-heading"><h2>등록된 원두</h2><span>{beans.length}종</span></div>
    {state === "loading" ? <div className="search-progress" role="status"><span className="loading-dot" />원두 정보를 불러오고 있어요…</div>
      : state === "error" ? <div className="search-error" role="alert"><span>{error}</span><button type="button" onClick={onRetry}>다시 불러오기</button></div>
        : beans.length ? <div className="bean-grid">{beans.map((bean) => <BeanCard key={bean.id} bean={bean} inCart={Boolean(cart[bean.id])} onOpen={onOpenBean} onAdd={onAdd} />)}</div>
          : <EmptyState title={query ? "검색 결과가 없어요" : "공개된 원두가 아직 없어요"} body={query ? "원두 이름, 로스터리, 맛 노트를 다시 살펴보세요." : "점주가 원두를 등록하고 카페와 연결하면 이곳에 표시돼요."} action={query ? () => setQuery("") : undefined} label="검색어 지우기" />}
    <p className="content-disclaimer">원두와 카페 연결은 점주가 등록하고 공개한 정보예요. 가격이 등록되지 않은 원두는 장바구니에 담을 수 없어요.</p>
  </section>;
}

function WaitingPage({ onExplore }) {
  return <section className="waiting-page"><PageHeading title="예약 · 대기" lead="지금은 매장 예약이나 대기 접수를 받지 않아요." />
    <div className="wait-intro"><span className="wait-icon"><Icon name="clock" size={25} /></span><h2>예약과 대기 연결을 준비하고 있어요</h2><p>현재는 매장 예약이나 대기 접수를 받지 않아요. 운영 가능한 매장과 서비스가 연결되면 이곳에 실제 신청 정보를 안내할게요.</p></div>
    <div className="wait-notice"><Icon name="spark" size={17} /><p>매장에 접수되지 않으니 방문 전 매장으로 직접 확인해 주세요.</p></div>
    <button className="button-secondary" onClick={onExplore}>카페 찾아보기<Icon name="arrow" size={16} /></button>
  </section>;
}

function MyPage({ cafes, favorites, onOpenCafe, onGoBeans, cartCount }) {
  const saved = cafes.filter((cafe) => favorites.includes(cafe.id));
  const [account, setAccount] = useState(null);
  const [accountState, setAccountState] = useState("loading");
  const [accountMode, setAccountMode] = useState("login");
  const [accountName, setAccountName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest("/auth/me").then(({ user }) => {
      if (!cancelled) setAccount(user || null);
    }).catch((error) => {
      if (!cancelled) setAccountError(error.message);
    }).finally(() => {
      if (!cancelled) setAccountState("ready");
    });
    return () => { cancelled = true; };
  }, []);

  async function submitAccount(event) {
    event.preventDefault();
    setAccountBusy(true);
    setAccountError("");
    try {
      const endpoint = accountMode === "register" ? "/auth/register" : "/auth/login";
      const body = accountMode === "register"
        ? { name: accountName, email: accountEmail, password: accountPassword }
        : { email: accountEmail, password: accountPassword };
      const { user } = await apiRequest(endpoint, { method: "POST", body });
      setAccount(user);
      setAccountPassword("");
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setAccountBusy(false);
    }
  }

  async function logoutAccount() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
      setAccount(null);
      setAccountError("");
    } catch (error) {
      setAccountError(error.message);
    }
  }

  return <section className="my-page"><PageHeading title="마이 BEANMAP" lead="나의 카페와 커피 취향을 모아 보세요." />
    {accountState === "loading" ? <div className="profile-card"><div className="profile-avatar"><Icon name="user" size={25} /></div><div><h2>회원 정보를 확인하고 있어요</h2><p>잠시만 기다려 주세요.</p></div></div>
      : account ? <div className="profile-card my-account-card"><div className="profile-avatar"><Icon name="user" size={25} /></div><div><h2>{account.name}</h2><p>{account.email} · {account.role === "owner" ? "카페 점주" : account.role === "admin" ? "플랫폼 관리자" : "일반 회원"}</p></div><button className="my-account-logout" onClick={logoutAccount}>로그아웃</button></div>
        : <div className="my-account-panel"><div className="my-account-heading"><div><h2>BEANMAP 회원</h2><p>회원 계정은 찜 목록과 운영 관리를 위한 기본 계정이에요.</p></div><div className="my-account-toggle"><button type="button" className={accountMode === "login" ? "active" : ""} onClick={() => { setAccountMode("login"); setAccountError(""); }}>로그인</button><button type="button" className={accountMode === "register" ? "active" : ""} onClick={() => { setAccountMode("register"); setAccountError(""); }}>회원가입</button></div></div>
          {accountError && <p className="my-account-error" role="alert">{accountError}</p>}
          <form className="my-account-form" onSubmit={submitAccount}>
            {accountMode === "register" && <label className="my-account-field"><span>이름</span><input value={accountName} onChange={(event) => setAccountName(event.target.value)} autoComplete="name" placeholder="이름을 입력해 주세요" required /></label>}
            <label className="my-account-field"><span>이메일</span><input type="email" value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} autoComplete="email" placeholder="name@example.com" required /></label>
            <label className="my-account-field"><span>비밀번호</span><input type="password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} autoComplete={accountMode === "register" ? "new-password" : "current-password"} minLength={accountMode === "register" ? 12 : undefined} placeholder={accountMode === "register" ? "12자 이상 입력해 주세요" : "비밀번호를 입력해 주세요"} required /></label>
            <button className="button-primary" disabled={accountBusy}>{accountBusy ? "처리 중…" : accountMode === "register" ? "일반 회원으로 가입" : "로그인"}</button>
          </form>
        </div>}
    <a className="owner-entry-link" href="/owner"><span><Icon name="coffee" size={19} /><span><strong>카페 사장님이신가요?</strong><small>점주 페이지에서 카페와 원두를 관리해요.</small></span></span><Icon name="chevron" size={17} /></a>
    <div className="my-menu-list"><button onClick={onGoBeans}><span className="my-menu-icon"><Icon name="cart" size={18} /></span><span><strong>장바구니</strong><small>{cartCount ? `${cartCount}개 · 결제 연결 전` : "담은 원두가 없어요"}</small></span><Icon name="chevron" size={17} /></button><button disabled><span className="my-menu-icon"><Icon name="coffee" size={18} /></span><span><strong>커피 기록</strong><small>기록 기능을 준비하고 있어요</small></span></button><button disabled><span className="my-menu-icon"><Icon name="spark" size={18} /></span><span><strong>나의 취향</strong><small>취향 저장 기능을 준비하고 있어요</small></span></button></div>
    <div className="results-heading saved-heading"><h2>찜한 카페</h2><span>{saved.length}곳</span></div>
    {saved.length ? <div className="saved-list">{saved.map((cafe) => <button className="saved-row" key={cafe.id} onClick={() => onOpenCafe(cafe)}><span className="saved-place-art"><KakaoPlaceMap cafe={cafe} /></span><span><strong>{cafe.name}</strong><small>{cafe.roadAddress || cafe.address || "주소 미등록"}</small></span><Icon name="chevron" size={17} /></button>)}</div> : <EmptyState title="아직 찜한 카페가 없어요" body="마음에 드는 곳을 발견하면 하트로 저장해 두세요." />}
    <p className="content-disclaimer">찜 목록은 현재 사용 중인 브라우저에 저장돼요. 주문과 결제는 아직 연결되지 않았어요.</p>
  </section>;
}

function BackHeading({ label, onBack, right }) {
  return <div className="back-heading"><button className="back-button" onClick={onBack}><Icon name="back" size={19} />뒤로</button><span>{label}</span>{right || <span className="back-spacer" />}</div>;
}

function CafeDetail({ cafe, beans, crowd, crowdLoading, crowdError, onReport, onRequireLogin, favorite, onBack, onFavorite, onOpenBean }) {
  const profile = cafe.beanmapProfile || null;
  const ownerTags = profile?.tags || cafe.tags || [];
  const menus = cafe.menus || profile?.menus || [];
  const address = cafe.roadAddress || cafe.address || "주소를 확인할 수 없어요.";
  return <section className="detail-page cafe-detail"><BackHeading label="카페 정보" onBack={onBack} right={<button className={"icon-button" + (favorite ? " selected" : "")} onClick={onFavorite} aria-label={favorite ? "찜 해제" : "카페 찜하기"}><Icon name="heart" size={19} /></button>} />
    <div className="detail-hero live-place-hero"><KakaoPlaceMap cafe={cafe} /></div>
    <div className="detail-overview"><span className="district-label">{cafe.kakaoCategory || cafe.category || "카페"}</span><h1>{cafe.name}</h1><p>{profile?.description || "카페 소개는 점주가 공개하면 이곳에 표시해요."}</p>{ownerTags.length > 0 && <div className="detail-tags">{ownerTags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>}</div>
    <section className="crowd-detail-section"><div className="detail-section-head"><div><h2>지금 혼잡도</h2><p>카페 현장 위치를 확인한 손님의 최근 제보예요.</p></div></div><CrowdStatus crowd={crowd} loading={crowdLoading} error={crowdError} /><CrowdReportControl cafe={cafe} onReport={onReport} onRequireLogin={onRequireLogin} /></section>
    <div className="detail-facts"><div><span>카테고리</span><strong>{cafe.kakaoCategory || cafe.category || "카페"}</strong><small>장소 검색 정보</small></div>{cafe.roadAddress && <div><span>도로명 주소</span><strong>{cafe.roadAddress}</strong><small>장소 검색 정보</small></div>}{(!cafe.roadAddress || (cafe.address && cafe.address !== cafe.roadAddress)) && <div><span>{cafe.roadAddress ? "지번 주소" : "주소"}</span><strong>{cafe.address || address}</strong><small>장소 검색 정보</small></div>}<div><span>전화번호</span><strong>{cafe.phone || "전화번호가 등록되지 않았어요."}</strong><small>{cafe.phone ? "장소 검색 정보" : ""}</small></div><div><span>영업 시간</span><strong>{displayHours(profile?.openingHours)}</strong><small>{profile ? "점주 등록 정보 · 방문 전 매장에 확인해 주세요." : "점주 등록 정보 없음"}</small></div></div>
    {(menus.length > 0 || cafe.beanmapCafeId) && <section className="cafe-menu-section"><div className="detail-section-head"><div><h2>카페 메뉴</h2><p>카페가 공개한 메뉴와 설명이에요.</p></div></div>
      {menus.length ? <div className="cafe-menu-list">{menus.map((menu) => <article className={`cafe-menu-row${menu.hasPhoto ? " has-photo" : ""}`} key={menu.id}>
        {menu.hasPhoto && <img className="cafe-menu-image" src={cafeMenuPhotoUrl(menu)} alt="" loading="lazy" />}
        <div className="cafe-menu-copy"><div className="cafe-menu-heading">{menu.category && <span>{menu.category}</span>}<h3>{menu.name}</h3></div>{menu.description && <p>{menu.description}</p>}</div>
        <strong className="cafe-menu-price">{formatPrice(menu.price)}</strong>
      </article>)}</div> : <p className="muted-copy no-linked-bean">공개된 메뉴가 없어요.</p>}
    </section>}
    <div className="trust-panel"><Icon name="pin" size={18} /><div><strong>정보 출처를 나눠 표시해요</strong><p>주소와 전화번호는 장소 검색 결과, 소개·영업 시간·원두는 점주가 공개한 정보예요. 영업 여부와 최신 운영 시간은 방문 전에 확인해 주세요.</p></div></div>
    {cafe.placeUrl && <a className="button-primary full place-info-link" href={cafe.placeUrl} target="_blank" rel="noreferrer">장소 사진·정보 보기<Icon name="arrow" size={17} /></a>}
    <div className="detail-section-head"><div><h2>이 카페와 연결된 원두</h2><p>점주가 이 카페에 연결해 공개한 원두예요.</p></div></div>
    {beans.length ? beans.map((bean) => <button className="linked-bean-card" key={bean.id} onClick={() => onOpenBean(bean)}>{bean.image ? <img src={bean.image} alt="" /> : <span className="linked-bean-placeholder"><Icon name="bean" size={23} /></span>}<div><span>{bean.roaster || "로스터리 미등록"}</span><h3>{bean.name}</h3><p>{bean.notes || "맛 정보 미등록"}</p><strong>{formatPrice(bean.price)} <small>· {formatWeight(bean.weightGrams)}</small></strong></div><Icon name="chevron" size={18} /></button>)
      : <p className="muted-copy no-linked-bean">아직 공개된 원두가 연결되지 않았어요.</p>}
    <p className="content-disclaimer">카페 장소는 검색 결과, 소개와 원두는 BEANMAP에 등록해 공개한 내용이에요.</p>
  </section>;
}

function BeanDetail({ bean, cafes, onBack, onAdd, onOpenCafe }) {
  const canPurchase = bean.price !== null && bean.price !== undefined;
  const specs = [
    ["원산지", bean.origin],
    ["가공 방식", bean.process],
    ["로스팅", bean.roastProfile],
    ["중량", formatWeight(bean.weightGrams)],
  ];
  return <section className="detail-page bean-detail"><BackHeading label="원두 정보" onBack={onBack} right={<span className="detail-bag"><Icon name="cart" size={17} /></span>} />
    <div className="bean-detail-image">{bean.image ? <img src={bean.image} alt="" /> : <div className="bean-photo-placeholder"><Icon name="bean" size={42} /><small>사진 미등록</small></div>}</div>
    <div className="detail-overview bean-overview"><h1>{bean.name}</h1><p className="bean-roaster bean-detail-roaster">{bean.roaster || "로스터리 미등록"}</p><p className="bean-notes-large">{bean.notes || "맛 정보가 아직 등록되지 않았어요."}</p><div className="bean-detail-price"><strong>{formatPrice(bean.price)}</strong><span>{formatWeight(bean.weightGrams)}</span></div><button className="button-primary full" onClick={onAdd} disabled={!canPurchase}><Icon name="cart" size={18} />{canPurchase ? "장바구니에 담기" : "가격 등록 후 담을 수 있어요"}</button><p className="muted-copy">장바구니는 임시 저장이며 결제 기능은 연결되지 않았어요.</p></div>
    <div className="bean-specs">{specs.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value || "미등록"}</strong></div>)}<div><span>맛 노트</span><strong>{bean.notes || "미등록"}</strong></div></div>
    <div className="trust-panel"><Icon name="coffee" size={18} /><div><strong>점주가 등록한 원두 정보</strong><p>원두 이름, 산지, 가공 방식, 로스팅, 중량, 가격은 점주가 입력하고 공개한 정보예요.</p></div></div>
    <div className="detail-section-head"><div><h2>이 원두를 만날 수 있는 곳</h2><p>카페와 원두를 연결해 둘러보세요.</p></div></div>
    {cafes.length ? cafes.map((cafe) => <button className="linked-cafe-card" key={cafe.id} onClick={() => onOpenCafe(cafe)}><span className="linked-cafe-placeholder"><Icon name="pin" size={19} /></span><span><strong>{cafe.name}</strong><small>{cafe.roadAddress || cafe.address}</small></span><Icon name="chevron" size={18} /></button>) : <p className="muted-copy">이 원두를 공개한 카페 정보가 없어요.</p>}
    <p className="content-disclaimer">원두의 표시 정보는 점주가 등록한 실제 공개 데이터예요. 결제와 배송은 아직 연결되지 않았어요.</p>
  </section>;
}

function CartPage({ lines, onBack, onQuantity, onBrowse, total }) {
  return <section className="detail-page cart-page"><BackHeading label="장바구니" onBack={onBack} />
    <PageHeading title="장바구니" lead="점주가 공개한 원두를 임시로 담아둘 수 있어요." />
    {lines.length ? <><div className="cart-demo-note"><Icon name="spark" size={16} />결제와 주문은 아직 연결되지 않았어요.</div><div className="cart-lines">{lines.map(({ bean, quantity }) => <article className="cart-line" key={bean.id}>{bean.image ? <img src={bean.image} alt="" /> : <span className="cart-bean-placeholder"><Icon name="bean" size={25} /></span>}<div className="cart-line-copy"><span>{bean.roaster || "로스터리 미등록"}</span><h3>{bean.name}</h3><strong>{formatPrice(bean.price)}</strong><div className="quantity-stepper"><button onClick={() => onQuantity(bean.id, -1)} aria-label={bean.name + " 수량 줄이기"}><Icon name="minus" size={15} /></button><span>{quantity}</span><button onClick={() => onQuantity(bean.id, 1)} aria-label={bean.name + " 수량 늘리기"}><Icon name="plus" size={15} /></button></div></div></article>)}</div><div className="cart-total"><span>상품 합계</span><strong>{total === null ? "가격 미등록" : formatPrice(total)}</strong><small>배송비와 최종 결제 금액은 주문 기능 연결 후 계산돼요.</small></div><button className="button-primary full checkout-button" disabled>결제 기능 연결 후 주문할 수 있어요</button></> : <EmptyState title="장바구니가 비어 있어요" body="가격이 등록된 원두를 담으면 이곳에서 확인할 수 있어요." action={onBrowse} label="원두 둘러보기" />}
  </section>;
}

function App() {
  const path = window.location.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) return <BusinessOps />;
  if (path === "/owner" || path.startsWith("/owner/")) return <BusinessOps />;
  return <CustomerApp />;
}

export default App;
