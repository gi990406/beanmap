import { useEffect, useRef, useState } from "react";
import { apiRequest } from "./api.js";

export function useCrowdReports(cafes, enabled = true) {
  const placeIds = [...new Set(cafes
    .map((cafe) => String(cafe?.kakaoId || cafe?.kakaoPlaceId || "").trim())
    .filter((placeId) => /^\d{1,64}$/.test(placeId)))].slice(0, 50).join(",");
  const [crowds, setCrowds] = useState({});
  const [loadState, setLoadState] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const reportRevisionRef = useRef(0);
  const pollRequestRef = useRef(0);

  useEffect(() => {
    let active = true;
    if (!enabled || !placeIds) {
      if (!placeIds) setCrowds({});
      setLoadState("ready");
      setLoadError("");
      return () => { active = false; };
    }

    const doc = window.document;
    let interval = null;

    async function refresh() {
      if (doc.visibilityState === "hidden") return;
      const reportRevision = reportRevisionRef.current;
      const pollRequest = ++pollRequestRef.current;
      try {
        const response = await apiRequest(`/crowd/status?placeIds=${encodeURIComponent(placeIds)}`);
        if (!active || reportRevision !== reportRevisionRef.current || pollRequest !== pollRequestRef.current) return;
        setCrowds(response.crowds || {});
        setLoadState("ready");
        setLoadError("");
      } catch (error) {
        if (!active || reportRevision !== reportRevisionRef.current || pollRequest !== pollRequestRef.current) return;
        setLoadState("error");
        setLoadError(error.message || "혼잡도 정보를 불러오지 못했어요.");
      }
    }

    function stopPolling() {
      if (interval !== null) window.clearInterval(interval);
      interval = null;
    }

    function onVisibilityChange() {
      pollRequestRef.current += 1;
      stopPolling();
      if (doc.visibilityState !== "visible") return;
      setLoadState("loading");
      void refresh();
      interval = window.setInterval(refresh, 30_000);
    }

    doc.addEventListener("visibilitychange", onVisibilityChange);
    onVisibilityChange();
    return () => {
      active = false;
      pollRequestRef.current += 1;
      doc.removeEventListener("visibilitychange", onVisibilityChange);
      stopPolling();
    };
  }, [placeIds, enabled]);

  async function submitReport(placeId, level, location, cafe) {
    const normalizedId = String(placeId || "").trim();
    const response = await apiRequest("/crowd/reports", {
      method: "POST",
      body: {
        placeId: normalizedId,
        level,
        location,
        place: {
          name: cafe?.name || "",
          latitude: cafe?.latitude,
          longitude: cafe?.longitude,
        },
      },
    });
    reportRevisionRef.current += 1;
    if (response.crowd) {
      setCrowds((current) => ({ ...current, [normalizedId]: response.crowd }));
      setLoadState("ready");
      setLoadError("");
    }
    return response.crowd;
  }

  return { crowds, loadState, loadError, submitReport };
}
