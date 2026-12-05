import React, { useEffect, useRef, useState } from "react";
import { kakaoMapKey, loadKakaoMaps } from "./kakaoMaps.js";
import { DEFAULT_CAFE_MAP_CENTER } from "./cafeDiscovery.js";

function Icon({ name, size = 20 }) {
  const shared = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  const paths = {
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  };
  return <svg {...shared}>{paths[name]}</svg>;
}

function clusterNearbyCafes(cafes, mapsApi, mapInstance) {
  const projection = mapInstance.getProjection();
  const maxDistance = 170;
  const maxDistanceSquared = maxDistance * maxDistance;
  const groups = [];

  for (const cafe of cafes) {
    if (!Number.isFinite(cafe.latitude) || !Number.isFinite(cafe.longitude)) continue;
    const position = new mapsApi.maps.LatLng(cafe.latitude, cafe.longitude);
    const point = projection.containerPointFromCoords(position);
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) continue;
    const marker = { cafe, position, point };
    const nearbyGroup = groups.find((group) => group.some((item) => (
      (item.point.x - point.x) ** 2 + (item.point.y - point.y) ** 2 <= maxDistanceSquared
    )));
    if (nearbyGroup) nearbyGroup.push(marker);
    else groups.push([marker]);
  }

  return groups;
}

function makeCafeClusterContent(group, selectedId, onSelect) {
  const root = document.createElement("div");
  root.className = "kakao-place-cluster";

  const list = document.createElement("div");
  list.className = "kakao-place-cluster-list";
  list.hidden = true;

  const heading = document.createElement("div");
  heading.className = "kakao-place-cluster-heading";
  heading.textContent = `가까운 카페 ${group.length}곳`;
  list.appendChild(heading);

  for (const { cafe } of group) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "kakao-place-cluster-item" + (selectedId === cafe.id ? " active" : "");
    item.textContent = cafe.name;
    item.setAttribute("aria-label", `${cafe.name} 선택`);
    item.addEventListener("click", () => onSelect?.(cafe));
    list.appendChild(item);
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "kakao-place-cluster-toggle" + (group.some(({ cafe }) => cafe.id === selectedId) ? " active" : "");
  toggle.textContent = `${group.length}곳`;
  toggle.setAttribute("aria-label", `가까운 카페 ${group.length}곳 보기`);
  toggle.setAttribute("aria-expanded", "false");
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!expanded));
    list.hidden = expanded;
  });

  root.append(list, toggle);
  return root;
}

