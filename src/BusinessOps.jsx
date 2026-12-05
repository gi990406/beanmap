import React, { useEffect, useId, useRef, useState } from "react";
import KakaoPlaceMap from "./KakaoPlaceMap.jsx";
import { apiBase, apiRequest } from "./api.js";
import { safeExternalHttpUrl } from "./urlSafety.js";
import { kakaoMapKey, loadKakaoMaps, normalizeKakaoPlace } from "./kakaoMaps.js";
import "./business-ops.css";

const adminNav = [
  { id: "cafes", label: "카페와 상품", icon: "store" },
  { id: "banner-ads", label: "배너 광고", icon: "megaphone" },
  { id: "beans", label: "상품 관리", icon: "bean" },
  { id: "claims", label: "점주 승인", icon: "check" },
  { id: "members", label: "회원 관리", icon: "users" },
  { id: "payments", label: "결제 기록", icon: "credit" },
  { id: "overview", label: "운영 현황", icon: "grid" },
];

const ownerNav = [
  { id: "cafes", label: "카페 정보", icon: "store" },
  { id: "banner-ads", label: "배너 광고", icon: "megaphone" },
  { id: "menu", label: "메뉴 관리", icon: "coffee" },
  { id: "beans", label: "상품 관리", icon: "bean" },
  { id: "reservations", label: "방문 예약", icon: "clock" },
];

const roleNames = { admin: "플랫폼 관리자", owner: "카페 점주", customer: "일반 회원" };
const specialCharacterPattern = /[\p{P}\p{S}]/u;
const statusNames = {
  pending: "검토 대기", active: "승인", rejected: "반려", published: "공개",
  hidden: "비공개", draft: "초안", archived: "보관", inactive: "연결 해제", unclaimed: "점주 미등록",
  approved: "승인", cancelled: "취소", refund_requested: "환불 요청", refunded: "환불 완료", failed: "실패",
  suspended: "정지", requested: "카페 확인 대기", accepted: "예약 확정", declined: "예약 거절",
  ready: "수령 준비 완료", completed: "수령 완료", not_configured: "선결제 미연동",
};

function Icon({ name, size = 18 }) {
  const shared = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  const paths = {
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    store: <><path d="M4 10v10h16V10" /><path d="M3 10 5 4h14l2 6" /><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M9 20v-5h6v5" /></>,
    check: <><path d="m5 12 4 4L19 6" /><circle cx="12" cy="12" r="9" /></>,
    users: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8m1.5 3.1a5 5 0 0 1 3 4.6" /></>,
    credit: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-14 5h4" /></>,
    bean: <><path d="M19.2 4.8c-4.7-2.8-11.8.1-14.5 5.4-2.1 4.1-.5 8.2 3.1 9.1 4.6 1.2 10.3-2.5 12-7.7.9-2.7.6-5.4-.6-6.8Z" /><path d="M7 18c1.9-3.9 4.9-6.8 9-9" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    back: <><path d="m15 18-6-6 6-6" /><path d="M9 12h11" /></>,
    exit: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
    coffee: <><path d="M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1a3 3 0 0 1 0 6h-2" /><path d="M8 4c0 1 1 1.4 1 2.4M12 4c0 1 1 1.4 1 2.4" /></>,
    megaphone: <><path d="m4 11 15-6v14l-15-6z" /><path d="M4 11v2m4 2 2 5h4l-2-7" /><path d="M19 9a3 3 0 0 1 0 6" /></>,
  };
  return <svg {...shared}>{paths[name] || paths.grid}</svg>;
}

function Badge({ status, children }) {
  return <span className={`ops-badge ops-badge-${status || "unknown"}`}>{children || statusNames[status] || "상태 확인"}</span>;
}

function Field({ label, value, onChange, type = "text", placeholder = "", required = false, hint, min, max, minLength, maxLength, onInvalid, rows = 4, disabled = false }) {
  const id = useId();
  return <label className="ops-field" htmlFor={id}>
    <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
    {type === "textarea"
      ? <textarea id={id} value={value} onChange={onChange} placeholder={placeholder} required={required} rows={rows} disabled={disabled} />
      : <input id={id} type={type} value={value} onChange={onChange} onInvalid={onInvalid} placeholder={placeholder} required={required} min={min} max={max} minLength={minLength} maxLength={maxLength} disabled={disabled} />}
    {hint && <small>{hint}</small>}
  </label>;
}

function SearchBox({ value, onChange, placeholder, label = "검색" }) {
  const id = useId();
  return <div className="ops-search"><Icon name="search" /><label className="ops-sr-only" htmlFor={id}>{label}</label><input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /><button type="button" className={value ? "is-visible" : ""} onClick={() => onChange("")} aria-label="검색어 지우기"><Icon name="close" size={15} /></button></div>;
}

function Empty({ title, body, action, actionLabel }) {
  return <div className="ops-empty"><span><Icon name="coffee" size={22} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="ops-button-secondary" onClick={action}>{actionLabel}</button>}</div>;
}

function ErrorLine({ error, onRetry }) {
  if (!error) return null;
  return <div className="ops-error" role="alert"><span>{error}</span>{onRetry && <button onClick={onRetry}>다시 불러오기</button>}</div>;
}

function LoadingLine({ label = "정보를 불러오고 있어요…" }) {
  return <div className="ops-loading" role="status"><span className="ops-spinner" />{label}</div>;
}

function statusLabel(value) {
  return statusNames[value] || value || "미등록";
}

function reservationStatusLabel(value) {
  return statusNames[value] || "상태 확인";
}

function formatKrw(value) {
  if (value === null || value === undefined || value === "") return "금액 없음";
  return `₩${Number(value).toLocaleString("ko-KR")}`;
}

function resourceUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${apiBase}${String(path).replace(/^\/api/, "")}`;
}

async function cafePhotoPayload(photo) {
  if (photo.file) return { mimeType: photo.file.type, size: photo.file.size, dataUrl: await readFileAsDataUrl(photo.file) };
  const response = await fetch(photo.url, { credentials: "include" });
  if (!response.ok) throw new Error("등록한 사진을 불러오지 못했어요. 사진을 다시 첨부해 주세요.");
  const blob = await response.blob();
  if (blob.size > 2 * 1024 * 1024) throw new Error("카페 사진은 한 장당 2MB 이하로 첨부해 주세요.");
  const file = new File([blob], `cafe-photo.${blob.type.split("/")[1] || "jpg"}`, { type: blob.type });
  return { mimeType: blob.type, size: blob.size, dataUrl: await readFileAsDataUrl(file) };
}

function pageFromPath(path, role) {
  const segment = path.replace(new RegExp(`^/${role}/?`), "").split("/")[0];
  if (!segment) return role === "admin" ? "cafes" : "cafes";
  if ((role === "admin" ? adminNav : ownerNav).some((item) => item.id === segment)) return segment;
  return role === "admin" ? "cafes" : "cafes";
}

export default function BusinessOps() {
  const role = window.location.pathname.startsWith("/admin") ? "admin" : "owner";
  const [page, setPage] = useState(() => pageFromPath(window.location.pathname, role));
  const [user, setUser] = useState(null);
  const [authStatus, setAuthStatus] = useState("loading");
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const loadUser = () => {
      setAuthStatus("loading");
      apiRequest("/auth/me").then(({ user: current }) => {
        setUser(current || null);
        setAuthError("");
      }).catch((error) => {
        setUser(null);
        setAuthError(error.message);
      }).finally(() => setAuthStatus("ready"));
    };
    const onPop = () => setPage(pageFromPath(window.location.pathname, role));
    loadUser();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [role]);

  function navigate(next) {
    const target = `/${role}/${next || (role === "admin" ? "cafes" : "cafes")}`;
    if (window.location.pathname !== target) window.history.pushState({}, "", target);
    setPage(next || "cafes");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function logout() {
    try { await apiRequest("/auth/logout", { method: "POST" }); } catch { /* The local view still returns to sign-in. */ }
    setUser(null);
    setAuthError("");
  }

  if (authStatus === "loading") return <div className="ops-auth-loading"><img src="/beanmap-logo.svg" alt="BEANMAP" /><LoadingLine label="로그인 상태를 확인하고 있어요…" /></div>;
  if (!user) return <AuthScreen role={role} initialError={authError} onAuthenticated={(current) => { setUser(current); setAuthError(""); }} />;
  if (user.role !== role) return <AccessDenied user={user} expectedRole={role} onLogout={logout} />;

  if (role === "admin") {
    const currentNav = adminNav.find((item) => item.id === page) || adminNav[0];
    return <OpsShell role="admin" user={user} nav={adminNav} page={page} title={currentNav.label} onNavigate={navigate} onLogout={logout}>
      {page === "cafes" && <AdminCafePage onNavigate={navigate} />}
      {page === "claims" && <AdminClaimsPage />}
      {page === "banner-ads" && <AdminBannerAdsPage />}
      {page === "members" && <AdminMembersPage currentUser={user} />}
      {page === "payments" && <AdminPaymentsPage />}
      {page === "overview" && <AdminOverview onNavigate={navigate} />}
      {page === "beans" && <AdminBeanPage onNavigate={navigate} />}
    </OpsShell>;
  }

  const currentNav = ownerNav.find((item) => item.id === page) || ownerNav[0];
  return <OpsShell role="owner" user={user} nav={ownerNav} page={page} title={currentNav.label} onNavigate={navigate} onLogout={logout}>
    {page === "banner-ads" ? <OwnerBannerAdsPage /> : page === "menu" ? <OwnerMenuPage onNavigate={navigate} /> : page === "beans" ? <OwnerBeanPage /> : page === "reservations" ? <OwnerReservationPage /> : <OwnerCafePage onNavigate={navigate} />}
  </OpsShell>;
}

function AccessDenied({ user, expectedRole, onLogout }) {
  return <main className="ops-auth-page"><section className="ops-auth-panel"><img src="/beanmap-logo.svg" alt="BEANMAP" /><h1>이 페이지를 열 수 없어요</h1><p>{roleNames[user.role] || "다른 유형의 계정"}으로 로그인되어 있습니다. {roleNames[expectedRole]} 계정으로 다시 로그인해 주세요.</p><button className="ops-button-primary" onClick={onLogout}>다른 계정으로 로그인</button><a href="/">고객 화면으로 이동</a></section></main>;
}

function AuthScreen({ role, initialError, onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError || "");
  const [name, setName] = useState("");
  const [adminId, setAdminId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [businessDocument, setBusinessDocument] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint = mode === "register" && role === "owner" ? "/auth/register-owner"
        : mode === "register" ? "/auth/register" : "/auth/login";
      const body = mode === "login"
        ? role === "admin" ? { loginId: adminId, password } : { email, password }
        : { name, email, password };
      if (mode === "register" && role === "owner") {
        if (password.length < 8 || password.length > 12) throw new Error("비밀번호는 8~12자로 입력해 주세요.");
        if (!specialCharacterPattern.test(password)) throw new Error("특수문자를 1개 이상 포함해 주세요.");
        if (!selectedPlace) throw new Error("카카오 장소 검색에서 관리할 카페를 선택해 주세요.");
        if (businessDocument) {
          body.businessDocument = {
            fileName: businessDocument.name,
            mimeType: businessDocument.type,
            size: businessDocument.size,
            dataUrl: await readFileAsDataUrl(businessDocument),
          };
        }
        body.place = {
          kakaoPlaceId: selectedPlace.kakaoId,
          name: selectedPlace.name,
          category: selectedPlace.category,
          address: selectedPlace.address,
          roadAddress: selectedPlace.roadAddress,
          phone: selectedPlace.phone,
          latitude: selectedPlace.latitude,
          longitude: selectedPlace.longitude,
          placeUrl: selectedPlace.placeUrl,
        };
      }
      const response = await apiRequest(endpoint, { method: "POST", body });
      onAuthenticated(response.user);
    } catch (requestError) {
      setError(requestError.message || "요청을 처리하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  const canRegister = role === "owner";
  return <main className={`ops-auth-page ops-auth-page-${role}`}>
    <section className="ops-auth-panel">
      <a className="ops-auth-logo" href="/"><img src="/beanmap-logo.svg" alt="BEANMAP 홈" /></a>
      <h1>{role === "admin" ? "관리자 로그인" : mode === "register" ? "점주로 시작하기" : "점주 로그인"}</h1>
      <p>{role === "admin" ? "플랫폼 관리자 계정으로 회원과 카페 운영을 관리합니다." : mode === "register" ? "카카오 장소를 선택하고 카페 관리 권한을 신청해요." : "승인된 카페와 상품 정보를 관리할 수 있어요."}</p>
      {canRegister && <div className="ops-auth-toggle" role="group" aria-label="계정 방식"><button type="button" aria-pressed={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>로그인</button><button type="button" aria-pressed={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>점주 가입</button></div>}
      <ErrorLine error={error} />
      <form onSubmit={submit} className="ops-auth-form">
        {mode === "register" && <Field label="이름" value={name} onChange={(event) => setName(event.target.value)} placeholder="이름을 입력해 주세요" required />}
        {role === "admin" && mode === "login"
          ? <Field label="관리자 아이디" value={adminId} onChange={(event) => setAdminId(event.target.value)} placeholder="아이디를 입력해 주세요" required />
          : <Field label="이메일" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" required />}
        <Field
          label="비밀번호"
          type="password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError((current) => ["비밀번호는 8~12자로 입력해 주세요.", "특수문자를 1개 이상 포함해 주세요."].includes(current) ? "" : current);
          }}
          onInvalid={(event) => {
            if (event.currentTarget.validity.tooShort || event.currentTarget.validity.tooLong) setError("비밀번호는 8~12자로 입력해 주세요.");
          }}
          placeholder={mode === "register" ? "8~12자, 특수문자 포함" : "비밀번호를 입력해 주세요"}
          required
          minLength={mode === "register" && role === "owner" ? 8 : undefined}
          maxLength={mode === "register" && role === "owner" ? 12 : undefined}
          hint={mode === "register" ? "8~12자로 입력하고 특수문자를 1개 이상 포함해 주세요." : undefined}
        />
        {mode === "register" && role === "owner" && <PlacePicker selected={selectedPlace} onSelect={setSelectedPlace} />}
        {mode === "register" && role === "owner" && <BusinessDocumentPicker file={businessDocument} onChange={setBusinessDocument} disabled={busy} />}
        <button className="ops-button-primary ops-button-wide" disabled={busy}>{busy ? "처리하고 있어요…" : mode === "register" ? "점주 계정 만들고 카페 신청" : "로그인"}</button>
      </form>
      {role === "owner" && <p className="ops-auth-note">카페 관리 권한은 플랫폼 관리자가 확인한 뒤 활성화돼요.</p>}
      <a className="ops-back-link" href="/">BEANMAP 고객 화면</a>
    </section>
  </main>;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("파일을 읽지 못했어요. 원본 파일을 다시 첨부해 주세요."));
    reader.onerror = () => reject(new Error("파일을 읽지 못했어요. 원본 파일을 다시 첨부해 주세요."));
    reader.readAsDataURL(file);
  });
}

function BusinessDocumentPicker({ file, onChange, disabled }) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const maxSize = 5 * 1024 * 1024;
  const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

  function selectFile(event) {
    const nextFile = event.target.files?.[0] || null;
    setError("");
    if (!nextFile) return;
    if (!acceptedTypes.has(nextFile.type)) {
      setError("JPG, PNG, WebP 이미지 또는 PDF 파일을 첨부해 주세요.");
      event.target.value = "";
      return;
    }
    if (nextFile.size > maxSize) {
      setError("사업자등록증은 5MB 이하 파일로 첨부해 주세요.");
      event.target.value = "";
      return;
    }
    onChange(nextFile);
  }

  function clearFile() {
    onChange(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  return <div className="ops-business-document-picker">
    <label className="ops-field" htmlFor="business-document-file">
      <span>사업자등록증 <small className="ops-optional-label">선택</small></span>
      <input ref={inputRef} id="business-document-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" onChange={selectFile} disabled={disabled} />
      <small>이미지(JPG, PNG, WebP) 또는 PDF · 최대 5MB</small>
    </label>
    {file && <div className="ops-business-document-selected"><span><strong>첨부 파일</strong><small>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)}MB</small></span><button type="button" className="ops-button-secondary" onClick={clearFile} disabled={disabled}>첨부 취소</button></div>}
    {error && <p className="ops-business-document-error" role="alert">{error}</p>}
  </div>;
}

function PlacePicker({ selected, onSelect }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const keyword = query.trim();
    if (!keyword || keyword.length < 2) {
      setResults([]);
      setStatus("idle");
      setError("");
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      setError("");
      try {
        const kakao = await loadKakaoMaps();
        if (cancelled) return;
        const places = new kakao.maps.services.Places();
        places.keywordSearch(keyword, (items, responseStatus) => {
          if (cancelled) return;
          if (responseStatus === kakao.maps.services.Status.OK) {
            setResults(items.map(normalizeKakaoPlace));
            setStatus("success");
          } else if (responseStatus === kakao.maps.services.Status.ZERO_RESULT) {
            setResults([]);
            setStatus("empty");
          } else {
            setResults([]);
            setStatus("error");
            setError("장소 검색에 실패했어요. 검색어와 설정을 확인해 주세요.");
          }
        }, { category_group_code: "CE7", size: 8 });
      } catch (loadError) {
        if (cancelled) return;
        setStatus("error");
        setError(loadError.message || "장소 정보를 불러오지 못했어요.");
      }
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  return <div className="ops-place-picker">
    <label className="ops-field"><span>카페 장소 찾기 <b>*</b></span><div className="ops-search"><Icon name="search" /><input value={query} onChange={(event) => { setQuery(event.target.value); onSelect(null); }} placeholder="카페 이름이나 동네를 검색해 주세요" /></div><small>카카오 장소 검색 결과에서 본인 카페를 선택해요.</small></label>
    {!kakaoMapKey && <p className="ops-inline-hint">VITE_KAKAO_MAP_KEY를 설정하면 카카오 장소를 검색할 수 있어요.</p>}
    {status === "loading" && <LoadingLine label="카카오 장소를 찾고 있어요…" />}
    {error && <ErrorLine error={error} />}
    {status === "empty" && <p className="ops-inline-hint">검색 결과가 없어요. 카페 이름이나 주소를 바꿔 보세요.</p>}
    {results.length > 0 && <ul className="ops-place-results">{results.map((place) => <li key={place.kakaoId}><button type="button" className={selected?.kakaoId === place.kakaoId ? "selected" : ""} onClick={() => onSelect(place)}><KakaoPlaceMap cafe={place} /><span><strong>{place.name}</strong><small>{place.kakaoCategory || place.category}</small><small>{place.roadAddress || place.address}</small>{place.phone && <small>{place.phone}</small>}</span><span>{selected?.kakaoId === place.kakaoId ? "선택됨" : "선택"}</span></button></li>)}</ul>}
    {selected && (
      <div className="ops-selected-place">
        <KakaoPlaceMap cafe={selected} />
        <div>
          <strong>{selected.name}</strong>
          <span>{selected.kakaoCategory || selected.category}</span>
          <span>{selected.roadAddress || selected.address}</span>
          {selected.phone && <span>{selected.phone}</span>}
        </div>
        {safeExternalHttpUrl(selected.placeUrl) && <a href={safeExternalHttpUrl(selected.placeUrl)} target="_blank" rel="noreferrer">
          <span>지도에서 위치 보기</span>
          <Icon name="arrow" size={14} />
        </a>}
      </div>
    )}
  </div>;
}

function OpsShell({ role, user, nav, page, title, onNavigate, onLogout, children }) {
  return <div className={`ops-shell ops-shell-${role}`}>
    <aside className="ops-rail">
      <a className="ops-brand" href="/"><img src="/beanmap-logo.svg" alt="BEANMAP" /></a>
      <p className="ops-rail-label">{role === "admin" ? "관리자" : "점주 전용"}</p>
      <nav className="ops-nav" aria-label="운영 메뉴">{nav.map((item) => <button type="button" key={item.id} onClick={() => onNavigate(item.id)} className={page === item.id ? "active" : ""} aria-current={page === item.id ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></button>)}</nav>
      {role === "owner" && <div className="ops-owner-context"><Icon name="pin" size={16} /><span>내 카페 정보와<br />메뉴·상품을 관리해요</span></div>}
      <a className="ops-customer-link" href="/">고객 화면 보기<Icon name="arrow" size={15} /></a>
    </aside>
    <main className="ops-workspace">
      <header className="ops-topbar"><div className="ops-crumb">{roleNames[role]} <span>/</span> <strong>{title}</strong></div><div className="ops-account"><span>{user.name}</span><span className="ops-avatar">{user.name?.slice(0, 1) || "B"}</span><button onClick={onLogout} aria-label="로그아웃"><Icon name="exit" size={17} /></button></div></header>
      <div className="ops-content">{children}</div>
    </main>
  </div>;
}

function PageTitle({ title, lead, action }) {
  return <div className="ops-page-title"><div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{action}</div>;
}

function Select({ label, value, onChange, options }) {
  const id = useId();
  return <label className="ops-select" htmlFor={id}><span className="ops-sr-only">{label}</span><select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
}

function SegmentedFilter({ label, value, onChange, options }) {
  return <div className="ops-status-filter" role="group" aria-label={label}>{options.map((option) => <button type="button" key={option.value} className={value === option.value ? "active" : ""} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}</div>;
}

function CafeTable({ cafes, selectedId, onSelect }) {
  return <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>카페</th><th>카카오 장소</th><th>점주</th><th>상품</th><th>상태</th></tr></thead><tbody>{cafes.map((cafe) => <tr key={cafe.id} className={selectedId === cafe.id ? "selected" : ""}><td data-label="카페"><button className="ops-row-name" aria-pressed={selectedId === cafe.id} onClick={() => onSelect(cafe.id)}><strong>{cafe.name}</strong><small>{cafe.description ? "소개 작성됨" : "소개 미작성"}</small></button></td><td data-label="카카오 장소"><button className="ops-row-place" aria-pressed={selectedId === cafe.id} onClick={() => onSelect(cafe.id)}>{cafe.category || "카페"}<small>{cafe.address || "주소 미등록"}</small></button></td><td data-label="점주">{cafe.owner ? <><span>{cafe.owner.name}</span><small className="ops-table-sub">{statusLabel(cafe.membershipStatus)}</small></> : <span className="ops-muted">점주 미연결</span>}</td><td data-label="상품">{Number(cafe.beanCount || 0)}종</td><td data-label="상태"><Badge status={cafe.status} /></td></tr>)}</tbody></table></div>;
}

function AdminCafePage({ onNavigate }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [cafes, setCafes] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [profileReviewBusy, setProfileReviewBusy] = useState(false);
  const [cafeStatusBusy, setCafeStatusBusy] = useState(false);
  const [linkBusyId, setLinkBusyId] = useState("");
  const [menuBusyId, setMenuBusyId] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      apiRequest(`/admin/cafes${params.size ? `?${params}` : ""}`).then(({ cafes: rows }) => {
        if (cancelled) return;
        const list = rows || [];
        setCafes(list);
        setSelectedId((current) => list.some((cafe) => cafe.id === current) ? current : list[0]?.id || "");
      }).catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message);
          setCafes([]);
          setSelectedId("");
          setDetail(null);
        }
      })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [search, status, revision]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return undefined; }
    let cancelled = false;
    setDetailLoading(true);
    setError("");
    apiRequest(`/admin/cafes/${selectedId}`).then(({ cafe }) => { if (!cancelled) setDetail(cafe); })
      .catch((requestError) => { if (!cancelled) { setError(requestError.message); setDetail(null); } })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId, revision]);

  async function setCafeStatus(nextStatus) {
    if (!detail || cafeStatusBusy) return;
    setCafeStatusBusy(true);
    setError("");
    try {
      const { cafe } = await apiRequest(`/admin/cafes/${detail.id}`, { method: "PATCH", body: { status: nextStatus } });
      setDetail((current) => ({ ...current, ...cafe }));
      setNotice(`카페 상태를 ${statusLabel(nextStatus)}(으)로 바꿨어요.`);
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setCafeStatusBusy(false); }
  }

  async function reviewProfileChange(decision) {
    if (!detail?.pendingProfileChange || profileReviewBusy) return;
    setProfileReviewBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/cafes/${detail.id}/profile-change`, { method: "PATCH", body: { decision } });
      setNotice(decision === "approve" ? "카페 정보 변경을 승인했어요." : "카페 정보 변경을 반려했어요.");
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setProfileReviewBusy(false); }
  }

  async function setBeanLink(bean, method) {
    if (!detail || linkBusyId) return;
    setLinkBusyId(bean.id);
    setError("");
    try {
      await apiRequest(`/admin/cafes/${detail.id}/beans/${bean.id}`, { method });
      setNotice(method === "PUT" ? `${bean.name} 연결을 승인했어요.` : `${bean.name} 연결을 해제했어요.`);
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setLinkBusyId(""); }
  }

  async function setMenuStatus(menu, nextStatus) {
    if (!detail || menuBusyId) return;
    setMenuBusyId(menu.id);
    setError("");
    try {
      await apiRequest(`/admin/cafes/${detail.id}/menus/${menu.id}`, { method: "PATCH", body: { status: nextStatus } });
      setNotice(nextStatus === "published" ? `${menu.name} 메뉴를 고객 화면에 공개했어요.` : `${menu.name} 메뉴를 숨겼어요.`);
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setMenuBusyId(""); }
  }

  const activeOwner = detail?.memberships?.some((member) => member.status === "active" && member.userStatus === "active");
  return <section className="ops-admin-cafes">
    <PageTitle title="카페와 상품" lead="카카오 장소와 점주가 작성한 정보를 검토하고 공개 상태를 관리해요." action={<button className="ops-button-secondary" onClick={() => onNavigate("claims")}>점주 요청 보기<Icon name="arrow" size={15} /></button>} />
    <div className="ops-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="카페 이름, 주소, 카카오 장소 ID 검색" label="카페 검색" /><SegmentedFilter label="카페 공개 상태" value={status} onChange={setStatus} options={[{ value: "", label: "전체" }, { value: "pending", label: "검토 대기" }, { value: "published", label: "공개" }, { value: "hidden", label: "비공개" }]} /><button className="ops-button-secondary" onClick={() => onNavigate("beans")}>상품 관리<Icon name="arrow" size={15} /></button></div>
    {notice && <div className="ops-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="알림 닫기"><Icon name="close" size={15} /></button></div>}
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    <div className="ops-catalog-layout">
      <section className="ops-list-panel"><div className="ops-panel-head"><strong>카페 목록</strong><span>{loading ? "불러오는 중" : `${cafes.length}곳`}</span></div>
        {loading ? <LoadingLine label="카페 정보를 불러오고 있어요…" /> : cafes.length ? <CafeTable cafes={cafes} selectedId={selectedId} onSelect={setSelectedId} /> : error ? null : <Empty title={search || status ? "조건에 맞는 카페가 없어요" : "등록된 카페가 아직 없어요"} body={search || status ? "검색어와 상태 필터를 바꿔 보세요." : "점주가 카카오 장소를 선택해 관리 권한을 신청하면 이 목록에 표시돼요."} action={search || status ? () => { setSearch(""); setStatus(""); } : () => onNavigate("claims")} actionLabel={search || status ? "필터 지우기" : "점주 신청 보기"} />}</section>
      <aside className="ops-detail-panel" aria-label="선택한 카페 정보">
        {detailLoading ? <LoadingLine label="카페 상세 정보를 불러오고 있어요…" /> : detail ? <>
          <div className="ops-detail-head"><div><h2>{detail.name}</h2><p>{detail.category || "카카오 장소"} · {detail.address || "주소 미등록"}</p></div><Badge status={detail.status} /></div>
          {safeExternalHttpUrl(detail.placeUrl) && <a className="ops-map-link" href={safeExternalHttpUrl(detail.placeUrl)} target="_blank" rel="noreferrer"><Icon name="pin" size={16} />지도에서 위치 확인<Icon name="arrow" size={14} /></a>}
          <div className="ops-facts"><div><span>도로명 주소</span><strong>{detail.roadAddress || "미등록"}</strong></div><div><span>전화번호</span><strong>{detail.phone || "미등록"}</strong></div><div><span>카카오 장소 ID</span><strong>{detail.kakaoPlaceId}</strong></div><div><span>점주 계정</span><strong>{detail.memberships?.length ? detail.memberships.map((member) => `${member.name} · ${statusLabel(member.status)}`).join(" / ") : "신청 없음"}</strong></div></div>
          {detail.pendingProfileChange && <div className="ops-detail-section ops-profile-review">
            <div className="ops-section-heading"><h3>점주 정보 변경 요청</h3><Badge status="pending" /></div>
            <p className="ops-profile-review-intro">승인하면 아래 내용이 고객 화면에 반영돼요.</p>
            <dl><div><dt>카페 소개</dt><dd>{detail.pendingProfileChange.description || "미등록"}</dd></div><div><dt>영업 시간</dt><dd>{toHoursText(detail.pendingProfileChange.openingHours) || "미등록"}</dd></div><div><dt>태그</dt><dd>{detail.pendingProfileChange.tags?.length ? detail.pendingProfileChange.tags.join(" · ") : "미등록"}</dd></div><div><dt>분위기</dt><dd>{detail.pendingProfileChange.atmosphereTags?.length ? detail.pendingProfileChange.atmosphereTags.join(" · ") : "미등록"}</dd></div></dl>
            {detail.pendingProfileChange.images?.length > 0 && <div className="ops-profile-review-photos" aria-label="검토 중인 카페 사진">{detail.pendingProfileChange.images.map((image) => <img key={image.position} src={resourceUrl(image.url)} alt={`검토 중인 카페 사진 ${image.position + 1}`} loading="lazy" />)}</div>}
            <div className="ops-action-row"><button className="ops-button-secondary" disabled={profileReviewBusy} onClick={() => reviewProfileChange("reject")}>{profileReviewBusy ? "처리 중…" : "반려"}</button><button className="ops-button-primary" disabled={profileReviewBusy} onClick={() => reviewProfileChange("approve")}>{profileReviewBusy ? "처리 중…" : "변경 승인"}</button></div>
          </div>}
          <div className="ops-detail-section"><div className="ops-section-heading"><h3>카페 메뉴</h3><span>{detail.menus?.filter((menu) => menu.status === "published").length || 0}개 공개</span></div>
            {detail.menus?.length ? <ul className="ops-admin-menu-list">{detail.menus.map((menu) => <li key={menu.id}>
              <div className="ops-admin-menu-info">{menu.hasPhoto ? <img src={`${apiBase}/menu-images/${menu.id}`} alt="" /> : <span className="ops-admin-menu-placeholder"><Icon name="coffee" size={18} /></span>}<span><strong>{menu.name}</strong><small>{[menu.category, menu.price === null ? "가격 미등록" : formatKrw(menu.price)].filter(Boolean).join(" · ")}</small>{menu.description && <p>{menu.description}</p>}</span></div>
              <div className="ops-link-review"><Badge status={menu.status} /><button className="ops-button-secondary" disabled={Boolean(menuBusyId)} onClick={() => setMenuStatus(menu, menu.status === "published" ? "hidden" : "published")}>{menuBusyId === menu.id ? "처리 중…" : menu.status === "published" ? "숨기기" : "공개"}</button></div>
            </li>)}</ul> : <p className="ops-muted-line">점주가 메뉴를 등록하면 이곳에서 확인할 수 있어요.</p>}
          </div>
          <div className="ops-detail-section"><div className="ops-section-heading"><h3>연결 상품</h3><button onClick={() => onNavigate("beans")}>전체 상품<Icon name="arrow" size={14} /></button></div>
            {detail.beans?.length ? <ul className="ops-linked-list">{detail.beans.map((bean) => <li key={bean.id}><span><strong>{bean.name}</strong><small>{bean.productType === "cold_brew" ? "콜드브루 원액" : "원두"} · {bean.roaster || "제조원 미등록"} · {statusLabel(bean.status)}</small></span><div className="ops-link-review"><Badge status={bean.linkStatus} /><button className="ops-button-secondary" disabled={Boolean(linkBusyId)} onClick={() => setBeanLink(bean, bean.linkStatus === "active" ? "DELETE" : "PUT")}>{linkBusyId === bean.id ? "처리 중…" : bean.linkStatus === "active" ? "연결 해제" : "연결 승인"}</button></div></li>)}</ul> : <p className="ops-muted-line">연결된 상품이 없어요.</p>}
          </div>
          <div className="ops-detail-actions"><div><span>고객 화면 공개</span><strong>{detail.status === "published" && activeOwner ? "공개 중" : "표시되지 않음"}</strong></div>
            {detail.status === "published" ? <button className="ops-button-secondary" onClick={() => setCafeStatus("hidden")} disabled={cafeStatusBusy}>{cafeStatusBusy ? "처리 중…" : "비공개로 전환"}</button> : <button className="ops-button-primary" onClick={() => setCafeStatus("published")} disabled={!activeOwner || cafeStatusBusy}>{cafeStatusBusy ? "처리 중…" : "카페 공개"}</button>}
          </div>
          {!activeOwner && <p className="ops-inline-hint">활성 점주 계정이 있어야 고객 화면에 카페가 공개돼요. 점주 신청을 먼저 승인해 주세요.</p>}
        </> : error ? null : <Empty title="카페를 선택해 주세요" body="카페와 점주, 상품 연결 정보를 이곳에서 확인할 수 있어요." />}
      </aside>
    </div>
  </section>;
}

