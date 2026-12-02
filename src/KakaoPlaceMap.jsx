import React, { useEffect, useRef, useState } from "react";
import { kakaoMapKey, loadKakaoMaps } from "./kakaoMaps.js";

export default function KakaoPlaceMap({ cafe }) {
  const containerRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const latitude = cafe.latitude === null || cafe.latitude === undefined || cafe.latitude === "" ? null : Number(cafe.latitude);
  const longitude = cafe.longitude === null || cafe.longitude === undefined || cafe.longitude === "" ? null : Number(cafe.longitude);
  const hasPosition = Number.isFinite(latitude) && Number.isFinite(longitude);

  useEffect(() => {
    const container = containerRef.current;
    container?.replaceChildren();
    if (!kakaoMapKey || !hasPosition || !container) {
      setMapReady(false);
      return undefined;
    }

    let active = true;
    setMapReady(false);
    const renderMap = () => {
      loadKakaoMaps().then((kakao) => {
        if (!active) return;
        const position = new kakao.maps.LatLng(latitude, longitude);
        new kakao.maps.StaticMap(container, {
          center: position,
          level: 4,
          marker: { position },
        });
        setMapReady(true);
      }).catch(() => {
        if (active) setMapReady(false);
      });
    };
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          renderMap();
        }
      }, { rootMargin: "160px" })
      : null;
    if (observer) observer.observe(container);
    else renderMap();

    return () => {
      active = false;
      observer?.disconnect();
      container.replaceChildren();
    };
  }, [latitude, longitude, hasPosition]);

  return <span className="kakao-place-map" role="img" aria-label={`${cafe.name} 카카오맵 위치`}>
    <span ref={containerRef} className="kakao-place-map-canvas" aria-hidden="true" />
    {!mapReady && <span className="place-map-fallback" aria-hidden="true"><svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg><small>{cafe.category || "카카오 장소"}</small></span>}
    <span className="place-map-stamp" aria-hidden="true">Kakao Map</span>
  </span>;
}
