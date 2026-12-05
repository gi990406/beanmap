import { useEffect, useState } from "react";

const initialState = { status: "idle", position: null, error: "" };

function locationErrorMessage(error) {
  if (error.code === error.PERMISSION_DENIED) {
    return "브라우저의 사이트 설정에서 BEANMAP 위치 권한을 허용한 뒤 다시 확인해 주세요.";
  }
  if (error.code === error.TIMEOUT) return "위치 확인 시간이 지났어요. 다시 시도해 주세요.";
  return "기기의 위치를 확인하지 못했어요. 위치 서비스를 확인해 주세요.";
}

export function useForegroundLocation(enabled, once = false) {
  const [state, setState] = useState(initialState);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState(initialState);
      return undefined;
    }

    if (!navigator.geolocation) {
      setState({ status: "unsupported", position: null, error: "이 브라우저에서는 현재 위치를 사용할 수 없어요." });
      return undefined;
    }

    if (!window.isSecureContext) {
      setState({ status: "insecure", position: null, error: "보안 연결(HTTPS)에서 현재 위치를 사용할 수 있어요." });
      return undefined;
    }

    let disposed = false;
    let watchId = null;
    let acquired = false;
    let permissionDenied = false;

    function stopWatching() {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }

    function startWatching() {
      if (disposed || permissionDenied || (once && acquired) || watchId !== null || document.visibilityState === "hidden") return;
      setState((current) => ({ status: "requesting", position: current.position, error: "" }));
      try {
        watchId = navigator.geolocation.watchPosition(({ coords }) => {
          if (disposed || document.visibilityState === "hidden") return;
          const position = {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          };
          if (!Number.isFinite(position.latitude) || !Number.isFinite(position.longitude)
            || position.latitude < -90 || position.latitude > 90
            || position.longitude < -180 || position.longitude > 180) {
            setState({ status: "unavailable", position: null, error: "기기의 위치를 확인하지 못했어요. 위치 서비스를 확인해 주세요." });
            stopWatching();
            return;
          }
          acquired = true;
          setState({ status: "ready", position, error: "" });
          if (once) stopWatching();
        }, (error) => {
          if (disposed) return;
          stopWatching();
          const status = error.code === error.PERMISSION_DENIED ? "denied" : "unavailable";
          permissionDenied = status === "denied";
          setState({ status, position: null, error: locationErrorMessage(error) });
        }, { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 });
      } catch {
        setState({ status: "unavailable", position: null, error: "기기 위치를 시작하지 못했어요. 브라우저 설정을 확인해 주세요." });
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        stopWatching();
        if (!once || !acquired) {
          setState((current) => current.status === "denied"
            ? current
            : { ...current, status: "paused", error: "" });
        }
      } else {
        startWatching();
      }
    }

    setState({ status: "requesting", position: null, error: "" });
    startWatching();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      disposed = true;
      stopWatching();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, once, attempt]);

  return {
    ...state,
    retry: () => setAttempt((current) => current + 1),
  };
}