function AdminClaimsPage() {
  const [claims, setClaims] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const selected = claims.find((claim) => claim.id === selectedId) || claims[0];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest(`/admin/claims?status=${status}`).then(({ claims: rows }) => {
      if (cancelled) return;
      setClaims(rows || []);
      setSelectedId((current) => rows?.some((claim) => claim.id === current) ? current : rows?.[0]?.id || "");
    }).catch((requestError) => {
      if (!cancelled) {
        setError(requestError.message);
        setClaims([]);
        setSelectedId("");
        setNote("");
      }
    })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [status, revision]);

  async function review(decision) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/claims/${selected.id}/review`, { method: "POST", body: { decision, note } });
      setNote("");
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return <section><PageTitle title="점주 승인" lead="카카오 장소와 점주 계정을 확인한 뒤 관리 권한을 결정해요." action={<Select label="신청 상태" value={status} onChange={setStatus} options={[{ value: "pending", label: "검토 대기" }, { value: "active", label: "승인됨" }, { value: "rejected", label: "반려됨" }]} />} />
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {loading ? <LoadingLine label="점주 신청을 불러오고 있어요…" /> : claims.length ? <div className="ops-review-layout"><ul className="ops-review-list" aria-label="점주 신청 목록">{claims.map((claim) => <li key={claim.id}><button className={selected?.id === claim.id ? "selected" : ""} aria-pressed={selected?.id === claim.id} onClick={() => { setSelectedId(claim.id); setNote(claim.note || ""); }}><span><strong>{claim.cafe.name}</strong><small>{claim.memberName} · {claim.memberEmail}</small><small>{claim.cafe.address}</small></span><Badge status={claim.status} /></button></li>)}</ul>
      {selected && <article className="ops-review-detail"><div className="ops-detail-head"><div><h2>{selected.cafe.name}</h2><p>{selected.cafe.address || "주소 미등록"}</p></div><Badge status={selected.status} /></div>
        {safeExternalHttpUrl(selected.cafe.placeUrl) && <a className="ops-map-link" href={safeExternalHttpUrl(selected.cafe.placeUrl)} target="_blank" rel="noreferrer"><Icon name="pin" size={16} />지도에서 장소 확인<Icon name="arrow" size={14} /></a>}
        <div className="ops-facts"><div><span>신청자</span><strong>{selected.memberName}</strong></div><div><span>계정</span><strong>{selected.memberEmail}</strong></div><div><span>카카오 장소</span><strong>{selected.cafe.kakaoPlaceId}</strong></div><div><span>카페 공개 상태</span><strong>{statusLabel(selected.cafe.status)}</strong></div></div>
        {selected.businessDocumentAvailable
          ? <div className="ops-business-document-review"><div><strong>사업자등록증</strong><small>점주 가입 시 첨부한 확인 서류</small></div><a className="ops-button-secondary" href={`${apiBase}/admin/claims/${selected.id}/business-document`}>파일 다운로드</a></div>
          : <p className="ops-business-document-missing">첨부된 사업자등록증이 없어요.</p>}
        <Field label="관리자 검토 메모" value={note} onChange={(event) => setNote(event.target.value)} type="textarea" placeholder="확인 내용이나 반려 사유를 적어 주세요." rows={3} />
        {selected.status === "pending" && <div className="ops-action-row"><button className="ops-button-secondary" disabled={busy} onClick={() => review("reject")}>반려</button><button className="ops-button-primary" disabled={busy} onClick={() => review("approve")}>{busy ? "저장 중…" : "점주 승인"}</button></div>}
        {selected.status === "active" && <div className="ops-note-callout">점주 권한이 활성화됐어요. 카페 목록에서 카페 공개 상태를 별도로 관리할 수 있어요.</div>}
      </article>}</div> : error ? null : <Empty title={status === "pending" ? "검토할 신청이 없어요" : "신청 내역이 없어요"} body="점주가 카카오 장소를 선택하고 권한을 신청하면 이곳에서 확인할 수 있어요." />}
  </section>;
}

function AdminMembersPage({ currentUser }) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [members, setMembers] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busyId, setBusyId] = useState("");
  const selected = members.find((member) => member.id === selectedId) || null;

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (role) params.set("role", role);
      if (status) params.set("status", status);
      apiRequest(`/admin/members${params.size ? `?${params}` : ""}`).then(({ members: rows }) => {
        if (cancelled) return;
        setMembers(rows || []);
        setSelectedId((current) => rows?.some((member) => member.id === current) ? current : rows?.[0]?.id || "");
      }).catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message);
          setMembers([]);
          setSelectedId("");
        }
      })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [search, role, status, revision]);

  async function setMemberStatus(member, nextStatus) {
    setBusyId(member.id);
    setError("");
    try {
      await apiRequest(`/admin/members/${member.id}`, { method: "PATCH", body: { status: nextStatus } });
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyId(""); }
  }

  return <section><PageTitle title="회원 관리" lead="점주와 일반 회원의 계정 상태를 확인하고 접근을 관리해요." />
    <div className="ops-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="이름이나 이메일 검색" label="회원 검색" /><Select label="회원 유형" value={role} onChange={setRole} options={[{ value: "", label: "모든 회원" }, { value: "owner", label: "점주" }, { value: "customer", label: "일반 회원" }]} /><Select label="계정 상태" value={status} onChange={setStatus} options={[{ value: "", label: "모든 상태" }, { value: "active", label: "활성" }, { value: "pending", label: "대기" }, { value: "suspended", label: "정지" }]} /></div>
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    <div className="ops-member-layout"><section className="ops-list-panel"><div className="ops-panel-head"><strong>회원 목록</strong><span>{loading ? "불러오는 중" : `${members.length}명`}</span></div>
      {loading ? <LoadingLine label="회원 정보를 불러오고 있어요…" /> : members.length ? <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>회원</th><th>유형</th><th>관리 카페</th><th>가입 상태</th></tr></thead><tbody>{members.map((member) => <tr key={member.id} className={selectedId === member.id ? "selected" : ""}><td data-label="회원"><button className="ops-row-name" aria-pressed={selectedId === member.id} onClick={() => setSelectedId(member.id)}><strong>{member.name}</strong><small>{member.email}</small></button></td><td data-label="유형">{roleNames[member.role] || member.role}</td><td data-label="관리 카페">{member.cafeCount || 0}곳</td><td data-label="가입 상태"><Badge status={member.status} /></td></tr>)}</tbody></table></div> : error ? null : <Empty title="회원이 없어요" body="검색어와 필터를 바꾸거나 가입 회원이 생길 때까지 기다려 주세요." />}
    </section>{selected && <aside className="ops-detail-panel" aria-label="선택한 회원 정보"><div className="ops-detail-head"><div><h2>{selected.name}</h2><p>{selected.email}</p></div><Badge status={selected.status} /></div><div className="ops-facts"><div><span>회원 유형</span><strong>{roleNames[selected.role]}</strong></div><div><span>관리 카페</span><strong>{selected.cafeCount || 0}곳</strong></div><div><span>가입일</span><strong>{new Date(selected.createdAt).toLocaleDateString("ko-KR")}</strong></div></div>
      {selected.role !== "admin" && selected.id !== currentUser.id && <div className="ops-detail-actions"><div><span>계정 접근</span><strong>{selected.status === "suspended" ? "정지됨" : "사용 가능"}</strong></div>{selected.status === "suspended" ? <button className="ops-button-primary" disabled={busyId === selected.id} onClick={() => setMemberStatus(selected, "active")}>{busyId === selected.id ? "처리 중…" : "계정 활성화"}</button> : <button className="ops-button-secondary" disabled={busyId === selected.id} onClick={() => setMemberStatus(selected, "suspended")}>{busyId === selected.id ? "처리 중…" : "계정 정지"}</button>}</div>}
      <p className="ops-inline-hint">점주 관리 권한은 회원 상태와 별도로 점주 승인 메뉴에서 관리해요.</p>
    </aside>}</div>
  </section>;
}

function AdminBeanPage({ onNavigate }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [beans, setBeans] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const selected = beans.find((bean) => bean.id === selectedId) || null;

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      apiRequest(`/admin/beans${params.size ? `?${params}` : ""}`).then(({ beans: rows }) => {
        if (cancelled) return;
        setBeans(rows || []);
        setSelectedId((current) => rows?.some((bean) => bean.id === current) ? current : rows?.[0]?.id || "");
      }).catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message);
          setBeans([]);
          setSelectedId("");
        }
      })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [search, status, revision]);

  async function setBeanStatus(nextStatus) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/beans/${selected.id}`, { method: "PATCH", body: { status: nextStatus } });
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function setCafeLink(cafe, method) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/cafes/${cafe.id}/beans/${selected.id}`, { method });
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return <section><PageTitle title="상품 관리" lead="점주가 등록한 원두와 콜드브루 원액을 검토하고 공개 상태를 관리해요." action={<button className="ops-button-secondary" onClick={() => onNavigate("cafes")}>카페 목록<Icon name="arrow" size={15} /></button>} />
    <div className="ops-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="상품명, 향미, 제조원, 점주 검색" label="상품 검색" /><Select label="상품 공개 상태" value={status} onChange={setStatus} options={[{ value: "", label: "모든 상태" }, { value: "draft", label: "검토 대기" }, { value: "published", label: "공개" }, { value: "archived", label: "보관" }]} /></div>
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    <div className="ops-member-layout"><section className="ops-list-panel"><div className="ops-panel-head"><strong>상품 목록</strong><span>{loading ? "불러오는 중" : `${beans.length}종`}</span></div>{loading ? <LoadingLine label="상품 정보를 불러오고 있어요…" /> : beans.length ? <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>상품</th><th>점주</th><th>가격</th><th>연결</th><th>상태</th></tr></thead><tbody>{beans.map((bean) => <tr key={bean.id} className={selectedId === bean.id ? "selected" : ""}><td data-label="상품"><button className="ops-row-name" aria-pressed={selectedId === bean.id} onClick={() => setSelectedId(bean.id)}><strong>{bean.name}</strong><small>{bean.productType === "cold_brew" ? "콜드브루 원액" : "원두"} · {bean.roaster || "제조원 미등록"}</small></button></td><td data-label="점주">{bean.owner?.name || "점주 정보 없음"}<small className="ops-table-sub">{bean.owner?.email || ""}</small></td><td data-label="가격">{formatKrw(bean.price)}</td><td data-label="연결">{bean.cafes?.length || 0}곳</td><td data-label="상태"><Badge status={bean.status} /></td></tr>)}</tbody></table></div> : error ? null : <Empty title="등록된 상품이 없어요" body="점주가 원두나 콜드브루 원액을 작성하면 검토 목록에 표시돼요." />}</section>
      {selected && <aside className="ops-detail-panel" aria-label="선택한 상품 정보"><div className="ops-detail-head"><div><h2>{selected.name}</h2><p>{selected.productType === "cold_brew" ? "콜드브루 원액" : "원두"} · {selected.roaster || "제조원 미등록"}</p></div><Badge status={selected.status} /></div><div className="ops-bean-photo">{selected.image ? <img src={selected.image} alt="" /> : <Icon name="bean" size={30} />}</div>
        {selected.description && <p className="ops-bean-notes">{selected.description}</p>}
        <div className="ops-facts">
          <div><span>향</span><strong>{selected.aroma || "미등록"}</strong></div><div><span>향미</span><strong>{selected.flavor || selected.notes || "미등록"}</strong></div>
          {selected.productType === "cold_brew" ? <div><span>용량 / 가격</span><strong>{selected.volumeMl ? `${selected.volumeMl}ml` : "용량 미등록"} · {formatKrw(selected.price)}</strong></div> : <><div><span>산지</span><strong>{selected.origin || "미등록"}</strong></div><div><span>가공 방식</span><strong>{selected.process || "미등록"}</strong></div><div><span>로스팅</span><strong>{selected.roastProfile || "미등록"}</strong></div><div><span>중량 / 가격</span><strong>{selected.weightGrams ? `${selected.weightGrams}g` : "중량 미등록"} · {formatKrw(selected.price)}</strong></div></>}
          <div><span>점주</span><strong>{selected.owner?.name || "미등록"}</strong></div>
        </div>
        {selected.status === "draft" ? <button className="ops-button-primary ops-button-wide" disabled={busy} onClick={() => setBeanStatus("published")}>{busy ? "처리 중…" : "상품 공개 승인"}</button> : selected.status === "published" ? <button className="ops-button-secondary ops-button-wide" disabled={busy} onClick={() => setBeanStatus("draft")}>{busy ? "처리 중…" : "공개 중단"}</button> : <button className="ops-button-primary ops-button-wide" disabled={busy} onClick={() => setBeanStatus("draft")}>{busy ? "처리 중…" : "검토 대기함으로 이동"}</button>}
        {selected.cafes?.length > 0 && <div className="ops-detail-section"><div className="ops-section-heading"><h3>카페 연결 요청</h3></div><ul className="ops-linked-list">{selected.cafes.map((cafe) => <li key={cafe.id}><span><strong>{cafe.name}</strong><small>{cafe.address || "주소 미등록"} · {statusLabel(cafe.status)}</small></span><div className="ops-link-review"><Badge status={cafe.linkStatus} /><button className="ops-button-secondary" disabled={busy} onClick={() => setCafeLink(cafe, cafe.linkStatus === "active" ? "DELETE" : "PUT")}>{busy ? "처리 중…" : cafe.linkStatus === "active" ? "해제" : "연결 승인"}</button></div></li>)}</ul></div>}
      </aside>}</div>
  </section>;
}

function AdminPaymentsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [payments, setPayments] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [note, setNote] = useState("");
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const selected = payments.find((payment) => payment.id === selectedId) || null;

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      apiRequest(`/admin/payments${params.size ? `?${params}` : ""}`).then((response) => {
        if (cancelled) return;
        setPayments(response.payments || []);
        setGatewayConfigured(Boolean(response.gatewayConfigured));
        setSelectedId((current) => response.payments?.some((payment) => payment.id === current) ? current : response.payments?.[0]?.id || "");
      }).catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message);
          setPayments([]);
          setSelectedId("");
        }
      })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [search, status, revision]);

  useEffect(() => setNote(selected?.note || ""), [selected?.id]);

  async function saveNote() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/admin/payments/${selected.id}`, { method: "PATCH", body: { note } });
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return <section><PageTitle title="결제 기록" lead="결제사가 기록을 제공하면 상태와 관리자 메모를 확인할 수 있어요." />
    <div className="ops-gateway-note"><Icon name="credit" /><div><strong>{gatewayConfigured ? "결제사 연결됨" : "결제사 연결 전"}</strong><p>{gatewayConfigured ? "결제 기록을 조회하고 있어요. 승인, 취소, 환불은 결제사 시스템에서 처리해 주세요." : "현재는 결제 요청을 받지 않아요. 결제사 연동 후 검증된 내역이 이 목록에 표시됩니다."}</p></div></div>
    <div className="ops-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="주문 번호, 거래 ID, 회원 이메일 검색" label="결제 기록 검색" /><Select label="결제 상태" value={status} onChange={setStatus} options={[{ value: "", label: "모든 상태" }, { value: "pending", label: "대기" }, { value: "approved", label: "승인" }, { value: "refund_requested", label: "환불 요청" }, { value: "refunded", label: "환불 완료" }, { value: "cancelled", label: "취소" }, { value: "failed", label: "실패" }]} /></div>
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    <div className="ops-member-layout"><section className="ops-list-panel"><div className="ops-panel-head"><strong>결제 내역</strong><span>{loading ? "불러오는 중" : `${payments.length}건`}</span></div>{loading ? <LoadingLine label="결제 기록을 불러오고 있어요…" /> : payments.length ? <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>주문</th><th>결제사</th><th>회원</th><th>금액</th><th>상태</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id} className={selectedId === payment.id ? "selected" : ""}><td data-label="주문"><button className="ops-row-name" aria-pressed={selectedId === payment.id} onClick={() => setSelectedId(payment.id)}><strong>{payment.orderReference}</strong><small>{new Date(payment.createdAt).toLocaleString("ko-KR")}</small></button></td><td data-label="결제사">{payment.provider}</td><td data-label="회원">{payment.customerEmail || "회원 정보 없음"}</td><td data-label="금액">{formatKrw(payment.amount)}</td><td data-label="상태"><Badge status={payment.status} /></td></tr>)}</tbody></table></div> : error ? null : <Empty title="결제 기록이 없어요" body={gatewayConfigured ? "검색 조건을 바꾸거나 결제사가 새 기록을 보내면 이곳에서 확인할 수 있어요." : "실제 결제를 처리하는 기능은 아직 연결되지 않았어요."} />}</section>
      {selected && <aside className="ops-detail-panel" aria-label="선택한 결제 정보"><div className="ops-detail-head"><div><h2>{selected.orderReference}</h2><p>{selected.provider} · {selected.transactionId}</p></div><Badge status={selected.status} /></div><div className="ops-facts"><div><span>결제 금액</span><strong>{formatKrw(selected.amount)}</strong></div><div><span>회원</span><strong>{selected.customerEmail || "회원 정보 없음"}</strong></div><div><span>기록 일시</span><strong>{new Date(selected.createdAt).toLocaleString("ko-KR")}</strong></div></div><Field label="관리자 메모" value={note} onChange={(event) => setNote(event.target.value)} type="textarea" placeholder="확인 내용이나 문의 처리 내용을 기록해요." rows={3} /><button className="ops-button-primary ops-button-wide" disabled={busy} onClick={saveNote}>{busy ? "저장 중…" : "메모 저장"}</button><p className="ops-inline-hint">결제 상태 변경과 취소·환불은 결제사 연동 후 처리할 수 있어요.</p></aside>}</div>
  </section>;
}