export default function KakaoMapScene({ cafes, selectedId, onSelect, expanded = false, center, userPosition, viewportRevision, onSearchHere, searchHereLabel = "현재 지도에서 검색", onMyLocation, myLocationLabel = "내 위치", locating = false, onOpenMap }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const overlaysRef = useRef([]);
  const onSelectRef = useRef(onSelect);
  const viewportRef = useRef(null);
  const initialCenterRef = useRef(center || DEFAULT_CAFE_MAP_CENTER);
  const [mapsApi, setMapsApi] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);
  const [mapViewRevision, setMapViewRevision] = useState(0);
  const [status, setStatus] = useState(kakaoMapKey ? "loading" : "unconfigured");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);

  useEffect(() => {
    let active = true;
    if (!kakaoMapKey) {
      setStatus("unconfigured");
      return () => { active = false; };
    }

    setStatus("loading");
    loadKakaoMaps().then((kakao) => {
      if (!active) return;
      setMapsApi(kakao);
    }).catch(() => {
      if (active) setStatus("error");
    });
    return () => { active = false; };
  }, [retryCount]);

  useEffect(() => {
    if (!mapsApi || !containerRef.current) return undefined;

    setMapInstance(null);
    let map = null;
    let observer = null;
    let relayout = null;
    let resizeListenerAdded = false;
    try {
      const { latitude, longitude } = initialCenterRef.current;
      map = new mapsApi.maps.Map(containerRef.current, {
        center: new mapsApi.maps.LatLng(latitude, longitude),
        level: 5,
      });
      mapRef.current = map;
      setMapInstance(map);
      setStatus("ready");

      relayout = () => map.relayout();
      observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(relayout) : null;
      observer?.observe(containerRef.current);
      window.addEventListener("resize", relayout);
      resizeListenerAdded = true;

      return () => {
        observer?.disconnect();
        if (resizeListenerAdded && relayout) window.removeEventListener("resize", relayout);
        overlaysRef.current.forEach((overlay) => overlay.setMap(null));
        overlaysRef.current = [];
        mapRef.current = null;
      };
    } catch {
      observer?.disconnect();
      if (resizeListenerAdded && relayout) window.removeEventListener("resize", relayout);
      overlaysRef.current.forEach((overlay) => overlay.setMap(null));
      overlaysRef.current = [];
      mapRef.current = null;
      setMapInstance(null);
      setStatus("error");
      return undefined;
    }
  }, [mapsApi, retryCount]);

  useEffect(() => {
    if (!mapsApi || !mapInstance) return undefined;
    const handleIdle = () => setMapViewRevision((revision) => revision + 1);
    mapsApi.maps.event.addListener(mapInstance, "idle", handleIdle);
    return () => mapsApi.maps.event.removeListener(mapInstance, "idle", handleIdle);
  }, [mapsApi, mapInstance]);

  useEffect(() => {
    if (!mapsApi || !mapInstance || !userPosition) return undefined;
    const dot = document.createElement("span");
    dot.className = "kakao-current-location";
    dot.title = "내 위치";
    dot.setAttribute("role", "img");
    dot.setAttribute("aria-label", "내 위치");
    const overlay = new mapsApi.maps.CustomOverlay({
      content: dot,
      position: new mapsApi.maps.LatLng(userPosition.latitude, userPosition.longitude),
      xAnchor: 0.5,
      yAnchor: 0.5,
      zIndex: 30,
    });
    overlay.setMap(mapInstance);
    return () => overlay.setMap(null);
  }, [mapsApi, mapInstance, userPosition]);

  useEffect(() => {
    if (!mapsApi || !mapInstance) return undefined;

    overlaysRef.current.forEach((overlay) => overlay.setMap(null));
    overlaysRef.current = [];
    const groups = clusterNearbyCafes(cafes, mapsApi, mapInstance);
    const bounds = new mapsApi.maps.LatLngBounds();
    const located = cafes.filter((cafe) => Number.isFinite(cafe.latitude) && Number.isFinite(cafe.longitude));
    located.forEach((cafe) => bounds.extend(new mapsApi.maps.LatLng(cafe.latitude, cafe.longitude)));

    groups.forEach((group) => {
      const cafe = group[0].cafe;
      const position = group[0].position;
      const content = group.length > 1
        ? makeCafeClusterContent(group, selectedId, (place) => onSelectRef.current?.(place))
        : document.createElement("button");
      if (group.length === 1) {
        content.type = "button";
        content.className = "kakao-place-pin" + (selectedId === cafe.id ? " active" : "");
        content.textContent = cafe.name;
        content.setAttribute("aria-label", `${cafe.name} 선택`);
        content.setAttribute("aria-pressed", String(selectedId === cafe.id));
        content.addEventListener("click", () => onSelectRef.current?.(cafe));
      }
      const overlay = new mapsApi.maps.CustomOverlay({
        content,
        position,
        xAnchor: 0.5,
        yAnchor: 1.15,
        zIndex: group.some(({ cafe: item }) => item.id === selectedId) ? 20 : 10,
        clickable: true,
      });
      overlay.setMap(mapInstance);
      overlaysRef.current.push(overlay);
    });

    const viewportKey = center
      ? `center:${center.latitude},${center.longitude},${viewportRevision}`
      : `results:${located.map((cafe) => cafe.id).join(",")}`;
    if (viewportRef.current?.map !== mapInstance || viewportRef.current?.key !== viewportKey) {
      viewportRef.current = { map: mapInstance, key: viewportKey };
      if (center) {
        mapInstance.setCenter(new mapsApi.maps.LatLng(center.latitude, center.longitude));
        mapInstance.setLevel(5);
      } else if (located.length > 1 && !bounds.isEmpty()) {
        mapInstance.setBounds(bounds, 48, 48, 48, 48);
      } else if (located.length === 1) {
        mapInstance.setCenter(new mapsApi.maps.LatLng(located[0].latitude, located[0].longitude));
        mapInstance.setLevel(4);
      }
    }

    return () => {
      overlaysRef.current.forEach((overlay) => overlay.setMap(null));
      overlaysRef.current = [];
    };
  }, [cafes, selectedId, mapsApi, mapInstance, center?.latitude, center?.longitude, viewportRevision, mapViewRevision]);

  return <div className={`map-scene${expanded ? " expanded" : ""}`} role="region" aria-label="주변 카페 지도">
    <div ref={containerRef} className="map-canvas" aria-hidden={status !== "ready"} />
    {status !== "ready" && <div className="map-state" role="status">
      <span className="map-state-icon"><Icon name="map" size={24} /></span>
      {status === "unconfigured" ? <><strong>지도를 표시할 수 없어요</strong><span>카페 정보는 목록에서 확인해 주세요.</span></> : null}
      {status === "loading" ? <><strong>지도를 불러오는 중이에요</strong><span>잠시만 기다려 주세요.</span></> : null}
      {status === "error" ? <><strong>지도를 불러오지 못했어요</strong><span>카페 목록에서 정보를 확인하거나 다시 시도해 주세요.</span><button type="button" className="button-secondary" onClick={() => setRetryCount((count) => count + 1)}>지도 다시 불러오기</button></> : null}
    </div>}
    <div className="map-controls">
      {status === "ready" && onSearchHere && <button type="button" className="map-control-button map-search-here" onClick={() => {
        const mapCenter = mapRef.current?.getCenter();
        if (mapCenter) onSearchHere({ latitude: mapCenter.getLat(), longitude: mapCenter.getLng() });
      }}><Icon name="search" size={15} />{searchHereLabel}</button>}
      {onMyLocation && <button type="button" className="map-control-button map-location-button" onClick={onMyLocation} disabled={locating} aria-label={locating ? "현재 위치를 확인하고 있어요" : `${myLocationLabel} 주변 카페 다시 검색`}><Icon name="pin" size={16} />{myLocationLabel}</button>}
      {!expanded && onOpenMap && <button type="button" className="map-control-button map-preview-button" onClick={onOpenMap}><Icon name="map" size={15} />지도 보기<Icon name="arrow" size={15} /></button>}
    </div>
  </div>;
}
