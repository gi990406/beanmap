import test from "node:test";
import assert from "node:assert/strict";
import { isFranchiseCafe, normalizeKakaoPlace } from "../src/kakaoMaps.js";

test("franchise names with a store branch are excluded", () => {
  assert.equal(isFranchiseCafe("스타벅스 성수점"), true);
  assert.equal(isFranchiseCafe("Mammoth Coffee Gangnam Branch"), true);
});

test("short franchise fragments do not block longer independent cafe names", () => {
  assert.equal(isFranchiseCafe("커피베이커리"), false);
  assert.equal(isFranchiseCafe("성수 커피베이커리"), false);
});

test("empty and invalid Kakao coordinates stay unavailable", () => {
  const place = normalizeKakaoPlace({ id: "1", place_name: "주소 없는 카페", x: "", y: "" });
  assert.equal(place.latitude, null);
  assert.equal(place.longitude, null);
  assert.equal(place.placeUrl, "https://map.kakao.com/link/search/%EC%A3%BC%EC%86%8C%20%EC%97%86%EB%8A%94%20%EC%B9%B4%ED%8E%98");
  assert.equal(normalizeKakaoPlace({ id: "2", x: "181", y: "37" }).longitude, null);
});

test("valid Kakao coordinates are converted to numeric values", () => {
  const place = normalizeKakaoPlace({ id: "3", x: "127.056", y: "37.5445" });
  assert.equal(place.latitude, 37.5445);
  assert.equal(place.longitude, 127.056);
});
