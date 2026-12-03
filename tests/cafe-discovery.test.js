import test from "node:test";
import assert from "node:assert/strict";
import { cafeCoordinates, DEFAULT_CAFE_MAP_CENTER, mergeCafeResults, planCafeSearch } from "../src/cafeDiscovery.js";

const seoul = { latitude: 37.5445, longitude: 127.056 };
const suwon = { latitude: 37.266, longitude: 127.035 };

test("nearby searches use the browser location or explicitly panned map", () => {
  assert.deepEqual(planCafeSearch({ query: "", filter: "전체", position: seoul }), { center: seoul, keyword: "카페" });
  assert.deepEqual(planCafeSearch({ query: "", filter: "전체" }).center, DEFAULT_CAFE_MAP_CENTER);
  assert.deepEqual(planCafeSearch({ query: "", filter: "전체", position: seoul, mapCenter: suwon }).center, suwon);
});

test("a named area is searchable outside the user's location without hardcoded district names", () => {
  assert.deepEqual(planCafeSearch({ query: "수원 인계동", filter: "디저트", position: seoul }), {
    center: null, keyword: "수원 인계동 디저트 카페",
  });
});

test("registered cafes absent from Kakao are first and duplicate place IDs are merged", () => {
  const registered = [
    { id: "kakao-1", beanmapCafeId: "21", name: "독립 로스터리", address: "경기 수원시 팔달구 인계동" },
    { id: "kakao-2", beanmapCafeId: "22", name: "두 번째 카페", address: "수원 인계동" },
    { id: "kakao-3", beanmapCafeId: "23", name: "멀리 있는 카페", address: "서울 성동구 성수동" },
  ];
  const places = [{ id: "kakao-4", name: "미등록 카페" }, { id: "kakao-2", beanmapCafeId: "22", phone: "테스트" }];
  const result = mergeCafeResults(registered, places, { query: "수원 인계동 카페", filter: "전체", center: null });
  assert.deepEqual(result.map((cafe) => cafe.id), ["kakao-1", "kakao-2", "kakao-4"]);
  assert.equal(result[1].phone, "테스트");
  assert.equal(result[1].address, "수원 인계동");
});

test("nearby registered cafes stay within the search area and in distance order", () => {
  const cafes = [
    { id: "far", ...suwon },
    { id: "not-located", latitude: null, longitude: null },
    { id: "second", latitude: seoul.latitude + 0.015, longitude: seoul.longitude },
    { id: "first", ...seoul },
  ];
  const result = mergeCafeResults(cafes, [{ id: "kakao" }], { query: "", filter: "전체", center: seoul });
  assert.deepEqual(result.map((cafe) => cafe.id), ["first", "second", "kakao"]);
  assert.equal(result[0].distance, "0m");
  assert.equal(cafeCoordinates({ latitude: "", longitude: 127 }), null);
});
