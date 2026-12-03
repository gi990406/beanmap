import { useEffect, useRef, useState } from "react";
import { isFranchiseCafe, kakaoMapKey, loadKakaoMaps, normalizeKakaoPlace } from "./kakaoMaps.js";
import { CAFE_SEARCH_RADIUS } from "./cafeDiscovery.js";
import { apiRequest } from "./api.js";

const initialState = { status: "idle", results: [], error: "", profileError: "", loadMore: null };

export function useKakaoCafeSearch({ enabled, keyword, center }) {
  const [state, setState] = useState(initialState);
  const requestKey = JSON.stringify([enabled, keyword, center?.latitude, center?.longitude]);
  const [resultKey, setResultKey] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const generationRef = useRef(0);
  const appendNextPageRef = useRef(false);
  const resultsRef = useRef([]);

  useEffect(() => {
    const generation = ++generationRef.current;
    setResultKey(requestKey);
    let cancelled = false;
    appendNextPageRef.current = false;
    resultsRef.current = [];

    if (!enabled) {
      setState(initialState);
      return undefined;
    }

    if (!kakaoMapKey) {
      setState({ ...initialState, status: "unconfigured" });
      return () => { cancelled = true; };
    }

    setState({ ...initialState, status: "loading" });
    const timer = window.setTimeout(async () => {
      try {
        const kakao = await loadKakaoMaps();
        if (cancelled || generation !== generationRef.current) return;

        const places = new kakao.maps.services.Places();
        const options = { category_group_code: "CE7", size: 15 };

        if (center) {
          options.location = new kakao.maps.LatLng(center.latitude, center.longitude);
          options.radius = CAFE_SEARCH_RADIUS;
          options.sort = kakao.maps.services.SortBy.DISTANCE;
        }

        places.keywordSearch(keyword, (items, status, pagination) => {
          if (cancelled || generation !== generationRef.current) return;

          if (status === kakao.maps.services.Status.OK) {
            const places = items
              .filter((place) => !isFranchiseCafe(place.place_name))
              .map(normalizeKakaoPlace);
            const existingIds = new Set(resultsRef.current.map((item) => item.id));
            const newItems = places.filter((item) => !existingIds.has(item.id));

            if (!newItems.length && pagination?.hasNextPage) {
              appendNextPageRef.current = true;
              window.setTimeout(() => {
                if (!cancelled && generation === generationRef.current) pagination.nextPage();
              }, 0);
              return;
            }

            const append = appendNextPageRef.current;
            void (async () => {
              let profiles = [];
              let profileError = "";
              if (newItems.length) {
                const placeIds = newItems.map((place) => place.kakaoId);
                try {
                  const response = await apiRequest(`/cafes/by-place?placeIds=${encodeURIComponent(placeIds.join(","))}`);
                  profiles = response.cafes || [];
                } catch (error) {
                  profileError = error.message || "카페 운영 정보를 불러오지 못했어요.";
                }
              }
              if (cancelled || generation !== generationRef.current) return;

              const profilesByPlace = new Map(profiles.map((profile) => [String(profile.kakaoPlaceId), profile]));
              const enrichedItems = newItems.map((place) => {
                const profile = profilesByPlace.get(String(place.kakaoId));
                return {
                  ...place,
                  beanmapCafeId: profile?.id || "",
                  beanmapProfile: profile || null,
                  subtitle: profile?.description || place.subtitle,
                  tags: profile?.tags || [],
                  openingHours: profile?.openingHours || "",
                  beans: profile?.beans || [],
                };
              });
              const results = append ? [...resultsRef.current, ...enrichedItems] : enrichedItems;
              resultsRef.current = results;
              appendNextPageRef.current = false;
              setState({
                status: "success",
                results,
                error: "",
                profileError,
                loadMore: pagination?.hasNextPage ? () => pagination.nextPage() : null,
              });
            })();
            return;
          }

          if (status === kakao.maps.services.Status.ZERO_RESULT) {
            appendNextPageRef.current = false;
            setState({ ...initialState, status: resultsRef.current.length ? "success" : "empty", results: resultsRef.current });
            return;
          }

          appendNextPageRef.current = false;
          setState((current) => ({
            ...current,
            status: "error",
            error: "장소 검색에 실패했어요. 검색 설정과 네트워크 연결을 확인한 뒤 다시 시도해 주세요.",
          }));
        }, options);
      } catch (error) {
        if (cancelled || generation !== generationRef.current) return;
        setState({ ...initialState, status: "error", error: error?.message || "장소 정보를 불러오지 못했어요." });
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, keyword, center?.latitude, center?.longitude, requestKey, retryCount]);

  function loadMore() {
    if (!state.loadMore || state.status === "loading") return;
    appendNextPageRef.current = true;
    setState((current) => ({ ...current, status: "loading" }));
    state.loadMore();
  }

  return {
    ...(requestKey === resultKey ? state : { ...initialState, status: enabled ? "loading" : "idle" }),
    configured: Boolean(kakaoMapKey),
    hasMore: requestKey === resultKey && Boolean(state.loadMore),
    retry: () => setRetryCount((count) => count + 1),
    loadMore,
  };
}
