import React, { useMemo, useState } from "react";

const cafeData = [
  {
    id: "moka-garden",
    name: "모카가든",
    district: "광주 · 동명동",
    subtitle: "천천히 머물기 좋은 작은 로스터리",
    image: "/images/cafe-interior.jpg",
    distance: "350m",
    status: "여유로운 편",
    statusTone: "calm",
    source: "방문자 제보",
    freshness: "12분 전 · 예시",
    tags: ["필터 커피", "콘센트", "반려동물 동반"],
    hours: "오늘 11:00–21:00",
    address: "광주 동명동 · 위치 예시",
    beanId: "forest-day",
    pin: { x: 34, y: 39 },
    queueEnabled: false,
  },
  {
    id: "warm-ordinary",
    name: "웜오디너리",
    district: "광주 · 동명동",
    subtitle: "햇살이 오래 머무는 커피 바",
    image: "/images/cafe-interior.jpg",
    distance: "550m",
    status: "보통이에요",
    statusTone: "mid",
    source: "시간대 패턴 추정",
    freshness: "평일 오후 기준 시각 16:30 · 예시",
    tags: ["라떼", "좌석 넉넉", "디저트"],
    hours: "오늘 10:00–20:00",
    address: "광주 동명동 · 위치 예시",
    beanId: "slow-morning",
    pin: { x: 67, y: 58 },
    queueEnabled: true,
  },
  {
    id: "slow-mood",
    name: "슬로우무드 커피",
    district: "서울 · 성수동",
    subtitle: "산뜻한 싱글 오리진을 만나는 곳",
    image: "/images/cafe-interior.jpg",
    distance: "정보 없음",
    status: "확인할 정보가 없어요",
    statusTone: "unknown",
    source: "최근 방문자 제보 없음",
    freshness: "마지막 확인 16:30 · 예시",
    tags: ["싱글 오리진", "바 좌석", "디저트"],
    hours: "오늘 12:00–20:00",
    address: "서울 성수동 · 위치 예시",
    beanId: "citrus-field",
    pin: { x: 55, y: 28 },
    queueEnabled: false,
  },
  {
    id: "green-bean",
    name: "그린빈 랩",
    district: "부산 · 전포동",
    subtitle: "직접 볶은 원두와 드립 커피",
    image: "/images/cafe-interior.jpg",
    distance: "420m",
    status: "붐빌 수 있어요",
    statusTone: "busy",
    source: "방문자 제보",
    freshness: "28분 전 · 예시",
    tags: ["로스터리", "드립", "원두 판매"],
    hours: "오늘 11:30–21:30",
    address: "부산 전포동 · 위치 예시",
    beanId: "night-walk",
    pin: { x: 75, y: 72 },
    queueEnabled: true,
  },
];

const beanData = [
  { id: "forest-day", name: "포레스트 데이", roaster: "모카가든 블렌드", notes: "카카오 · 잘 익은 자두 · 긴 여운", price: 18000, weight: "200g", image: "/images/coffee-brewing.jpg", cafes: ["모카가든"], badge: "카페에서 맛본 원두" },
  { id: "slow-morning", name: "슬로우 모닝", roaster: "웜오디너리", notes: "밀크초콜릿 · 아몬드 · 부드러운 단맛", price: 17000, weight: "200g", image: "/images/coffee-brewing.jpg", cafes: ["웜오디너리"], badge: "카페에서 맛본 원두" },
  { id: "citrus-field", name: "시트러스 필드", roaster: "슬로우무드 커피", notes: "귤 · 홍차 · 산뜻한 여운", price: 22000, weight: "200g", image: "/images/coffee-brewing.jpg", cafes: ["슬로우무드 커피"], badge: "싱글 오리진" },
  { id: "night-walk", name: "나이트 워크", roaster: "그린빈 랩", notes: "검은 체리 · 다크초콜릿 · 묵직한 바디", price: 19000, weight: "200g", image: "/images/coffee-brewing.jpg", cafes: ["그린빈 랩"], badge: "로스터 추천" },
];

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
  return "₩" + price.toLocaleString("ko-KR");
}

function CrowdBadge({ cafe, compact = false }) {
  return <div className={"crowd-status " + cafe.statusTone + (compact ? " compact" : "")}>
    <span className="crowd-dot" />
    <span>{cafe.status}</span>
    <span className="crowd-meta">
      <small>출처 · {cafe.source}</small>
      <small>갱신 · {cafe.freshness}</small>
    </span>
  </div>;
}

