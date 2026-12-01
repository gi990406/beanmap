import React, { useEffect, useRef, useState } from "react";
import { getRegionCenter, kakaoMapKey, loadKakaoMaps } from "./kakaoMaps.js";

function Icon({ name, size = 20 }) {
  const shared = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  const paths = {
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  };
  return <svg {...shared}>{paths[name]}</svg>;
}

export default function KakaoMapScene({ cafes, selectedId, onSelect, expanded = false, region, onSearchHere }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const overlaysRef = useRef([]);
  const onSelectRef = useRef(onSelect);
  const renderedCafesRef = useRef(null);
  const [mapsApi, setMapsApi] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);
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
      setStatus("ready");
    }).catch(() => {
      if (active) setStatus("error");
    });
    return () => { active = false; };
  }, [retryCount]);

  useEffect(() => {
    if (!mapsApi || !containerRef.current) return undefined;

    try {
      const { latitude, longitude } = getRegionCenter(region);
      const map = new mapsApi.maps.Map(containerRef.current, {
        center: new mapsApi.maps.LatLng(latitude, longitude),
        level: 5,
      });
      mapRef.current = map;
      setMapInstance(map);

      const relayout = () => map.relayout();
      const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(relayout) : null;
      observer?.observe(containerRef.current);
      window.addEventListener("resize", relayout);

      return () => {
        observer?.disconnect();
        window.removeEventListener("resize", relayout);
        overlaysRef.current.forEach((overlay) => overlay.setMap(null));
        overlaysRef.current = [];
        mapRef.current = null;
      };
    } catch {
      setStatus("error");
      return undefined;
    }
  }, [mapsApi]);

  useEffect(() => {
    if (!mapsApi || !mapInstance) return;
    const { latitude, longitude } = getRegionCenter(region);
    mapInstance.setCenter(new mapsApi.maps.LatLng(latitude, longitude));
    mapInstance.setLevel(5);
  }, [region, mapsApi, mapInstance]);

  useEffect(() => {
    if (!mapsApi || !mapInstance) return undefined;

    const shouldFitResults = renderedCafesRef.current !== cafes;
    renderedCafesRef.current = cafes;
    overlaysRef.current.forEach((overlay) => overlay.setMap(null));
    overlaysRef.current = [];
    const bounds = new mapsApi.maps.LatLngBounds();

    cafes.forEach((cafe) => {
      if (!Number.isFinite(cafe.latitude) || !Number.isFinite(cafe.longitude)) return;
      const position = new mapsApi.maps.LatLng(cafe.latitude, cafe.longitude);
      bounds.extend(position);

      const button = document.createElement("button");
      button.type = "button";
      button.className = "kakao-place-pin" + (selectedId === cafe.id ? " active" : "");
      button.textContent = cafe.name;
      button.setAttribute("aria-label", `${cafe.name} 선택`);
      button.setAttribute("aria-pressed", String(selectedId === cafe.id));
      button.addEventListener("click", () => onSelectRef.current(cafe));

      const overlay = new mapsApi.maps.CustomOverlay({
        content: button,
        position,
        xAnchor: 0.5,
        yAnchor: 1.15,
        zIndex: selectedId === cafe.id ? 20 : 10,
        clickable: true,
      });
      overlay.setMap(mapInstance);
      overlaysRef.current.push(overlay);
    });

    if (!shouldFitResults) return undefined;
    if (cafes.length > 1 && !bounds.isEmpty()) {
      mapInstance.setBounds(bounds, 48, 48, 48, 48);
    } else if (cafes.length === 1) {
      mapInstance.setCenter(new mapsApi.maps.LatLng(cafes[0].latitude, cafes[0].longitude));
      mapInstance.setLevel(4);
    }

    return () => {
      overlaysRef.current.forEach((overlay) => overlay.setMap(null));
      overlaysRef.current = [];
    };
  }, [cafes, selectedId, mapsApi, mapInstance]);

  return <div className={`map-scene${expanded ? " expanded" : ""}`} role="region" aria-label="카카오 지도와 카페 위치">
    <div ref={containerRef} className="map-canvas" aria-hidden={status !== "ready"} />
    {status !== "ready" && <div className="map-state" role="status">
      <span className="map-state-icon"><Icon name="map" size={24} /></span>
      {status === "unconfigured" ? <><strong>카카오 지도를 연결해 주세요</strong><span>설정한 JavaScript 키로 실제 지도와 카페 검색을 시작할 수 있어요.</span></> : null}
      {status === "loading" ? <><strong>카카오 지도를 불러오는 중이에요</strong><span>잠시만 기다려 주세요.</span></> : null}
      {status === "error" ? <><strong>지도를 불러오지 못했어요</strong><span>JavaScript 키와 등록된 도메인, 네트워크 연결을 확인해 주세요.</span><button type="button" className="button-secondary" onClick={() => setRetryCount((count) => count + 1)}>다시 불러오기</button></> : null}
    </div>}
    {expanded && status === "ready" && <button type="button" className="map-search-here" onClick={() => {
      const center = mapRef.current?.getCenter();
      if (center) onSearchHere?.({ latitude: center.getLat(), longitude: center.getLng() });
    }}><Icon name="search" size={15} />현재 지도에서 검색</button>}
    {status === "ready" && <div className="map-stamp"><Icon name="pin" size={13} />카카오맵 장소 정보</div>}
  </div>;
}
