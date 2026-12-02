import { useEffect, useState } from "react";
import { apiRequest } from "./api.js";

export function useCrowdReports(cafes) {
  const placeIds = [...new Set(cafes
    .map((cafe) => String(cafe?.kakaoId || cafe?.kakaoPlaceId || "").trim())
    .filter((placeId) => /^\d{1,64}$/.test(placeId)))].slice(0, 50).join(",");
  const [crowds, setCrowds] = useState({});
  const [loadState, setLoadState] = useState("loading");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    if (!placeIds) {
      setCrowds({});
      setLoadState("ready");
      setLoadError("");
      return () => { active = false; };
    }

    async function refresh() {
      try {
        const response = await apiRequest(`/crowd/status?placeIds=${encodeURIComponent(placeIds)}`);
        if (!active) return;
        setCrowds(response.crowds || {});
        setLoadState("ready");
        setLoadError("");
      } catch (error) {
        if (!active) return;
        setLoadState("error");
        setLoadError(error.message || "혼잡도 정보를 불러오지 못했어요.");
      }
    }

    setLoadState("loading");
    void refresh();
    const interval = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [placeIds]);

  async function submitReport(placeId, level, location, placeLocation) {
    const normalizedId = String(placeId || "").trim();
    const response = await apiRequest("/crowd/reports", {
      method: "POST",
      body: { placeId: normalizedId, level, location, placeLocation },
    });
    if (response.crowd) {
      setCrowds((current) => ({ ...current, [normalizedId]: response.crowd }));
      setLoadState("ready");
      setLoadError("");
    }
    return response.crowd;
  }

  return { crowds, loadState, loadError, submitReport };
}