function bannerStatusText(status) {
  return status === "inactive" ? "새 배너로 교체됨" : statusNames[status] || "상태 확인";
}

function AdminBannerAdsPage() {
  const [status, setStatus] = useState("pending");
  const [bannerAds, setBannerAds] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const selected = bannerAds.find((banner) => banner.id === selectedId) || bannerAds[0] || null;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest("/admin/banner-ads?status=" + status).then(({ bannerAds: rows }) => {
      if (cancelled) return;
      setBannerAds(rows || []);
      setSelectedId((current) => rows?.some((banner) => banner.id === current) ? current : rows?.[0]?.id || "");
      setNote(rows?.find((banner) => banner.id === selectedId)?.reviewNote || "");
    }).catch((requestError) => {
      if (!cancelled) {
        setError(requestError.message);
        setBannerAds([]);
        setSelectedId("");
      }
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [status, revision]);

  async function review(decision) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/admin/banner-ads/" + selected.id, { method: "PATCH", body: { decision, note } });
      setRevision((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="ops-banner-admin">
    <PageTitle title="배너 광고" lead="점주가 신청한 가로형 배너 이미지를 확인하고 공개 여부를 결정해요." action={<Select label="배너 광고 상태" value={status} onChange={setStatus} options={[{ value: "pending", label: "검토 대기" }, { value: "approved", label: "승인" }, { value: "rejected", label: "반려" }, { value: "inactive", label: "교체됨" }]} />} />
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {loading ? <LoadingLine label="배너 광고 신청을 불러오고 있어요…" /> : bannerAds.length ? <div className="ops-banner-admin-layout">
      <ul className="ops-banner-review-list" aria-label="배너 광고 신청 목록">{bannerAds.map((banner) => <li key={banner.id}>
        <button type="button" className={selected?.id === banner.id ? "selected" : ""} aria-pressed={selected?.id === banner.id} onClick={() => { setSelectedId(banner.id); setNote(banner.reviewNote || ""); }}>
          <img src={resourceUrl(banner.imageUrl)} crossOrigin="use-credentials" alt="" loading="lazy" />
          <span><strong>{banner.cafeName}</strong><small>{banner.requester?.name} · {banner.requester?.email}</small><small>{new Date(banner.requestedAt).toLocaleString("ko-KR")}</small></span>
          <Badge status={banner.status}>{bannerStatusText(banner.status)}</Badge>
        </button>
      </li>)}</ul>
      {selected && <article className="ops-banner-review-detail">
        <div className="ops-detail-head"><div><h2>{selected.cafeName}</h2><p>{selected.cafeAddress || "주소 미등록"}</p></div><Badge status={selected.status}>{bannerStatusText(selected.status)}</Badge></div>
        <div className="ops-banner-review-image"><img src={resourceUrl(selected.imageUrl)} crossOrigin="use-credentials" alt={selected.cafeName + " 배너 광고 신청 이미지"} /></div>
        <div className="ops-facts">
          <div><span>신청자</span><strong>{selected.requester?.name || "정보 없음"}</strong></div>
          <div><span>계정</span><strong>{selected.requester?.email || "정보 없음"}</strong></div>
          <div><span>이미지 크기</span><strong>{selected.imageWidth} × {selected.imageHeight}px · {Number((selected.imageWidth / selected.imageHeight).toFixed(2))}:1</strong></div>
          <div><span>신청 일시</span><strong>{new Date(selected.requestedAt).toLocaleString("ko-KR")}</strong></div>
          {selected.reviewedAt && <div><span>검토 일시</span><strong>{new Date(selected.reviewedAt).toLocaleString("ko-KR")}</strong></div>}
        </div>
        {selected.reviewNote && selected.status !== "pending" && <div className="ops-note-callout">{selected.reviewNote}</div>}
        {selected.status === "pending" && <>
          <Field label="검토 메모 또는 반려 사유" value={note} onChange={(event) => setNote(event.target.value)} type="textarea" placeholder="반려할 경우 사유를 적어 주세요." rows={3} />
          <div className="ops-action-row"><button type="button" className="ops-button-secondary" disabled={busy} onClick={() => review("reject")}>반려</button><button type="button" className="ops-button-primary" disabled={busy} onClick={() => review("approve")}>{busy ? "처리 중…" : "배너 승인"}</button></div>
        </>}
      </article>}
    </div> : error ? null : <Empty title="배너 광고 신청이 없어요" body="점주가 가로형 이미지를 제출하면 이곳에서 확인할 수 있어요." />}
  </section>;
}

function AdminOverview({ onNavigate }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest("/admin/overview").then((value) => { if (!cancelled) setSummary(value); })
      .catch((requestError) => { if (!cancelled) { setError(requestError.message); setSummary(null); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  return <section><PageTitle title="운영 현황" lead="검토가 필요한 카페와 운영 기록을 찾아보세요." />
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {loading ? <LoadingLine /> : summary && <div className="ops-overview-list">
      <button onClick={() => onNavigate("claims")}><span><Icon name="check" /><strong>점주 승인 요청</strong></span><b>{summary.ownerRequests}</b><small>대기 중인 신청</small><Icon name="arrow" size={15} /></button>
      <button onClick={() => onNavigate("cafes")}><span><Icon name="store" /><strong>카페 검토</strong></span><b>{summary.cafeReviews}</b><small>공개 검토 중인 카페</small><Icon name="arrow" size={15} /></button>
      <button onClick={() => onNavigate("banner-ads")}><span><Icon name="megaphone" /><strong>배너 광고 검토</strong></span><b>{summary.bannerAds}</b><small>검토 대기 중인 광고</small><Icon name="arrow" size={15} /></button>
      <button onClick={() => onNavigate("members")}><span><Icon name="users" /><strong>관리 회원</strong></span><b>{summary.members}</b><small>점주와 일반 회원</small><Icon name="arrow" size={15} /></button>
      <button onClick={() => onNavigate("payments")}><span><Icon name="credit" /><strong>결제 확인</strong></span><b>{summary.paymentAttention}</b><small>대기 또는 환불 요청 기록</small><Icon name="arrow" size={15} /></button>
    </div>}
    <div className="ops-overview-foot">고객 화면에는 카카오 장소와 점주가 공개한 정보만 표시돼요. 결제는 PG 연동 전까지 접수하지 않습니다.</div>
  </section>;
}

function OwnerCafePage({ onNavigate }) {
  const [cafes, setCafes] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [showClaim, setShowClaim] = useState(false);
  const [claimPlace, setClaimPlace] = useState(null);
  const [claimBusy, setClaimBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const selected = cafes.find((cafe) => cafe.id === selectedId) || null;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest("/owner/cafes").then(({ cafes: rows }) => {
      if (cancelled) return;
      setCafes(rows || []);
      setSelectedId((current) => rows?.some((cafe) => cafe.id === current) ? current : rows?.[0]?.id || "");
    }).catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  async function submitClaim(place) {
    setClaimBusy(true);
    setError("");
    try {
      await apiRequest("/owner/claims", { method: "POST", body: { place: { kakaoPlaceId: place.kakaoId, name: place.name, category: place.category, address: place.address, roadAddress: place.roadAddress, phone: place.phone, latitude: place.latitude, longitude: place.longitude, placeUrl: place.placeUrl } } });
      setShowClaim(false);
      setNotice("카페 관리 신청을 보냈어요. 관리자 확인이 끝나면 상태가 바뀝니다.");
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setClaimBusy(false); }
  }

  return <section><PageTitle title="내 카페" lead="카카오 장소에 연결된 내 카페 정보를 관리해요." action={<button className="ops-button-primary" onClick={() => setShowClaim((current) => !current)}><Icon name="plus" size={16} />카페 추가 신청</button>} />
    {notice && <div className="ops-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="알림 닫기"><Icon name="close" size={15} /></button></div>}
    {showClaim && <section className="ops-claim-panel"><div className="ops-section-heading"><h2>관리할 카페 찾기</h2><button onClick={() => { setShowClaim(false); setClaimPlace(null); }} aria-label="카페 검색 닫기"><Icon name="close" /></button></div><PlacePicker selected={claimPlace} onSelect={setClaimPlace} /><p className="ops-inline-hint">카카오 장소를 선택한 뒤 관리 신청을 보내 주세요. 관리자 확인이 끝나면 카페가 계정에 연결돼요.</p><button className="ops-button-primary" disabled={!claimPlace || claimBusy} onClick={() => claimPlace && submitClaim(claimPlace)}>{claimBusy ? "신청 중…" : "이 카페 관리 신청"}</button></section>}
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {loading && !cafes.length ? <LoadingLine label="내 카페를 불러오고 있어요…" /> : cafes.length ? <div className="ops-owner-cafe-layout"><nav className="ops-owner-cafe-list" aria-label="내 카페 목록">{cafes.map((cafe) => <button className={selected?.id === cafe.id ? "selected" : ""} key={cafe.id} onClick={() => setSelectedId(cafe.id)}><span><strong>{cafe.name}</strong><small>{cafe.roadAddress || cafe.address}</small></span><Badge status={cafe.membershipStatus} /></button>)}</nav>
      {selected && <OwnerCafeEditor key={selected.id} cafe={selected} onSaved={() => setRevision((value) => value + 1)} onManageBeans={() => onNavigate("beans")} />}</div> : !showClaim && <Empty title="연결된 카페가 없어요" body="카카오 장소에서 본인 카페를 찾아 관리 권한을 신청해 주세요." action={() => setShowClaim(true)} actionLabel="카페 찾기" />}
  </section>;
}

function OwnerBannerAdsPage() {
  const [cafes, setCafes] = useState([]);
  const [bannerAds, setBannerAds] = useState([]);
  const [selectedCafeId, setSelectedCafeId] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [imageError, setImageError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const eligibleCafes = cafes.filter((cafe) => cafe.membershipStatus === "active" && cafe.status === "published");
  const selectedCafe = eligibleCafes.find((cafe) => cafe.id === selectedCafeId) || eligibleCafes[0] || null;
  const hasPending = bannerAds.some((banner) => banner.cafeId === selectedCafe?.id && banner.status === "pending");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([apiRequest("/owner/cafes"), apiRequest("/owner/banner-ads")]).then(([cafeResponse, bannerResponse]) => {
      if (cancelled) return;
      const cafeRows = cafeResponse.cafes || [];
      setCafes(cafeRows);
      setBannerAds(bannerResponse.bannerAds || []);
      setSelectedCafeId((current) => cafeRows.some((cafe) => cafe.id === current && cafe.status === "published" && cafe.membershipStatus === "active")
        ? current
        : cafeRows.find((cafe) => cafe.status === "published" && cafe.membershipStatus === "active")?.id || "");
    }).catch((requestError) => {
      if (!cancelled) setError(requestError.message);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function selectImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");
    setImageError("");
    if (!file) return;
    setImageFile(null);
    setPreviewUrl("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageError("JPG, PNG 또는 WebP 이미지로 첨부해 주세요.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError("배너 이미지는 5MB 이하로 첨부해 주세요.");
      return;
    }
    const imageUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = image;
      if (width < 600 || width > 12000 || height > 6000) {
        URL.revokeObjectURL(imageUrl);
        setImageFile(null);
        setPreviewUrl("");
        setImageError("가로 600~12,000px, 세로 6,000px 이하 이미지로 첨부해 주세요.");
      } else if (width < height * 2) {
        URL.revokeObjectURL(imageUrl);
        setImageFile(null);
        setPreviewUrl("");
        setImageError("배너 이미지는 가로가 세로의 2배 이상이어야 해요.");
      } else {
        setImageFile(file);
        setPreviewUrl(imageUrl);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);
      setImageFile(null);
      setPreviewUrl("");
      setImageError("이미지 파일을 읽지 못했어요. 원본 이미지를 다시 첨부해 주세요.");
    };
    image.src = imageUrl;
  }

  async function submit(event) {
    event.preventDefault();
    if (!selectedCafe || !imageFile || hasPending) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const image = { mimeType: imageFile.type, size: imageFile.size, dataUrl: await readFileAsDataUrl(imageFile) };
      await apiRequest("/owner/cafes/" + selectedCafe.id + "/banner-ads", { method: "POST", body: { image } });
      setImageFile(null);
      setPreviewUrl("");
      setImageError("");
      setNotice("배너 광고 신청을 보냈어요. 관리자 승인 후 고객 화면에 공개돼요.");
      setRevision((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="ops-banner-owner">
    <PageTitle title="배너 광고 신청" lead="카페를 알릴 가로형 이미지 광고를 제출하고 검토 상태를 확인해요." />
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {notice && <div className="ops-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="알림 닫기"><Icon name="close" size={15} /></button></div>}
    {loading ? <LoadingLine label="신청 가능한 카페와 광고를 불러오고 있어요…" /> : <>
      {eligibleCafes.length ? <form className="ops-banner-owner-form" onSubmit={submit}>
        <div className="ops-banner-owner-copy"><span className="ops-banner-label">이미지 규격</span><h2>가로가 긴 배너로 카페를 소개해요</h2><p>이미지는 가로:세로 2:1 이상, 가로 600~12,000px, 세로 6,000px 이하로 준비해 주세요. 1200×400px를 권장해요.</p></div>
        <label className="ops-field" htmlFor="owner-banner-cafe"><span>광고할 카페</span><select id="owner-banner-cafe" value={selectedCafe?.id || ""} onChange={(event) => setSelectedCafeId(event.target.value)}>{eligibleCafes.map((cafe) => <option key={cafe.id} value={cafe.id}>{cafe.name}</option>)}</select><small>공개 승인된 카페만 광고를 신청할 수 있어요.</small></label>
        <label className="ops-field ops-banner-file" htmlFor="owner-banner-image"><span>배너 이미지</span><input id="owner-banner-image" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={selectImage} disabled={busy || hasPending} /><small>JPG, PNG 또는 WebP · 최대 5MB · 가로:세로 2:1 이상</small></label>
        {imageError && <p className="ops-business-document-error" role="alert">{imageError}</p>}
        {previewUrl && <div className="ops-banner-owner-preview"><img src={previewUrl} alt="선택한 배너 이미지 미리보기" /><span>{imageFile?.name} · {imageFile ? (imageFile.size / 1024 / 1024).toFixed(2) + "MB" : ""}</span></div>}
        {hasPending && <p className="ops-note-callout">이 카페의 광고 신청을 관리자가 검토하고 있어요. 검토가 끝나면 새 이미지를 신청할 수 있어요.</p>}
        <button className="ops-button-primary" type="submit" disabled={busy || !imageFile || Boolean(imageError) || hasPending}>{busy ? "신청 중…" : "배너 광고 신청"}</button>
      </form> : <div className="ops-banner-owner-empty"><Empty title="신청 가능한 카페가 없어요" body="카페 관리 권한과 카페 공개 승인이 완료되면 배너 광고를 신청할 수 있어요." /></div>}
      <section className="ops-banner-history" aria-labelledby="owner-banner-history-heading">
        <div className="ops-section-heading"><h2 id="owner-banner-history-heading">광고 신청 내역</h2><span>{bannerAds.length}건</span></div>
        {bannerAds.length ? <ul>{bannerAds.map((banner) => <li key={banner.id}>
          <img src={resourceUrl(banner.imageUrl)} crossOrigin="use-credentials" alt="" loading="lazy" />
          <div><strong>{banner.cafeName}</strong><small>{new Date(banner.requestedAt).toLocaleString("ko-KR")}</small>{banner.reviewNote && <p>{banner.reviewNote}</p>}</div>
          <Badge status={banner.status}>{bannerStatusText(banner.status)}</Badge>
        </li>)}</ul> : <p className="ops-inline-hint">아직 신청한 배너 광고가 없어요.</p>}
      </section>
    </>}
  </section>;
}

function OwnerMenuPage({ onNavigate }) {
  const [cafes, setCafes] = useState([]);
  const [selectedCafeId, setSelectedCafeId] = useState("");
  const [selectedMenuId, setSelectedMenuId] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const createdMenuId = useRef("");
  const managedCafes = cafes.filter((cafe) => cafe.membershipStatus === "active");
  const selectedCafe = managedCafes.find((cafe) => cafe.id === selectedCafeId) || null;
  const menus = selectedCafe?.menus || [];
  const selectedMenu = menus.find((menu) => menu.id === selectedMenuId) || null;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest("/owner/cafes").then(({ cafes: rows }) => {
      if (cancelled) return;
      const cafeRows = rows || [];
      const activeRows = cafeRows.filter((cafe) => cafe.membershipStatus === "active");
      setCafes(cafeRows);
      setSelectedCafeId((current) => activeRows.some((cafe) => cafe.id === current) ? current : activeRows[0]?.id || "");
      const allMenus = activeRows.flatMap((cafe) => cafe.menus || []);
      setSelectedMenuId((current) => allMenus.some((menu) => menu.id === current) ? current : allMenus[0]?.id || "");
      if (createdMenuId.current && allMenus.some((menu) => String(menu.id) === createdMenuId.current)) {
        createdMenuId.current = "";
        setIsNew(false);
      }
    }).catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  function selectCafe(cafeId) {
    createdMenuId.current = "";
    setSelectedCafeId(cafeId);
    const nextCafe = managedCafes.find((cafe) => cafe.id === cafeId);
    setSelectedMenuId(nextCafe?.menus?.[0]?.id || "");
    setIsNew(false);
  }

  async function saveMenu(form) {
    if (!selectedCafe) throw new Error("먼저 메뉴를 등록할 카페를 선택해 주세요.");
    if (isNew) {
      const { menu } = await apiRequest(`/owner/cafes/${selectedCafe.id}/menus`, { method: "POST", body: form });
      createdMenuId.current = String(menu.id);
      setSelectedMenuId(menu.id);
    } else if (selectedMenu) {
      await apiRequest(`/owner/cafes/${selectedCafe.id}/menus/${selectedMenu.id}`, { method: "PATCH", body: form });
    }
    setRevision((value) => value + 1);
  }

  async function deleteMenu() {
    if (!selectedCafe || !selectedMenu) return;
    await apiRequest(`/owner/cafes/${selectedCafe.id}/menus/${selectedMenu.id}`, { method: "DELETE" });
    createdMenuId.current = "";
    setSelectedMenuId("");
    setIsNew(false);
    setRevision((value) => value + 1);
  }

  function startNewMenu() {
    createdMenuId.current = "";
    setSelectedMenuId("");
    setIsNew(true);
  }

  return <section className="ops-owner-menus">
    <PageTitle title="메뉴 관리" lead="메뉴를 저장하면 공개돼요. 카페가 아직 공개되지 않았다면 카페 공개 후 고객에게 보여요." action={<div className="ops-toolbar-inline">{managedCafes.length > 0 && <Select label="메뉴를 관리할 카페" value={selectedCafeId} onChange={selectCafe} options={managedCafes.map((cafe) => ({ value: cafe.id, label: cafe.name }))} />}<button className="ops-button-primary" onClick={startNewMenu} disabled={!selectedCafe}><Icon name="plus" size={16} />메뉴 추가</button></div>} />
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {loading && !cafes.length ? <LoadingLine label="카페 메뉴를 불러오고 있어요…" /> : managedCafes.length ? <div className="ops-member-layout ops-menu-layout">
      <section className="ops-list-panel"><div className="ops-panel-head"><strong>{selectedCafe?.name || "메뉴 목록"}</strong><span>{menus.length}개</span></div>
        {menus.length ? <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>메뉴</th><th>가격</th><th>공개 상태</th></tr></thead><tbody>{menus.map((menu) => <tr key={menu.id} className={!isNew && selectedMenuId === menu.id ? "selected" : ""}>
          <td data-label="메뉴"><button className="ops-row-name" aria-pressed={!isNew && selectedMenuId === menu.id} onClick={() => { createdMenuId.current = ""; setIsNew(false); setSelectedMenuId(menu.id); }}><strong>{menu.name}</strong><small>{menu.category || "분류 미등록"}</small></button></td>
          <td data-label="가격">{menu.price === null ? "가격 미등록" : formatKrw(menu.price)}</td>
          <td data-label="공개 상태"><Badge status={menu.status} /></td>
        </tr>)}</tbody></table></div> : <Empty title="등록한 메뉴가 없어요" body="메뉴 이름과 설명을 입력해 보세요. 공개 카페는 저장 후 고객에게 바로 보여요." action={startNewMenu} actionLabel="첫 메뉴 등록" />}
      </section>
      {(isNew || selectedMenu) && <OwnerMenuEditor key={selectedCafeId} menu={isNew ? null : selectedMenu} cafe={selectedCafe} onSave={saveMenu} onDelete={deleteMenu} />}
    </div> : <Empty title="먼저 카페 관리 권한을 승인받아 주세요" body="관리 권한이 활성화되면 해당 카페의 메뉴를 등록할 수 있어요." action={() => onNavigate("cafes")} actionLabel="내 카페 보기" />}
  </section>;
}

function toHoursText(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

function OwnerCafeEditor({ cafe, onSaved, onManageBeans }) {
  const profile = cafe.pendingProfileChange || cafe;
  const canManage = cafe.membershipStatus === "active";
  const multiplierId = useId();
  const photoInputRef = useRef(null);
  const photoPreviewUrls = useRef(new Set());
  const [intro, setIntro] = useState(profile.description || "");
  const [hours, setHours] = useState(toHoursText(profile.openingHours));
  const [tags, setTags] = useState((profile.tags || []).join(", "));
  const [atmosphereTags, setAtmosphereTags] = useState((profile.atmosphereTags || []).join(", "));
  const [photos, setPhotos] = useState([]);
  const [photoError, setPhotoError] = useState("");
  const [tableCount, setTableCount] = useState(cafe.tableCount ?? "");
  const [crowdMultiplier, setCrowdMultiplier] = useState(String(cafe.crowdMultiplier || 2));
  const [busy, setBusy] = useState(false);
  const [crowdBusy, setCrowdBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [crowdError, setCrowdError] = useState("");
  const [crowdNotice, setCrowdNotice] = useState("");
  useEffect(() => () => {
    photoPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    photoPreviewUrls.current.clear();
  }, []);

  useEffect(() => {
    const currentProfile = cafe.pendingProfileChange || cafe;
    photoPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    photoPreviewUrls.current.clear();
    setIntro(currentProfile.description || "");
    setHours(toHoursText(currentProfile.openingHours));
    setTags((currentProfile.tags || []).join(", "));
    setAtmosphereTags((currentProfile.atmosphereTags || []).join(", "));
    setPhotos((currentProfile.images || cafe.images || []).map((image, index) => ({
      key: `saved-${image.position ?? index}`,
      file: null,
      url: resourceUrl(image.url),
      name: `등록 사진 ${index + 1}`,
    })));
    setPhotoError("");
    setTableCount(cafe.tableCount ?? "");
    setCrowdMultiplier(String(cafe.crowdMultiplier || 2));
  }, [cafe.id, cafe.pendingProfileChange?.id, cafe.pendingProfileChange?.updatedAt]);

  function selectCafePhotos(event) {
    const selected = [...(event.target.files || [])];
    setPhotoError("");
    if (photos.length + selected.length > 5) {
      setPhotoError("카페 사진은 최대 5장까지 등록할 수 있어요.");
      event.target.value = "";
      return;
    }
    const invalid = selected.find((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024);
    if (invalid) {
      setPhotoError("JPG, PNG 또는 WebP 사진을 한 장당 2MB 이하로 첨부해 주세요.");
      event.target.value = "";
      return;
    }
    const added = selected.map((file, index) => {
      const url = URL.createObjectURL(file);
      photoPreviewUrls.current.add(url);
      return { key: `new-${Date.now()}-${index}`, file, url, name: file.name };
    });
    setPhotos((current) => [...current, ...added]);
    event.target.value = "";
  }

  function removeCafePhoto(key) {
    const photo = photos.find((item) => item.key === key);
    if (photo?.file && photoPreviewUrls.current.has(photo.url)) {
      URL.revokeObjectURL(photo.url);
      photoPreviewUrls.current.delete(photo.url);
    }
    setPhotos((current) => current.filter((item) => item.key !== key));
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const images = [];
      for (const photo of photos) images.push(await cafePhotoPayload(photo));
      await apiRequest(`/owner/cafes/${cafe.id}`, { method: "PATCH", body: {
        intro,
        openingHours: hours.trim() || null,
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        atmosphereTags: atmosphereTags.split(",").map((tag) => tag.trim()).filter(Boolean),
        images,
      } });
      setNotice("변경 요청을 보냈어요. 관리자 승인 후 고객 화면에 반영돼요.");
      onSaved();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function saveCrowdSettings(event) {
    event.preventDefault();
    setCrowdBusy(true);
    setCrowdError("");
    setCrowdNotice("");
    try {
      await apiRequest(`/owner/cafes/${cafe.id}/crowd-settings`, {
        method: "PATCH",
        body: { tableCount: tableCount.trim() ? Number(tableCount) : null, crowdMultiplier: Number(crowdMultiplier) },
      });
      setCrowdNotice("혼잡도 기준을 저장했어요. 고객 화면에 바로 적용돼요.");
      onSaved();
    } catch (requestError) { setCrowdError(requestError.message); }
    finally { setCrowdBusy(false); }
  }

  return <div className="ops-owner-editor">
    <div className="ops-detail-head"><div><h2>{cafe.name}</h2><p>{cafe.category || "카카오 장소"} · {cafe.address}</p></div><Badge status={cafe.membershipStatus} /></div>
    <div className="ops-owner-status"><Badge status={cafe.status} /><span>{canManage ? cafe.pendingProfileChange ? "정보 변경 요청을 검토 중이에요. 승인 전까지 현재 공개 정보가 유지돼요." : cafe.status === "published" ? "카페가 고객 화면에 공개돼요." : "점주 승인은 완료됐어요. 카페 공개 검토를 기다리고 있어요." : "관리자 승인 후 카페 정보와 원두를 관리할 수 있어요."}</span></div>
    <div className="ops-facts ops-owner-facts"><div><span>장소 주소</span><strong>{cafe.roadAddress || cafe.address || "미등록"}</strong></div><div><span>전화번호</span><strong>{cafe.phone || "미등록"}</strong></div><div><span>장소 ID</span><strong>{cafe.kakaoPlaceId}</strong></div>{safeExternalHttpUrl(cafe.placeUrl) && <div><span>위치 확인</span><strong><a href={safeExternalHttpUrl(cafe.placeUrl)} target="_blank" rel="noreferrer">지도에서 열기</a></strong></div>}</div>
    <form className="ops-detail-section ops-crowd-settings" onSubmit={saveCrowdSettings}>
      <div className="ops-section-heading"><h3>혼잡도 표시 기준</h3><span>저장 후 바로 적용</span></div>
      <p>테이블 수를 등록한 카페만 위치 기반 혼잡도를 표시해요. 비워두면 위치 신호는 제외하고 최근 현장 제보만 표시해요. 등록 시 테이블 수 × 기준 인원을 혼잡 기준으로 사용합니다.</p>
      <div className="ops-crowd-fields">
        <Field label="카페 테이블 수" type="number" value={tableCount} onChange={(event) => setTableCount(event.target.value)} min={1} max={1000} placeholder="예: 12" hint="선택 입력 · 1~1,000개" disabled={!canManage} />
        <label className="ops-field" htmlFor={multiplierId}><span>테이블당 기준 인원</span><select id={multiplierId} className="ops-crowd-select" value={crowdMultiplier} onChange={(event) => setCrowdMultiplier(event.target.value)} disabled={!canManage}><option value="2">테이블 수 × 2명</option><option value="4">테이블 수 × 4명</option></select><small>예: 테이블 12개 × 2명 = 현장 제보 24명부터 혼잡</small></label>
      </div>
      <ErrorLine error={crowdError} />{crowdNotice && <p className="ops-form-success" role="status">{crowdNotice}</p>}
      <div className="ops-action-row"><button className="ops-button-primary" disabled={crowdBusy || !canManage}>{crowdBusy ? "저장 중…" : "혼잡도 기준 저장"}</button></div>
    </form>
    <form className="ops-owner-form" onSubmit={save}><div className="ops-section-heading"><h3>카페 소개</h3><span>{cafe.pendingProfileChange ? "변경 검토 대기" : "점주가 입력하는 정보"}</span></div>
      <Field label="카페 소개" value={intro} onChange={(event) => setIntro(event.target.value)} type="textarea" rows={4} placeholder="카페의 분위기와 커피를 소개해 주세요." disabled={!canManage} />
      <Field label="영업 시간" value={hours} onChange={(event) => setHours(event.target.value)} type="textarea" rows={3} placeholder="예: 매일 10:00–20:00 · 매주 월요일 휴무" hint="휴무일과 브레이크 타임도 함께 적어 주세요." disabled={!canManage} />
      <Field label="태그" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="예: 스페셜티, 핸드드립, 디저트" hint="쉼표로 구분해 최대 20개까지 입력해요." disabled={!canManage} />
      <Field label="카페 분위기" value={atmosphereTags} onChange={(event) => setAtmosphereTags(event.target.value)} placeholder="예: 조용한, 따뜻한 조명, 작업하기 좋은" hint="쉼표로 구분해 최대 10개까지 입력해요. 분위기 추천에 사용돼요." disabled={!canManage} />
      <div className="ops-cafe-photo-editor">
        <label className="ops-field" htmlFor="owner-cafe-photos"><span>카페 사진 <small className="ops-optional-label">선택</small></span><input ref={photoInputRef} id="owner-cafe-photos" type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={selectCafePhotos} disabled={!canManage || busy || photos.length >= 5} /><small>JPG, PNG 또는 WebP · 최대 5장 · 한 장당 2MB</small></label>
        {photos.length > 0 && <div className="ops-cafe-photo-grid">{photos.map((photo, index) => <div className="ops-cafe-photo-item" key={photo.key}><img src={photo.url} alt={`카페 사진 ${index + 1} 미리보기`} /><button type="button" aria-label={`${photo.name} 삭제`} onClick={() => removeCafePhoto(photo.key)} disabled={!canManage || busy}>삭제</button></div>)}</div>}
        <p className="ops-inline-hint">사진과 분위기 정보는 카페 소개 변경과 함께 관리자 검토 후 공개돼요.</p>
        {photoError && <p className="ops-business-document-error" role="alert">{photoError}</p>}
      </div>
      <ErrorLine error={error} />{notice && <p className="ops-form-success" role="status">{notice}</p>}
      <div className="ops-action-row"><button type="button" className="ops-button-secondary" onClick={onManageBeans}>상품 관리<Icon name="arrow" size={14} /></button><button className="ops-button-primary" disabled={busy || !canManage}>{busy ? "저장 중…" : "변경 검토 요청"}</button></div>
    </form>
    <div className="ops-detail-section"><div className="ops-section-heading"><h3>이 카페에 연결한 상품</h3><button onClick={onManageBeans}>상품 편집<Icon name="arrow" size={14} /></button></div>
      {cafe.beans?.length ? <ul className="ops-linked-list">{cafe.beans.map((bean) => <li key={bean.id}><span><strong>{bean.name}</strong><small>{bean.productType === "cold_brew" ? "콜드브루 원액" : "원두"} · {bean.roaster || "제조원 미등록"} · {statusLabel(bean.status)}</small></span><Badge status={bean.linkStatus} /></li>)}</ul> : <p className="ops-muted-line">아직 상품을 연결하지 않았어요.</p>}
    </div>
  </div>;
}

function OwnerBeanPage() {
  const [cafes, setCafes] = useState([]);
  const [beans, setBeans] = useState([]);
  const [selectedCafeId, setSelectedCafeId] = useState("");
  const [selectedBeanId, setSelectedBeanId] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const createdBeanId = useRef("");
  const selectedBean = beans.find((bean) => bean.id === selectedBeanId) || null;
  const managedCafes = cafes.filter((cafe) => cafe.membershipStatus === "active");
  const selectedCafe = managedCafes.find((cafe) => cafe.id === selectedCafeId) || null;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([apiRequest("/owner/cafes"), apiRequest("/owner/beans")]).then(([cafeResponse, beanResponse]) => {
      if (cancelled) return;
      const cafeRows = cafeResponse.cafes || [];
      const beanRows = beanResponse.beans || [];
      setCafes(cafeRows);
      setBeans(beanRows);
      const activeCafeRows = cafeRows.filter((cafe) => cafe.membershipStatus === "active");
      setSelectedCafeId((current) => activeCafeRows.some((cafe) => cafe.id === current) ? current : activeCafeRows[0]?.id || "");
      setSelectedBeanId((current) => beanRows.some((bean) => bean.id === current) ? current : beanRows[0]?.id || "");
      if (createdBeanId.current && beanRows.some((bean) => String(bean.id) === createdBeanId.current)) {
        createdBeanId.current = "";
        setIsNew(false);
      }
    }).catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  function startNewBean() { createdBeanId.current = ""; setIsNew(true); setSelectedBeanId(""); }

  async function saveBean(form) {
    setError("");
    try {
      if (isNew) {
        if (!selectedCafeId) throw new Error("먼저 원두를 연결할 카페를 선택해 주세요.");
        const { bean } = await apiRequest(`/owner/cafes/${selectedCafeId}/beans`, { method: "POST", body: form });
        createdBeanId.current = String(bean.id);
        setSelectedBeanId(bean.id);
      } else if (selectedBean) {
        await apiRequest(`/owner/beans/${selectedBean.id}`, { method: "PATCH", body: form });
      }
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); throw requestError; }
  }

  async function setLink() {
    if (!selectedBean || !selectedCafeId) return;
    const current = selectedBean.cafes?.find((cafe) => cafe.id === selectedCafeId);
    try {
      const method = current && current.linkStatus !== "inactive" ? "DELETE" : "PUT";
      await apiRequest(`/owner/cafes/${selectedCafeId}/beans/${selectedBean.id}`, { method });
      setRevision((value) => value + 1);
    } catch (requestError) { setError(requestError.message); }
  }

  const relationship = selectedBean?.cafes?.find((cafe) => cafe.id === selectedCafeId);
  return <section><PageTitle title="상품 관리" lead="원두와 콜드브루 원액 정보를 작성해 관리 카페에 연결해요." action={<div className="ops-toolbar-inline"><Select label="연결할 카페" value={selectedCafeId} onChange={setSelectedCafeId} options={managedCafes.map((cafe) => ({ value: cafe.id, label: cafe.name }))} /><button className="ops-button-primary" onClick={startNewBean} disabled={!managedCafes.length}><Icon name="plus" size={16} />상품 추가</button></div>} />
    <ErrorLine error={error} onRetry={() => setRevision((value) => value + 1)} />
    {loading && !cafes.length ? <LoadingLine label="내 상품을 불러오고 있어요…" /> : cafes.length ? <div className="ops-member-layout"><section className="ops-list-panel"><div className="ops-panel-head"><strong>내 상품</strong><span>{beans.length}종</span></div>{beans.length ? <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>상품</th><th>카페 연결</th><th>가격</th><th>공개</th></tr></thead><tbody>{beans.map((bean) => {
      const link = bean.cafes?.find((cafe) => cafe.id === selectedCafeId);
      return <tr key={bean.id} className={!isNew && selectedBeanId === bean.id ? "selected" : ""}><td data-label="상품"><button className="ops-row-name" onClick={() => { createdBeanId.current = ""; setIsNew(false); setSelectedBeanId(bean.id); }}><strong>{bean.name}</strong><small>{bean.productType === "cold_brew" ? "콜드브루 원액" : "원두"} · {bean.roaster || "로스터리 미등록"}</small></button></td><td data-label="카페 연결">{link ? statusLabel(link.linkStatus) : "미연결"}</td><td data-label="가격">{formatKrw(bean.price)}</td><td data-label="공개"><Badge status={bean.status} /></td></tr>;
    })}</tbody></table></div> : <Empty title={managedCafes.length ? "등록한 상품이 없어요" : "카페 관리 승인 대기 중이에요"} body={managedCafes.length ? "상품 추가를 눌러 설명, 향미, 용량과 가격을 입력해 주세요." : "관리 권한이 승인되면 상품을 등록하고 카페에 연결할 수 있어요."} action={managedCafes.length ? startNewBean : undefined} actionLabel={managedCafes.length ? "첫 상품 등록" : undefined} />}</section>
      {(isNew || selectedBean) && <OwnerBeanEditor key={selectedCafeId} bean={isNew ? null : selectedBean} cafe={selectedCafe} relationship={relationship} onSave={saveBean} onToggleLink={setLink} />}
    </div> : <Empty title="먼저 관리할 카페를 신청해 주세요" body="카페가 연결되면 그 카페의 원두를 등록할 수 있어요." action={() => { window.location.href = "/owner/cafes"; }} actionLabel="내 카페로 이동" />}
  </section>;
}

function OwnerReservationPage() {
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest("/owner/reservations").then(({ reservations: rows }) => {
      if (!cancelled) setReservations(rows || []);
    }).catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  async function updateReservation(reservation, status) {
    setBusyId(reservation.id);
    setError("");
    try {
      await apiRequest(`/owner/reservations/${reservation.id}`, { method: "PATCH", body: { status } });
      setRevision((current) => current + 1);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyId(""); }
  }

  return <section className="ops-owner-reservations">
    <PageTitle title="방문 예약" lead="고객의 현장 수령 예약 요청과 준비 상태를 관리해요." action={<button type="button" className="ops-button-secondary" onClick={() => setRevision((current) => current + 1)}>새로고침</button>} />
    <div className="ops-reservation-payment-note"><strong>선결제 연동 전</strong><span>현재 예약은 카페 확인으로 처리됩니다. PG 연동 전까지 결제 완료로 표시되지 않아요.</span></div>
    <ErrorLine error={error} onRetry={() => setRevision((current) => current + 1)} />
    {loading ? <LoadingLine label="예약 요청을 불러오고 있어요…" /> : reservations.length ? <div className="ops-reservation-list">{reservations.map((reservation) => {
      const actions = reservation.status === "requested" ? [["accepted", "예약 수락", "primary"], ["declined", "예약 거절", "secondary"]]
        : reservation.status === "accepted" ? [["ready", "수령 준비 완료", "primary"]]
          : reservation.status === "ready" ? [["completed", "수령 완료", "primary"]] : [];
      return <article className="ops-reservation-row" key={reservation.id}>
        <div className="ops-reservation-heading"><div><h3>{reservation.cafeName}</h3><p>{new Date(reservation.pickupAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" })} 수령</p></div><Badge status={reservation.status}>{reservationStatusLabel(reservation.status)}</Badge></div>
        <div className="ops-reservation-customer"><strong>{reservation.customerName || "회원"}</strong><span>{reservation.customerEmail}</span><span>{reservation.cafePhone || "카페 전화번호 미등록"}</span></div>
        <ul>{reservation.items.map((item) => <li key={item.id}><span>{item.productType === "cold_brew" ? "콜드브루 원액" : "원두"} · {item.name}{item.packageAmount ? ` ${item.packageAmount}${item.packageUnit}` : ""} × {item.quantity}</span><strong>{formatKrw(item.unitPrice * item.quantity)}</strong></li>)}</ul>
        {reservation.customerNote && <p className="ops-reservation-note"><strong>고객 요청</strong>{reservation.customerNote}</p>}
        <div className="ops-reservation-total"><span>상품 합계</span><strong>{formatKrw(reservation.total)}</strong><Badge status={reservation.paymentStatus}>{reservation.paymentStatus === "paid" ? "선결제 완료" : "선결제 미연동"}</Badge></div>
        {actions.length > 0 && <div className="ops-action-row">{actions.map(([status, label, tone]) => <button type="button" key={status} className={tone === "primary" ? "ops-button-primary" : "ops-button-secondary"} disabled={busyId === reservation.id} onClick={() => updateReservation(reservation, status)}>{busyId === reservation.id ? "처리 중…" : label}</button>)}</div>}
      </article>;
    })}</div> : <Empty title="예약 요청이 없어요" body="고객이 상품과 방문 시간을 선택해 요청하면 여기에 표시돼요." />}
  </section>;
}

function OwnerMenuEditor({ menu, cafe, onSave, onDelete }) {
  const fileInputRef = useRef(null);
  const previousMenuId = useRef(menu?.id || "");
  const [form, setForm] = useState({ name: "", category: "", description: "", price: "" });
  const [photo, setPhoto] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState("");

  useEffect(() => {
    const createdTransition = !previousMenuId.current && Boolean(menu?.id);
    previousMenuId.current = menu?.id || "";
    setForm(menu ? {
      name: menu.name || "", category: menu.category || "", description: menu.description || "",
      price: menu.price ?? "",
    } : { name: "", category: "", description: "", price: "" });
    setPhoto(null);
    setRemovePhoto(false);
    if (!createdTransition) setSaved(false);
    setError("");
    setPhotoError("");
  }, [menu?.id]);

  useEffect(() => {
    if (photo) {
      const objectUrl = URL.createObjectURL(photo);
      setPhotoPreview(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }
    setPhotoPreview(menu?.hasPhoto && !removePhoto ? `${apiBase}/menu-images/${menu.id}` : "");
    return undefined;
  }, [photo, menu?.id, menu?.hasPhoto, removePhoto]);

  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  function selectPhoto(event) {
    const nextFile = event.target.files?.[0] || null;
    setPhotoError("");
    if (!nextFile) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(nextFile.type)) {
      setPhotoError("JPG, PNG 또는 WebP 사진을 첨부해 주세요.");
      event.target.value = "";
      return;
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      setPhotoError("메뉴 사진은 5MB 이하로 첨부해 주세요.");
      event.target.value = "";
      return;
    }
    setPhoto(nextFile);
    setRemovePhoto(false);
  }

  function clearPhoto() {
    setPhoto(null);
    setRemovePhoto(false);
    setPhotoError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      const payload = { ...form, price: form.price === "" ? null : Number(form.price) };
      if (photo) {
        payload.photo = { mimeType: photo.type, size: photo.size, dataUrl: await readFileAsDataUrl(photo) };
      }
      if (removePhoto) payload.removePhoto = true;
      await onSave(payload);
      setPhoto(null);
      setRemovePhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSaved(true);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function removeMenu() {
    if (!menu || !window.confirm(`“${menu.name}” 메뉴를 삭제할까요?`)) return;
    setBusy(true);
    setError("");
    try { await onDelete(); }
    catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return <aside className="ops-detail-panel ops-menu-editor">
    <div className="ops-detail-head"><div><h2>{menu ? menu.name : "새 메뉴"}</h2><p>{cafe?.name || "카페 미선택"}</p></div>{menu && <Badge status={menu.status} />}</div>
    <form onSubmit={submit} className="ops-owner-form">
      <Field label="메뉴 이름" value={form.name} onChange={change("name")} placeholder="예: 바닐라 라테" required />
      <Field label="메뉴 분류" value={form.category} onChange={change("category")} placeholder="예: 커피, 논커피, 디저트" />
      <Field label="설명" value={form.description} onChange={change("description")} type="textarea" rows={3} placeholder="재료나 맛, 메뉴의 특징을 알려 주세요." />
      <Field label="가격(원)" type="number" min={0} max={100000000} value={form.price} onChange={change("price")} placeholder="선택 입력" hint="가격을 비워 두어도 메뉴를 공개할 수 있어요." />
      <div className="ops-menu-photo-picker">
        <label className="ops-field" htmlFor="owner-menu-photo"><span>메뉴 사진 <small className="ops-optional-label">선택</small></span><input ref={fileInputRef} id="owner-menu-photo" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={selectPhoto} disabled={busy} /><small>JPG, PNG 또는 WebP · 최대 5MB</small></label>
        <div className="ops-menu-photo-current">
          <div className="ops-menu-photo-preview">{photoPreview ? <img src={photoPreview} alt={form.name ? `${form.name} 사진 미리보기` : "메뉴 사진 미리보기"} /> : <Icon name="coffee" size={24} />}</div>
          <div><strong>{photo ? photo.name : photoPreview ? "등록한 사진" : "사진 없음"}</strong><small>{photo ? `${(photo.size / (1024 * 1024)).toFixed(2)}MB` : photoPreview ? "고객 화면에 함께 표시돼요." : "사진을 첨부하면 메뉴에 표시돼요."}</small></div>
          {photo && <button type="button" className="ops-button-secondary" onClick={clearPhoto} disabled={busy}>선택 취소</button>}
          {!photo && menu?.hasPhoto && !removePhoto && <button type="button" className="ops-button-secondary" onClick={() => { setRemovePhoto(true); setPhotoError(""); }} disabled={busy}>사진 삭제</button>}
          {!photo && removePhoto && <button type="button" className="ops-button-secondary" onClick={() => setRemovePhoto(false)} disabled={busy}>삭제 취소</button>}
        </div>
          {photoError && <p className="ops-business-document-error" role="alert">{photoError}</p>}
      </div>
      <ErrorLine error={error} />{saved && <p className="ops-form-success" role="status">{cafe?.status === "published" ? "저장했어요. 고객 화면에 바로 반영됐어요." : "저장했어요. 카페가 공개된 뒤 고객에게 보여요."}</p>}
      <div className="ops-action-row">{menu && <button type="button" className="ops-button-secondary" onClick={removeMenu} disabled={busy}>메뉴 삭제</button>}<button className="ops-button-primary" disabled={busy || !cafe || (saved && !menu)}>{busy ? "저장 중…" : menu ? "변경 내용 저장" : "메뉴 저장"}</button></div>
    </form>
  </aside>;
}

function OwnerBeanEditor({ bean, cafe, relationship, onSave, onToggleLink }) {
  const emptyForm = { name: "", productType: "beans", roaster: "", description: "", aroma: "", flavor: "", notes: "", origin: "", process: "", roastProfile: "", weightGrams: "", volumeMl: "", price: "", image: "" };
  const previousBeanId = useRef(bean?.id || "");
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const createdTransition = !previousBeanId.current && Boolean(bean?.id);
    previousBeanId.current = bean?.id || "";
    setForm(bean ? {
      name: bean.name || "", productType: bean.productType || "beans", roaster: bean.roaster || "",
      description: bean.description || "", aroma: bean.aroma || "", flavor: bean.flavor || "", notes: bean.notes || "", origin: bean.origin || "",
      process: bean.process || "", roastProfile: bean.roastProfile || "", weightGrams: bean.weightGrams ?? "",
      volumeMl: bean.volumeMl ?? "", price: bean.price ?? "", image: bean.image || "",
    } : emptyForm);
    if (!createdTransition) setSaved(false);
    setError("");
  }, [bean?.id]);

  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      await onSave({
        ...form,
        weightGrams: form.weightGrams === "" ? null : Number(form.weightGrams),
        volumeMl: form.volumeMl === "" ? null : Number(form.volumeMl),
        price: form.price === "" ? null : Number(form.price),
      });
      setSaved(true);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return <aside className="ops-detail-panel ops-bean-editor"><div className="ops-detail-head"><div><h2>{bean ? bean.name : "새 상품"}</h2><p>{cafe?.name || "카페 미선택"}</p></div>{bean && <Badge status={bean.status} />}</div>
    <form onSubmit={submit} className="ops-owner-form">
      <label className="ops-field"><span>상품 종류</span><select value={form.productType} onChange={change("productType")}><option value="beans">원두</option><option value="cold_brew">콜드브루 원액</option></select></label>
      <Field label={form.productType === "cold_brew" ? "상품 이름" : "원두 이름"} value={form.name} onChange={change("name")} placeholder={form.productType === "cold_brew" ? "예: 시그니처 콜드브루 원액" : "예: 하우스 블렌드"} required />
      <Field label={form.productType === "cold_brew" ? "제조원" : "로스터리"} value={form.roaster} onChange={change("roaster")} placeholder={form.productType === "cold_brew" ? "제조원 이름" : "로스터리 이름"} />
      <Field label="상품 설명" value={form.description} onChange={change("description")} type="textarea" rows={3} placeholder="원산지와 제조 방식, 추천 음용법 등을 적어 주세요." />
      <div className="ops-field-pair"><Field label="향" value={form.aroma} onChange={change("aroma")} placeholder="예: 꽃, 카카오" /><Field label="향미" value={form.flavor} onChange={change("flavor")} placeholder="예: 베리, 캐러멜" /></div>
      <Field label="추가 맛 노트" value={form.notes} onChange={change("notes")} type="textarea" rows={2} placeholder="예: 산뜻한 산미와 긴 단맛" />
      {form.productType === "beans" ? <><div className="ops-field-pair"><Field label="산지" value={form.origin} onChange={change("origin")} placeholder="예: 에티오피아" /><Field label="가공 방식" value={form.process} onChange={change("process")} placeholder="예: 워시드" /></div><div className="ops-field-pair"><Field label="로스팅" value={form.roastProfile} onChange={change("roastProfile")} placeholder="예: 미디엄" /><Field label="중량(g)" type="number" min={1} max={50000} value={form.weightGrams} onChange={change("weightGrams")} placeholder="200" /></div></>
        : <Field label="용량(ml)" type="number" min={1} max={50000} value={form.volumeMl} onChange={change("volumeMl")} placeholder="500" required />}
      <Field label="가격(원)" type="number" min={0} max={100000000} value={form.price} onChange={change("price")} placeholder="가격 미등록" hint="가격을 입력하면 고객이 장바구니에 담아 현장 수령을 예약할 수 있어요." />
      <Field label="상품 이미지 주소" value={form.image} onChange={change("image")} placeholder="https://..." hint="선택 항목 · 공개 이미지의 HTTPS 주소를 입력해요." />
      <ErrorLine error={error} />{saved && <p className="ops-form-success" role="status">저장했어요. 상품 수정은 관리자 검토 후 다시 공개돼요.</p>}
      <button className="ops-button-primary ops-button-wide" disabled={busy || (saved && !bean)}>{busy ? "저장 중…" : bean ? "상품 정보 저장" : "상품 초안 저장"}</button>
    </form>
    {bean && <div className="ops-link-control"><div><strong>{cafe?.name || "선택한 카페"} 연결</strong><small>{relationship?.linkStatus === "active" ? "고객 화면에 연결돼 있어요." : relationship?.linkStatus === "pending" ? "관리자 검토를 기다리고 있어요." : "이 카페에 원두를 연결해 주세요."}</small></div><button className="ops-button-secondary" onClick={onToggleLink}>{relationship && relationship.linkStatus !== "inactive" ? relationship.linkStatus === "pending" ? "연결 요청 취소" : "연결 해제" : "연결 요청"}</button></div>}
  </aside>;
}