function MapScene({ cafes, selectedId, onSelect, expanded = false, region }) {
  return <div className={"map-scene" + (expanded ? " expanded" : "")} aria-label="예시 위치 지도">
    <svg className="street-art" viewBox="0 0 720 390" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d="M-20 66 C108 130 183 19 297 83S479 181 741 61" />
      <path d="M-31 221 C107 159 154 303 299 235s260-115 469 31" />
      <path d="M75-32 C117 97 192 145 139 426" />
      <path d="M331-28 C274 79 400 129 359 426" />
      <path d="M556-25 C482 113 629 200 575 420" />
      <path d="M-40 328 C128 250 246 392 409 308s230-31 374 30" />
      <path d="M-10 146 C81 127 202 171 294 135s233-87 452-35" />
    </svg>
    <div className="map-river" aria-hidden="true" />
    <div className="map-block block-one" aria-hidden="true" />
    <div className="map-block block-two" aria-hidden="true" />
    <div className="map-block block-three" aria-hidden="true" />
    <span className="map-place place-market">골목 상점 예시</span>
    <span className="map-place place-park">산책 구간 예시</span>
    <span className="map-place place-center">{region?.split(" · ")[1] || "주변"}</span>
    {cafes.slice(0, expanded ? cafes.length : 3).map((cafe, index) => <button
      key={cafe.id}
      className={"map-pin pin-" + (index + 1) + (selectedId === cafe.id ? " active" : "")}
      style={{ left: cafe.pin.x + "%", top: cafe.pin.y + "%" }}
      onClick={() => onSelect(cafe)}
      aria-label={cafe.name + " 선택"}
      aria-pressed={selectedId === cafe.id}
    ><Icon name="pin" size={16} /><span>{cafe.name}</span></button>)}
    <div className="map-stamp"><Icon name="pin" size={14} />예시 지도 · 위치 미연동</div>
  </div>;
}

