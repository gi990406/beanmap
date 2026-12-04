import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "./api.js";

const accuracyLimitMeters = 50;
const radiusMeters = 100;
const heartbeatMs = 30_000;
const presenceIdKey = "beanmap-crowd-presence-id";

function newPresenceId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function getPresenceId() {
  try {
    const saved = window.sessionStorage.getItem(presenceIdKey);
    if (saved) return saved;
    const created = newPresenceId();
    window.sessionStorage.setItem(presenceIdKey, created);
    return created;
  } catch {
    return newPresenceId();
  }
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

function normalizeCafeLocations(cafes, eligiblePlaceIds) {
  const unique = new Map();
  for (const cafe of cafes) {
    const placeId = String(cafe?.kakaoId || cafe?.kakaoPlaceId || "").trim();
    const latitude = Number(cafe?.latitude);
    const longitude = Number(cafe?.longitude);
    if (!eligiblePlaceIds.has(placeId) || !/^\d{1,64}$/.test(placeId) || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) continue;
    unique.set(placeId, { placeId, latitude, longitude });
  }
  return [...unique.values()].slice(0, 50);
}

export function useCrowdPresence(cafes, active = true, crowds = {}) {
  const eligiblePlaceIdsKey = Object.keys(crowds)
    .filter((placeId) => Number(crowds[placeId]?.tableCount) > 0)
    .sort()
    .join(",");
  const locations = useMemo(() => normalizeCafeLocations(
    cafes,
    new Set(eligiblePlaceIdsKey ? eligiblePlaceIdsKey.split(",") : []),
  ), [cafes, eligiblePlaceIdsKey]);
  const locationsRef = useRef(locations);
  locationsRef.current = locations;
  const [status, setStatus] = useState("off");
  const [error, setError] = useState("");
  const visitorIdRef = useRef("");

  useEffect(() => {
    if (!active) {
      setStatus("off");
      setError("");
      return undefined;
    }

    if (!navigator.geolocation) {
      setStatus("error");
      setError("이 브라우저에서는 기기 위치를 사용할 수 없어요.");
      return undefined;
    }
    if (!window.isSecureContext) {
      setStatus("error");
      setError("보안 연결(HTTPS)에서 위치 추정을 사용할 수 있어요.");
      return undefined;
    }

    let disposed = false;
    let watchId = null;
    let heartbeatId = null;
    let requestQueue = Promise.resolve();
    let lastSentPlaceId;
    let lastSentAt = 0;
    let currentPlaceId = null;
    let currentAccuracy = null;

    visitorIdRef.current = visitorIdRef.current || getPresenceId();
    const visitorId = visitorIdRef.current;

    function sendPresence(placeId, accuracy) {
      const now = Date.now();
      if (lastSentPlaceId === placeId && now - lastSentAt < heartbeatMs - 1_000) return;
      lastSentPlaceId = placeId;
      lastSentAt = now;
      const body = { visitorId, placeId };
      if (placeId) body.accuracy = accuracy;
      requestQueue = requestQueue.catch(() => {}).then(() => apiRequest("/crowd/presence", {
        method: "POST",
        body,
      })).then(() => {
        if (!disposed && placeId && currentPlaceId === placeId && document.visibilityState === "visible") {
          setStatus("tracking");
          setError("");
        }
      });
      void requestQueue.catch((requestError) => {
        if (disposed || document.visibilityState === "hidden") return;
        setStatus("error");
        setError(requestError.message || "위치 기반 혼잡도 신호를 전송하지 못했어요.");
      });
    }

    function matchCafe(position) {
      const { latitude, longitude, accuracy } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
        || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > accuracyLimitMeters) {
        currentPlaceId = null;
        currentAccuracy = null;
        sendPresence(null, null);
        setStatus("searching");
        setError("");
        return;
      }

      const currentLocation = { latitude, longitude };
      let nearest = null;
      for (const cafe of locationsRef.current) {
        const distance = metersBetween(currentLocation, cafe);
        if (!nearest || distance < nearest.distance) nearest = { placeId: cafe.placeId, distance };
      }

      currentPlaceId = nearest && nearest.distance + accuracy <= radiusMeters ? nearest.placeId : null;
      currentAccuracy = accuracy;
      sendPresence(currentPlaceId, currentAccuracy);
      setStatus(currentPlaceId ? "tracking" : "searching");
      setError("");
    }

    function startWatching() {
      if (disposed || watchId !== null || document.visibilityState === "hidden") return;
      setStatus("starting");
      try {
        watchId = navigator.geolocation.watchPosition(matchCafe, (locationError) => {
          if (disposed) return;
          currentPlaceId = null;
          currentAccuracy = null;
          sendPresence(null, null);
          setStatus("error");
          setError(locationError.code === locationError.PERMISSION_DENIED
            ? "위치 권한이 꺼져 있어요. 브라우저 설정에서 허용해 주세요."
            : locationError.code === locationError.TIMEOUT
              ? "위치 확인 시간이 지났어요. 지도에서 내 위치를 다시 확인해 주세요."
              : "기기 위치를 확인하지 못했어요. 위치 서비스를 확인해 주세요.");
        }, { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 });
      } catch {
        setStatus("error");
        setError("기기 위치를 시작하지 못했어요. 브라우저 설정을 확인해 주세요.");
      }
    }

    function stopWatching() {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
      currentPlaceId = null;
      currentAccuracy = null;
      sendPresence(null, null);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        stopWatching();
        setStatus("paused");
      } else {
        startWatching();
      }
    }

    setStatus("starting");
    setError("");
    startWatching();
    heartbeatId = window.setInterval(() => {
      if (document.visibilityState === "visible" && currentPlaceId) {
        sendPresence(currentPlaceId, currentAccuracy);
      }
    }, heartbeatMs);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      disposed = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (heartbeatId !== null) window.clearInterval(heartbeatId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (lastSentPlaceId) {
        requestQueue = requestQueue.catch(() => {}).then(() => apiRequest("/crowd/presence", {
          method: "POST",
          body: { visitorId, placeId: null },
        }));
        void requestQueue.catch(() => {});
      }
      visitorIdRef.current = "";
      try { window.sessionStorage.removeItem(presenceIdKey); } catch { /* Session storage is optional. */ }
    };
  }, [active]);

  return { enabled: active, status: active ? status : "off", error: active ? error : "" };
}
