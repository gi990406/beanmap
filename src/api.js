export const apiBase = (import.meta.env.VITE_BEANMAP_API_URL || "/api").replace(/\/$/, "");

function apiError(message, status) {
  const error = new Error(message);
  if (status !== undefined) error.status = status;
  return error;
}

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
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("BEANMAP 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.");
  }

  let payload = {};
  try {
    payload = await response.json();
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    if (response.ok) throw apiError("BEANMAP 서버에서 올바른 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.", response.status);
  }
  if (response.ok && (!payload || typeof payload !== "object" || Array.isArray(payload))) {
    throw apiError("BEANMAP 서버에서 올바른 응답을 받지 못했어요. 잠시 후 다시 시도해 주세요.", response.status);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) payload = {};
  if (!response.ok) {
    const message = payload.error || (response.status >= 502
      ? "BEANMAP 서비스가 일시적으로 응답하지 않아요. 잠시 후 다시 시도해 주세요."
      : response.status >= 500 ? "서버에서 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요."
        : "요청을 처리하지 못했어요.");
    throw apiError(message, response.status);
  }
  return payload;
}
