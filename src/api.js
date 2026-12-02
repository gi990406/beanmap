export const apiBase = (import.meta.env.VITE_BEANMAP_API_URL || "/api").replace(/\/$/, "");

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  let response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...options,
      headers,
      credentials: "include",
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new Error("BEANMAP 서버에 연결할 수 없어요. MySQL과 API가 실행 중인지 확인해 주세요.");
  }

  let payload = {};
  try { payload = await response.json(); } catch { /* Empty or non-JSON response. */ }
  if (!response.ok) {
    const message = payload.error || (response.status >= 502
      ? "BEANMAP API에 연결할 수 없어요. Docker 서비스 상태를 확인해 주세요."
      : response.status >= 500 ? "서버에서 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요."
        : "요청을 처리하지 못했어요.");
    throw new Error(message);
  }
  return payload;
}