function CafeCard({ cafe, bean, onOpen, onOpenBean, isFavorite, onFavorite, isSelected }) {
  return <article id={"cafe-result-" + cafe.id} className={"cafe-row" + (isSelected ? " selected" : "")} aria-current={isSelected ? "true" : undefined}>
    <button className="cafe-image-button" onClick={() => onOpen(cafe)} aria-label={cafe.name + " 상세 보기"}>
      <img src={cafe.image} alt="예시 카페 실내" />
      <span className="image-label">이미지 예시</span>
    </button>
    <div className="cafe-copy">
      <div className="cafe-title-line">
        <div><div className="cafe-meta-line"><span className="district-label">{cafe.district}</span><span>거리 예시 · {cafe.distance}</span></div><h3><button className="text-link" onClick={() => onOpen(cafe)}>{cafe.name}</button></h3></div>
        <button className={"icon-button favorite-button" + (isFavorite ? " selected" : "")} onClick={() => onFavorite(cafe.id)} aria-label={isFavorite ? "찜 해제" : "카페 찜하기"} aria-pressed={isFavorite}><Icon name="heart" size={19} /></button>
      </div>
      <p className="cafe-subtitle">{cafe.subtitle}</p>
      <CrowdBadge cafe={cafe} />
      <div className="tag-row">{cafe.tags.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>
      <div className="bean-link-row">
        <button className="bean-thumb" onClick={() => onOpenBean(bean)} aria-label={bean.name + " 원두 보기"}><img src={bean.image} alt="원두 추출 이미지 예시" /></button>
        <button className="bean-link-copy" onClick={() => onOpenBean(bean)}>
          <strong>{bean.name}</strong><span className="bean-link-source">이 카페에서 만난 원두</span>
        </button>
        <button className="bean-open" onClick={() => onOpenBean(bean)} aria-label={bean.name + " 원두 상세"}><Icon name="chevron" size={17} /></button>
      </div>
    </div>
  </article>;
}

function BeanCard({ bean, onOpen, onAdd, inCart = false }) {
  return <article className="bean-card">
    <button className="bean-image" onClick={() => onOpen(bean)} aria-label={bean.name + " 상세 보기"}>
      <img src={bean.image} alt="커피 원두와 브루잉 이미지 예시" />
      <span className="image-label">이미지 예시</span>
      <span className="bean-stamp"><Icon name="bean" size={14} />{bean.badge}</span>
    </button>
    <div className="bean-card-copy">
      <h3><button className="text-link" onClick={() => onOpen(bean)}>{bean.name}</button></h3>
      <p className="bean-roaster">{bean.roaster}</p>
      <p className="bean-notes">{bean.notes}</p>
      <div className="bean-buy-line"><div><strong>{formatPrice(bean.price)}</strong><span>{bean.weight} · 예시 가격</span></div>
        <button className={"add-button" + (inCart ? " added" : "")} onClick={() => onAdd(bean)} aria-label={inCart ? "장바구니 수량 늘리기" : "장바구니에 담기"}><Icon name={inCart ? "plus" : "cart"} size={17} /></button>
      </div>
    </div>
  </article>;
}

function App() {
  const [activeTab, setActiveTab] = useState("explore");
  const [page, setPage] = useState(null);
  const [previousTab, setPreviousTab] = useState("explore");
  const [query, setQuery] = useState("");
  const [beanQuery, setBeanQuery] = useState("");
  const [filter, setFilter] = useState("전체");
  const [viewMode, setViewMode] = useState("list");
  const [region, setRegion] = useState("광주 · 동명동");
  const [regionOpen, setRegionOpen] = useState(false);
  const [selectedCafe, setSelectedCafe] = useState(cafeData[0]);
  const [favorites, setFavorites] = useState(["warm-ordinary"]);
  const [cart, setCart] = useState({});
  const [toast, setToast] = useState("");

  const visibleCafes = useMemo(() => cafeData.filter((cafe) => {
    const matchesRegion = cafe.district === region;
    const bean = beanData.find((item) => item.id === cafe.beanId);
    const searchText = (cafe.name + " " + cafe.district + " " + cafe.subtitle + " " + cafe.tags.join(" ") + " " + (bean?.name || "")).toLowerCase();
    const matchesQuery = searchText.includes(query.trim().toLowerCase());
    const matchesFilter = filter === "전체" || (filter === "여유로운 곳" && cafe.statusTone === "calm") || (filter === "콘센트" && cafe.tags.includes("콘센트")) || (filter === "원두 판매" && cafe.tags.includes("원두 판매"));
    return matchesRegion && matchesQuery && matchesFilter;
  }), [region, query, filter]);

  const visibleBeans = useMemo(() => beanData.filter((bean) => (bean.name + bean.roaster + bean.notes + bean.cafes.join(" ")).toLowerCase().includes(beanQuery.trim().toLowerCase())), [beanQuery]);
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const cartTotal = Object.entries(cart).reduce((sum, [id, quantity]) => sum + (beanData.find((bean) => bean.id === id)?.price || 0) * quantity, 0);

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

  function toggleFavorite(id) {
    const wasSaved = favorites.includes(id);
    setFavorites((current) => wasSaved ? current.filter((item) => item !== id) : [...current, id]);
    notify(wasSaved ? "찜 목록에서 뺐어요" : "찜한 카페에 저장했어요");
  }

  function addToCart(bean) {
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const currentBean = page?.type === "bean" ? page.data : null;
  const currentCafe = page?.type === "cafe" ? page.data : null;

  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand-button" onClick={() => goTab("home")} aria-label="BEANMAP 홈"><img src="/beanmap-logo.svg" alt="BEANMAP" /></button>
        <div className="topbar-center">
          {!page && <button className="region-button" onClick={() => setRegionOpen(!regionOpen)} aria-expanded={regionOpen}><Icon name="pin" size={17} /><span>{region}</span><span className="region-caret" /></button>}
          {regionOpen && <div className="region-menu" role="menu">{["광주 · 동명동", "서울 · 성수동", "부산 · 전포동"].map((item) => <button key={item} role="menuitem" className={region === item ? "current" : ""} onClick={() => { setRegion(item); setRegionOpen(false); setActiveTab("explore"); setPage(null); }}>{item}<span>{region === item ? "선택됨" : "예시 지역"}</span></button>)}</div>}
        </div>
        <button className="cart-top-button" onClick={() => openPage("cart")} aria-label={"장바구니, " + cartCount + "개 상품"}><Icon name="cart" size={20} />{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
      </div>
    </header>

    <div className="desktop-frame">
      <aside className="side-nav" aria-label="주 메뉴"><img className="side-mark" src="/beanmap-mark.svg" alt="" />{navItems.map((item) => <button key={item.id} className={activeTab === item.id && !page ? "active" : ""} onClick={() => goTab(item.id)}><Icon name={item.icon} size={20} /><span>{item.label}</span></button>)}<div className="side-note"><Icon name="coffee" size={17} /><span>한 잔의 취향,<br />한 곳의 발견</span></div></aside>
      <main id="main-content" className="main-content">
        {page?.type === "cafe" && <CafeDetail cafe={currentCafe} bean={beanData.find((item) => item.id === currentCafe.beanId)} favorite={favorites.includes(currentCafe.id)} onBack={closePage} onFavorite={() => toggleFavorite(currentCafe.id)} onOpenBean={(bean) => openPage("bean", bean)} onQueue={() => notify("데모 화면입니다. 실제 대기 접수는 연결되지 않았어요.")} />}
        {page?.type === "bean" && <BeanDetail bean={currentBean} cafes={cafeData.filter((cafe) => currentBean.cafes.includes(cafe.name))} onBack={closePage} onAdd={() => addToCart(currentBean)} onOpenCafe={(cafe) => openPage("cafe", cafe)} />}
        {page?.type === "cart" && <CartPage cart={cart} onBack={closePage} onQuantity={changeQuantity} onBrowse={() => goTab("beans")} onCheckout={() => notify("결제 연동 전이에요. 주문은 접수되지 않았습니다.")} total={cartTotal} />}
        {!page && activeTab === "explore" && <ExplorePage region={region} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} viewMode={viewMode} setViewMode={setViewMode} cafes={visibleCafes} selectedCafe={selectedCafe} setSelectedCafe={setSelectedCafe} onOpenCafe={(cafe) => openPage("cafe", cafe)} onOpenBean={(bean) => openPage("bean", bean)} favorites={favorites} onFavorite={toggleFavorite} />}
        {!page && activeTab === "home" && <HomePage onGoExplore={() => goTab("explore")} onGoBeans={() => goTab("beans")} onOpenCafe={(cafe) => openPage("cafe", cafe)} onOpenBean={(bean) => openPage("bean", bean)} />}
        {!page && activeTab === "beans" && <BeansPage beans={visibleBeans} query={beanQuery} setQuery={setBeanQuery} cart={cart} onOpenBean={(bean) => openPage("bean", bean)} onAdd={addToCart} />}
        {!page && activeTab === "waiting" && <WaitingPage region={region} onExplore={() => goTab("explore")} onOpenCafe={(cafe) => openPage("cafe", cafe)} onTry={() => notify("데모 화면입니다. 실제 대기 접수는 연결되지 않았어요.")} />}
        {!page && activeTab === "my" && <MyPage favorites={favorites} onOpenCafe={(cafe) => openPage("cafe", cafe)} onGoBeans={() => goTab("beans")} cartCount={cartCount} />}
      </main>
    </div>

    {!page && <nav className="bottom-nav" aria-label="하단 메뉴">{navItems.map((item) => <button key={item.id} className={activeTab === item.id ? "active" : ""} onClick={() => goTab(item.id)} aria-current={activeTab === item.id ? "page" : undefined}><Icon name={item.icon} size={21} /><span>{item.label}</span></button>)}</nav>}
    {toast && <div className="toast" role="status"><span className="toast-check">✓</span>{toast}</div>}
    <footer className="global-disclaimer">예시 화면 · 카페, 원두, 위치, 혼잡도, 가격은 실제 정보가 아닙니다.</footer>
  </div>;
}

function PageHeading({ title, lead, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{action}</div>;
}

function SearchField({ value, onChange, placeholder, label = "검색", id }) {
  return <label className="search-field" htmlFor={id}><Icon name="search" size={20} /><span className="sr-only">{label}</span><input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /><button type="button" className={value ? "clear-search visible" : "clear-search"} onClick={() => onChange("")} aria-label="검색어 지우기"><Icon name="close" size={16} /></button></label>;
}

function ExplorePage({ region, query, setQuery, filter, setFilter, viewMode, setViewMode, cafes, selectedCafe, setSelectedCafe, onOpenCafe, onOpenBean, favorites, onFavorite }) {
  const selected = cafes.find((item) => item.id === selectedCafe.id) || cafes[0] || selectedCafe;
  const selectCafe = (cafe, scrollToResult = false) => {
    setSelectedCafe(cafe);
    if (scrollToResult) {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.requestAnimationFrame(() => document.getElementById("cafe-result-" + cafe.id)?.scrollIntoView({ behavior, block: "center" }));
    }
  };
  return <section className="explore-page">
    <div className="page-heading explore-heading"><div><h1>카페와 원두를<br className="mobile-break" /> 함께 찾아요</h1><p>지금 가고 싶은 곳에서, 다음 한 잔까지</p></div><span className="sample-pill">예시 데이터</span></div>
    <SearchField id="cafe-search" value={query} onChange={setQuery} label="카페나 원두 검색" placeholder="카페, 지역, 원두를 검색해 보세요" />
    <div className="explore-controls"><div className="filter-scroll" role="group" aria-label="카페 필터">{["전체", "여유로운 곳", "콘센트", "원두 판매"].map((item) => <button className={filter === item ? "filter-chip active" : "filter-chip"} key={item} onClick={() => setFilter(item)} aria-pressed={filter === item}>{item === "여유로운 곳" && <Icon name="spark" size={14} />}{item}</button>)}</div><div className="view-switch" role="group" aria-label="보기 방식"><button className={viewMode === "map" ? "active" : ""} onClick={() => setViewMode("map")} aria-pressed={viewMode === "map"}><Icon name="map" size={15} />지도</button><button className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")} aria-pressed={viewMode === "list"}>목록</button></div></div>
    <div className="result-summary"><strong>{region}</strong><span>카페와 연결 원두를 함께 살펴보세요</span></div>
    {viewMode === "list" ? <>
      <div className="map-preview-wrap"><MapScene cafes={cafes} selectedId={selected?.id} onSelect={(cafe) => selectCafe(cafe, true)} region={region} /><button className="map-preview-button" onClick={() => setViewMode("map")}><Icon name="map" size={15} />지도에서 찾아보기<Icon name="arrow" size={15} /></button></div>
      <div className="results-heading"><h2>이 근처 카페</h2><span>{cafes.length}곳 · 정보는 예시예요</span></div>
      {cafes.length ? <div className="cafe-list">{cafes.map((cafe) => <CafeCard key={cafe.id} cafe={cafe} bean={beanData.find((item) => item.id === cafe.beanId)} onOpen={onOpenCafe} onOpenBean={onOpenBean} isFavorite={favorites.includes(cafe.id)} onFavorite={onFavorite} isSelected={selected?.id === cafe.id} />)}</div> : <EmptyState title="조건에 맞는 카페가 없어요" body="지역이나 검색어, 필터를 바꿔 다시 찾아보세요." action={() => { setFilter("전체"); setQuery(""); }} label="검색 조건 지우기" />}
    </> : <div className="map-results-layout"><MapScene cafes={cafes} selectedId={selected?.id} onSelect={(cafe) => selectCafe(cafe)} expanded region={region} /><div className="map-selection-panel">{selected ? <><div className="selection-meta"><span>{selected.district}</span><span>거리 예시 {selected.distance}</span></div><div className="selection-main"><div><h2>{selected.name}</h2><p>{selected.subtitle}</p></div><button className="small-round-button" onClick={() => onOpenCafe(selected)} aria-label="카페 상세 보기"><Icon name="arrow" size={17} /></button></div><CrowdBadge cafe={selected} /><div className="selected-bean-pair"><span>이 카페에서 만난 원두</span><strong>{beanData.find((item) => item.id === selected.beanId)?.name}</strong></div><button className="button-primary full" onClick={() => onOpenCafe(selected)}>카페 정보 보기</button></> : <EmptyState title="검색 결과가 없어요" body="검색어와 필터를 바꿔 보세요." action={() => { setFilter("전체"); setQuery(""); }} label="조건 지우기" />}</div><div className="map-list-under"><div className="results-heading"><h2>지도에 표시된 카페</h2><span>{cafes.length}곳</span></div>{cafes.map((cafe) => { const bean = beanData.find((item) => item.id === cafe.beanId); return <button className={"map-list-row" + (selected?.id === cafe.id ? " selected" : "")} key={cafe.id} onClick={() => selectCafe(cafe)} aria-pressed={selected?.id === cafe.id}><Icon name="pin" size={17} /><span><strong>{cafe.name}</strong><small>{cafe.district} · 거리 예시 {cafe.distance}</small><small>원두 · {bean?.name}</small></span><CrowdBadge cafe={cafe} compact /></button>; })}</div></div>}
    <p className="source-note"><Icon name="spark" size={15} />혼잡도는 제보 또는 시간대 패턴의 예시입니다. 정확한 좌석 수를 보장하지 않아요.</p>
  </section>;
}

function EmptyState({ title, body, action, label }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name="search" size={24} /></span><h3>{title}</h3><p>{body}</p>{action && <button className="button-secondary" onClick={action}>{label}</button>}</div>;
}

function HomePage({ onGoExplore, onGoBeans, onOpenCafe, onOpenBean }) {
  const featuredCafe = cafeData[0];
  const featuredBean = beanData[0];
  return <section className="home-page">
    <div className="home-intro"><div className="home-copy"><h1>좋아하는 한 잔이<br />있는 곳으로</h1><p>카페를 둘러보고, 그곳에서 만난 원두까지 이어서 찾아보세요.</p><button className="button-primary" onClick={onGoExplore}>카페 둘러보기<Icon name="arrow" size={17} /></button></div><div className="home-art"><img src="/images/coffee-brewing.jpg" alt="커피를 내리는 이미지 예시" /><span>BEANMAP COFFEE NOTE</span></div></div>
    <div className="home-section-head"><div><h2>동명동에서 발견한 한 곳</h2><p>카페와 원두를 함께 살펴보세요</p></div><button className="text-action" onClick={onGoExplore}>모두 보기<Icon name="arrow" size={15} /></button></div>
    <button className="featured-cafe" onClick={() => onOpenCafe(featuredCafe)}><img src={featuredCafe.image} alt="카페 실내 이미지 예시" /><div><span className="district-label">{featuredCafe.district} · 예시</span><h3>{featuredCafe.name}</h3><p>{featuredCafe.subtitle}</p><CrowdBadge cafe={featuredCafe} compact /><span className="featured-link">카페와 원두 정보<Icon name="arrow" size={15} /></span></div></button>
    <div className="coffee-life-strip"><div className="life-icon"><Icon name="coffee" size={22} /></div><div><strong>이번 주 커피 기록</strong><p>좋아하는 맛을 모아 나만의 취향을 발견해요.</p></div><button onClick={onGoExplore} aria-label="커피 기록 시작"><Icon name="arrow" size={17} /></button></div>
    <div className="home-section-head beans-head"><div><h2>카페에서 만난 원두</h2><p>한 잔의 여운을 집에서도 이어서</p></div><button className="text-action" onClick={onGoBeans}>원두 마켓<Icon name="arrow" size={15} /></button></div>
    <div className="featured-bean-line"><button className="featured-bean-photo" onClick={() => onOpenBean(featuredBean)}><img src={featuredBean.image} alt="원두 추출 이미지 예시" /></button><div><h3><button className="text-link" onClick={() => onOpenBean(featuredBean)}>{featuredBean.name}</button></h3><span className="bean-roaster">{featuredBean.roaster}</span><p>{featuredBean.notes}</p><button className="text-action" onClick={() => onOpenBean(featuredBean)}>원두 자세히 보기<Icon name="arrow" size={15} /></button></div></div>
    <p className="content-disclaimer">카페, 상품, 사진, 혼잡도와 가격은 서비스 흐름을 보여주는 합성 예시입니다.</p>
  </section>;
}

function BeansPage({ beans, query, setQuery, cart, onOpenBean, onAdd }) {
  return <section className="beans-page"><PageHeading title="원두 마켓" lead="카페에서 맛본 커피를 집에서도 이어서" action={<button className="market-sort" onClick={() => setQuery("")}><Icon name="filter" size={17} />전체 보기</button>} />
    <SearchField id="bean-search" value={query} onChange={setQuery} label="원두 검색" placeholder="원두, 로스터리, 맛 노트 검색" />
    <div className="market-intro"><div><h2>취향이 머문 카페,<br />그곳의 원두</h2><p>카페 카드에서 이어진 원두를 한 곳에서 살펴보세요.</p></div><div className="market-bean-art"><Icon name="bean" size={35} /></div></div>
    <div className="results-heading"><h2>둘러볼 원두</h2><span>{beans.length}종 · 예시 상품</span></div>
    {beans.length ? <div className="bean-grid">{beans.map((bean) => <BeanCard key={bean.id} bean={bean} inCart={Boolean(cart[bean.id])} onOpen={onOpenBean} onAdd={onAdd} />)}</div> : <EmptyState title="찾는 원두가 없어요" body="원두 이름, 로스터리, 맛 노트를 다시 살펴보세요." action={() => setQuery("")} label="검색어 지우기" />}
    <p className="content-disclaimer">상품과 가격은 기획 흐름을 보여주는 예시이며 실제 판매 정보가 아닙니다.</p>
  </section>;
}

function WaitingPage({ region, onExplore, onOpenCafe, onTry }) {
  const participating = cafeData.find((cafe) => cafe.queueEnabled && cafe.district === region);
  return <section className="waiting-page"><PageHeading title="예약 · 대기" lead="대기 운영에 참여하는 매장만 신청할 수 있어요." />
    <div className="wait-intro"><span className="wait-icon"><Icon name="clock" size={25} /></span><h2>기다림도 편안하게</h2><p>매장 상황에 따라 대기 접수 여부와 예상 시간이 달라집니다. 충분한 데이터가 없으면 예상 시간을 안내하지 않아요.</p></div>
    <div className="wait-notice"><Icon name="spark" size={17} /><p>이 화면의 대기 기능은 <strong>연결 전 데모</strong>입니다. 실제 매장에 접수되지 않습니다.</p></div>
    <div className="results-heading"><h2>대기 참여 매장 예시</h2><span>광고·실시간 정보 아님</span></div>
    {participating ? <article className="wait-cafe"><img src={participating.image} alt="카페 이미지 예시" /><div className="wait-cafe-copy"><span className="participating-label"><span />대기 운영 참여 예시</span><h3>{participating.name}</h3><p>{participating.district} · 위치 예시</p><CrowdBadge cafe={participating} /><div className="wait-actions"><button className="button-secondary" onClick={() => onOpenCafe(participating)}>매장 살펴보기</button><button className="button-primary" onClick={onTry}>대기 등록 체험</button></div></div></article> : <EmptyState title="이 지역의 참여 매장 예시가 없어요" body="다른 지역의 대기 운영 매장을 찾아보세요." action={onExplore} label="카페 찾아보기" />}
    <div className="waiting-guide"><h2>대기 전에 확인해 주세요</h2><ul><li><span>1</span>매장에서 접수를 운영하는지 먼저 확인해요.</li><li><span>2</span>예상 시간은 운영 데이터가 충분할 때만 보여요.</li><li><span>3</span>혼잡도는 참고 정보이며 좌석을 보장하지 않아요.</li></ul></div>
  </section>;
}

function MyPage({ favorites, onOpenCafe, onGoBeans, cartCount }) {
  const saved = cafeData.filter((cafe) => favorites.includes(cafe.id));
  return <section className="my-page"><PageHeading title="마이 BEANMAP" lead="나의 카페와 커피 취향을 모아 보세요." />
    <div className="profile-card"><div className="profile-avatar"><Icon name="user" size={25} /></div><div><h2>나의 커피 여정</h2><p>로그인 없이 둘러보는 미리보기예요.</p></div><button className="button-secondary" onClick={() => window.alert("계정 연결 전 미리보기입니다.")}>로그인 준비 중</button></div>
    <div className="my-menu-list"><button onClick={onGoBeans}><span className="my-menu-icon"><Icon name="cart" size={18} /></span><span><strong>주문 · 배송</strong><small>{cartCount ? "장바구니에 예시 상품 " + cartCount + "개" : "주문 및 배송 연동 준비 중"}</small></span><Icon name="chevron" size={17} /></button><button onClick={() => window.alert("커피 기록은 다음 업데이트에서 연결할 예정입니다.")}><span className="my-menu-icon"><Icon name="coffee" size={18} /></span><span><strong>커피 기록</strong><small>카페에서 마신 한 잔을 기록해요</small></span><Icon name="chevron" size={17} /></button><button onClick={() => window.alert("취향 설정은 다음 업데이트에서 연결할 예정입니다.")}><span className="my-menu-icon"><Icon name="spark" size={18} /></span><span><strong>나의 취향</strong><small>좋아하는 맛과 추출 방식을 모아요</small></span><Icon name="chevron" size={17} /></button></div>
    <div className="results-heading saved-heading"><h2>찜한 카페</h2><span>{saved.length}곳</span></div>
    {saved.length ? <div className="saved-list">{saved.map((cafe) => <button className="saved-row" key={cafe.id} onClick={() => onOpenCafe(cafe)}><img src={cafe.image} alt="카페 이미지 예시" /><span><strong>{cafe.name}</strong><small>{cafe.district}</small></span><Icon name="chevron" size={17} /></button>)}</div> : <EmptyState title="아직 찜한 카페가 없어요" body="마음에 드는 곳을 발견하면 하트로 저장해 두세요." />}
    <p className="content-disclaimer">회원, 주문, 취향 정보는 연동 전이며 화면 내용은 예시입니다.</p>
  </section>;
}

function BackHeading({ label, onBack, right }) {
  return <div className="back-heading"><button className="back-button" onClick={onBack}><Icon name="back" size={19} />뒤로</button><span>{label}</span>{right || <span className="back-spacer" />}</div>;
}

function CafeDetail({ cafe, bean, favorite, onBack, onFavorite, onOpenBean, onQueue }) {
  return <section className="detail-page cafe-detail"><BackHeading label="카페 정보" onBack={onBack} right={<button className={"icon-button" + (favorite ? " selected" : "")} onClick={onFavorite} aria-label={favorite ? "찜 해제" : "카페 찜하기"}><Icon name="heart" size={19} /></button>} />
    <div className="detail-hero"><img src={cafe.image} alt="카페 실내 이미지 예시" /><span className="image-label">이미지 예시</span></div>
    <div className="detail-overview"><span className="district-label">{cafe.district} · 거리 예시 {cafe.distance}</span><h1>{cafe.name}</h1><p>{cafe.subtitle}</p><CrowdBadge cafe={cafe} /><div className="detail-tags">{cafe.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div></div>
    <div className="detail-facts"><div><span>영업 시간</span><strong>{cafe.hours}</strong><small>예시 정보 · 방문 전 확인해 주세요</small></div><div><span>위치</span><strong>{cafe.address}</strong><small>지도와 실제 주소 미연동</small></div></div>
    <div className="trust-panel"><Icon name="spark" size={18} /><div><strong>혼잡도 정보는 참고용이에요</strong><p>출처 {cafe.source}, 갱신 {cafe.freshness} 기준 예시입니다. 정확한 좌석 수나 이용 가능 여부는 매장에 확인해 주세요.</p></div></div>
    {cafe.queueEnabled && <div className="detail-queue"><div><h2>매장 대기 운영 예시</h2><p>실제 접수 시스템은 연결되지 않았습니다.</p></div><button className="button-secondary" onClick={onQueue}>대기 등록 체험</button></div>}
    <div className="detail-section-head"><div><h2>이 카페에서 만난 원두</h2><p>커피 경험을 집에서도 이어 보세요.</p></div></div>
    <button className="linked-bean-card" onClick={() => onOpenBean(bean)}><img src={bean.image} alt="원두 이미지 예시" /><div><span>{bean.roaster}</span><h3>{bean.name}</h3><p>{bean.notes}</p><strong>{formatPrice(bean.price)} <small>· 예시 가격</small></strong></div><Icon name="chevron" size={18} /></button>
    <p className="content-disclaimer">카페·영업 시간·혼잡도·원두·가격은 모두 합성 예시이며 운영 매장 정보가 아닙니다.</p>
  </section>;
}

function BeanDetail({ bean, cafes, onBack, onAdd, onOpenCafe }) {
  return <section className="detail-page bean-detail"><BackHeading label="원두 정보" onBack={onBack} right={<span className="detail-bag"><Icon name="cart" size={17} /></span>} />
    <div className="bean-detail-image"><img src={bean.image} alt="원두와 커피 추출 이미지 예시" /><span className="image-label">이미지 예시</span><span className="bean-stamp"><Icon name="bean" size={14} />{bean.badge}</span></div>
    <div className="detail-overview bean-overview"><h1>{bean.name}</h1><p className="bean-roaster bean-detail-roaster">{bean.roaster} · 로스터리 예시</p><p className="bean-notes-large">{bean.notes}</p><div className="bean-detail-price"><strong>{formatPrice(bean.price)}</strong><span>{bean.weight} · 예시 가격</span></div><button className="button-primary full" onClick={onAdd}><Icon name="cart" size={18} />장바구니에 담기</button></div>
    <div className="bean-specs"><div><span>맛 노트</span><strong>{bean.notes}</strong></div><div><span>중량</span><strong>{bean.weight}</strong></div><div><span>로스팅</span><strong>예시 정보 · 미디엄</strong></div><div><span>추천 추출</span><strong>핸드드립 · 예시</strong></div></div>
    <div className="trust-panel"><Icon name="coffee" size={18} /><div><strong>카페에서 만난 커피</strong><p>카페와 원두를 연결하는 예시 상품입니다. 실제 로스터리나 판매 상품 정보가 아닙니다.</p></div></div>
    <div className="detail-section-head"><div><h2>이 원두를 만날 수 있는 곳</h2><p>카페와 원두를 연결해 둘러보세요.</p></div></div>
    {cafes.length ? cafes.map((cafe) => <button className="linked-cafe-card" key={cafe.id} onClick={() => onOpenCafe(cafe)}><img src={cafe.image} alt="카페 이미지 예시" /><span><strong>{cafe.name}</strong><small>{cafe.district} · 위치 예시</small></span><Icon name="chevron" size={18} /></button>) : <p className="muted-copy">연결된 카페 예시가 없습니다.</p>}
    <p className="content-disclaimer">원두, 맛 노트, 중량, 가격은 서비스 흐름을 보여주는 합성 예시입니다.</p>
  </section>;
}

function CartPage({ cart, onBack, onQuantity, onBrowse, onCheckout, total }) {
  const lines = Object.entries(cart).map(([id, quantity]) => ({ bean: beanData.find((bean) => bean.id === id), quantity })).filter((line) => line.bean);
  return <section className="detail-page cart-page"><BackHeading label="장바구니" onBack={onBack} />
    <PageHeading title="장바구니" lead="원두를 모아두고 주문 흐름을 확인해 보세요." />
    {lines.length ? <><div className="cart-demo-note"><Icon name="spark" size={16} />결제 연동 전 데모 · 실제 주문이 접수되지 않습니다.</div><div className="cart-lines">{lines.map(({ bean, quantity }) => <article className="cart-line" key={bean.id}><img src={bean.image} alt="원두 이미지 예시" /><div className="cart-line-copy"><span>{bean.roaster}</span><h3>{bean.name}</h3><strong>{formatPrice(bean.price)} <small>예시 가격</small></strong><div className="quantity-stepper"><button onClick={() => onQuantity(bean.id, -1)} aria-label={bean.name + " 수량 줄이기"}><Icon name="minus" size={15} /></button><span>{quantity}</span><button onClick={() => onQuantity(bean.id, 1)} aria-label={bean.name + " 수량 늘리기"}><Icon name="plus" size={15} /></button></div></div></article>)}</div><div className="cart-total"><span>예시 상품 합계</span><strong>{formatPrice(total)}</strong><small>배송비와 할인은 실제 판매 정보가 없어 계산하지 않습니다.</small></div><button className="button-primary full checkout-button" onClick={onCheckout}>주문 흐름 체험<Icon name="arrow" size={17} /></button></> : <EmptyState title="장바구니가 비어 있어요" body="카페에서 만난 원두를 담아 보세요." action={onBrowse} label="원두 둘러보기" />}
  </section>;
}

export default App;
