import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import mysql from "mysql2/promise";

const scrypt = promisify(scryptCallback);
const port = Number(process.env.PORT || 8787);
const cookieName = "beanmap_session";
const sessionLifetimeSeconds = 60 * 60 * 24 * 14;
const ownerDocumentMaxBytes = 5 * 1024 * 1024;
const ownerDocumentMimeTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const cafeMenuPhotoMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const cafeProfilePhotoMaxBytes = 2 * 1024 * 1024;
const cafeProfilePhotoLimit = 5;
const cafeBannerAdMaxBytes = 5 * 1024 * 1024;
const cafeBannerAdMinimumWidth = 600;
const cafeBannerAdMaximumWidth = 12000;
const cafeBannerAdMaximumHeight = 6000;
const cafeBannerAdMinimumAspectRatio = 2;
const openingHoursMaxBytes = 5 * 1024;
const crowdReportRadiusMeters = 100;
const crowdLocationAccuracyMeters = 50;
const customerCoffeeTasteIds = new Set(["nutty", "chocolate", "fruity", "floral", "sweet", "bold"]);
const customerCafeAtmosphereIds = new Set(["quiet", "work", "conversation", "cozy", "spacious", "natural"]);
const allowedOrigins = new Set((process.env.WEB_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",").map((origin) => origin.trim()).filter(Boolean));
const cookieSecure = process.env.COOKIE_SECURE === "true";
const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || "beanmap",
  user: process.env.DB_USER || "beanmap",
  password: process.env.DB_PASSWORD || "",
  serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY_PATH
    ? readFileSync(process.env.DB_SERVER_PUBLIC_KEY_PATH)
    : undefined,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  timezone: "Z",
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const loginAttempts = new Map();
const authRateLimitEntriesLimit = 50_000;
let nextAuthRateLimitCleanupAt = 0;
const crowdPresence = new Map();
const crowdPresenceTtlMs = 90_000;
const crowdPresenceLimit = 10_000;
const crowdPresenceRateLimits = new Map();

function clientAddress(req) {
  const forwardedAddress = process.env.TRUST_PROXY === "true"
    ? String(req.headers["x-forwarded-for"] || "").split(",").map((value) => value.trim()).filter(Boolean).at(-1)
    : "";
  return forwardedAddress || req.socket.remoteAddress || "unknown";
}

function cleanupAuthRateLimits(now = Date.now()) {
  if (now < nextAuthRateLimitCleanupAt) return;
  nextAuthRateLimitCleanupAt = now + 60_000;
  for (const [key, attempt] of loginAttempts) {
    if (attempt.resetAt <= now) loginAttempts.delete(key);
  }
}

function recordAuthRateLimit(key, limit, windowMs, message) {
  const now = Date.now();
  cleanupAuthRateLimits(now);
  const current = loginAttempts.get(key);
  if (current && current.resetAt > now && current.count >= limit) throw new HttpError(429, message);
  const next = current && current.resetAt > now
    ? { count: current.count + 1, resetAt: current.resetAt }
    : { count: 1, resetAt: now + windowMs };
  loginAttempts.delete(key);
  loginAttempts.set(key, next);
  while (loginAttempts.size > authRateLimitEntriesLimit) {
    loginAttempts.delete(loginAttempts.keys().next().value);
  }
}

function loginRateLimit(req, loginKey, isAdminLogin) {
  const address = clientAddress(req);
  recordAuthRateLimit(`login:ip:${address}`, 60, 15 * 60_000, "이 주소에서 로그인 요청이 많아요. 잠시 후 다시 시도해 주세요.");
  const role = isAdminLogin ? "admin" : "customer";
  recordAuthRateLimit(`login:identity:${role}:${address}:${loginKey}`, 10, 15 * 60_000, "로그인 시도가 많아요. 잠시 후 다시 시도해 주세요.");
}

function clearLoginIdentityLimit(req, loginKey, isAdminLogin) {
  loginAttempts.delete(`login:identity:${isAdminLogin ? "admin" : "customer"}:${clientAddress(req)}:${loginKey}`);
}

function registrationIpRateLimit(req) {
  recordAuthRateLimit(`register:ip:${clientAddress(req)}`, 10, 60 * 60_000, "이 주소에서 회원가입 요청이 많아요. 잠시 후 다시 시도해 주세요.");
}

function registrationIdentityRateLimit(role, email) {
  recordAuthRateLimit(`register:identity:${role}:${email}`, 5, 60 * 60_000, "이 이메일의 회원가입 요청이 많아요. 잠시 후 다시 시도해 주세요.");
}

function removeCrowdPresence(visitorId) {
  const presence = crowdPresence.get(visitorId);
  if (presence?.expiryTimer) clearTimeout(presence.expiryTimer);
  crowdPresence.delete(visitorId);
}

function pruneCrowdPresence(now = Date.now()) {
  for (const [visitorId, presence] of crowdPresence) {
    if (now - presence.updatedAt > crowdPresenceTtlMs) removeCrowdPresence(visitorId);
  }
}

function storeCrowdPresence(visitorId, placeId, now) {
  removeCrowdPresence(visitorId);
  const presence = { placeId, updatedAt: now };
  presence.expiryTimer = setTimeout(() => {
    if (crowdPresence.get(visitorId) === presence) crowdPresence.delete(visitorId);
  }, crowdPresenceTtlMs);
  presence.expiryTimer.unref?.();
  crowdPresence.set(visitorId, presence);
}

function crowdPresenceRateLimit(req, userId = null, includeIp = true) {
  const now = Date.now();
  const limits = [];
  if (includeIp) {
    limits.push({ key: `ip:${clientAddress(req)}`, count: 120 });
  }
  if (userId !== null) limits.push({ key: `user:${userId}`, count: 12 });

  for (const limit of limits) {
    const current = crowdPresenceRateLimits.get(limit.key);
    if (current && current.resetAt > now && current.count >= limit.count) {
      throw new HttpError(429, "위치 신호 요청이 많아요. 잠시 후 다시 시도해 주세요.");
    }
  }

  for (const limit of limits) {
    const current = crowdPresenceRateLimits.get(limit.key);
    const next = current && current.resetAt > now
      ? { count: current.count + 1, resetAt: current.resetAt }
      : { count: 1, resetAt: now + 60_000 };
    crowdPresenceRateLimits.delete(limit.key);
    crowdPresenceRateLimits.set(limit.key, next);
  }

  while (crowdPresenceRateLimits.size > 20_000) {
    crowdPresenceRateLimits.delete(crowdPresenceRateLimits.keys().next().value);
  }
}

function json(res, status, body, headers = {}) {
  const content = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    ...headers,
  });
  res.end(content);
}

function empty(res, status = 204, headers = {}) {
  res.writeHead(status, headers);
  res.end();
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    throw new HttpError(403, "허용되지 않은 웹 주소에서 요청했어요.");
  }
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
}

function cookies(req) {
  const header = req.headers.cookie || "";
  const result = {};
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (!name) continue;
    try {
      result[name] = decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      // Ignore malformed cookie values so they cannot break unrelated requests.
    }
  }
  return result;
}

function setSessionCookie(res, token) {
  const flags = [
    `${cookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${sessionLifetimeSeconds}`,
  ];
  if (cookieSecure) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

function clearSessionCookie(res) {
  const flags = [`${cookieName}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (cookieSecure) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

async function requestBody(req, limit = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "요청 내용이 너무 커요.");
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("object required");
    return value;
  } catch {
    throw new HttpError(400, "요청 내용을 JSON으로 읽지 못했어요.");
  }
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function publicUser(row) {
  return {
    id: String(row.id),
    email: row.email,
    name: row.display_name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function sessionUser(req) {
  const token = cookies(req)[cookieName];
  if (!token) return null;
  const [rows] = await pool.execute(
    `SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.status = 'active'
     LIMIT 1`,
    [hashToken(token)],
  );
  return rows[0] || null;
}

function requireRole(user, role) {
  if (!user) throw new HttpError(401, "먼저 로그인해 주세요.");
  if (user.role !== role) throw new HttpError(403, "이 페이지를 볼 권한이 없어요.");
  return user;
}

async function createSession(userId, res) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeSeconds * 1000);
  await pool.execute(
    "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    [hashToken(token), userId, expiresAt],
  );
  setSessionCookie(res, token);
}

async function passwordDigest(password, salt = randomBytes(16).toString("hex")) {
  const digest = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${Buffer.from(digest).toString("hex")}`;
}

async function passwordMatches(password, saved) {
  const [algorithm, salt, expectedHex] = String(saved || "").split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex) return false;
  const actual = Buffer.from(await scrypt(password, salt, 64));
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function normalizeEmail(value) {
  const email = String(value || "").trim().toLocaleLowerCase("en-US");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new HttpError(400, "이메일 주소를 확인해 주세요.");
  }
  return email;
}

function normalizeAdminId(value) {
  const loginId = String(value || "").trim().toLocaleLowerCase("en-US");
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(loginId)) {
    throw new HttpError(400, "관리자 아이디는 영문, 숫자, 점, 밑줄, 하이픈을 사용해 3~64자로 입력해 주세요.");
  }
  return loginId;
}

function ownerBusinessDocumentInput(value) {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "사업자등록증 파일을 확인해 주세요.");

  const fileName = requiredText(value.fileName, "파일 이름", 255).replace(/[\u0000-\u001f\u007f/\\]/g, "_");
  const mimeType = String(value.mimeType || "").trim().toLocaleLowerCase("en-US");
  if (!ownerDocumentMimeTypes.has(mimeType)) throw new HttpError(400, "JPG, PNG, WebP 이미지 또는 PDF 파일을 첨부해 주세요.");

  const dataUrl = String(value.dataUrl || "");
  const match = /^data:([^;,]+);base64,((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/.exec(dataUrl);
  if (!match || match[1] !== mimeType) throw new HttpError(400, "사업자등록증 파일을 읽지 못했어요. 다시 첨부해 주세요.");

  const content = Buffer.from(match[2], "base64");
  if (!content.length || content.length > ownerDocumentMaxBytes || Number(value.size) !== content.length) {
    throw new HttpError(400, "사업자등록증은 5MB 이하 파일로 첨부해 주세요.");
  }

  const validSignature = mimeType === "image/jpeg"
    ? content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff
    : mimeType === "image/png"
      ? content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : mimeType === "image/webp"
        ? content.length >= 12 && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP"
        : content.toString("ascii", 0, 5) === "%PDF-";
  if (!validSignature) throw new HttpError(400, "파일 형식을 확인해 주세요. 이미지 또는 PDF 원본을 첨부해 주세요.");

  return { fileName, mimeType, content };
}

function cafeMenuPhotoInput(value) {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "메뉴 사진을 확인해 주세요.");
  const mimeType = String(value.mimeType || "").trim().toLocaleLowerCase("en-US");
  if (!cafeMenuPhotoMimeTypes.has(mimeType)) throw new HttpError(400, "메뉴 사진은 JPG, PNG 또는 WebP로 첨부해 주세요.");
  const dataUrl = String(value.dataUrl || "");
  const match = /^data:([^;,]+);base64,((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/.exec(dataUrl);
  if (!match || match[1] !== mimeType) throw new HttpError(400, "메뉴 사진을 읽지 못했어요. 다시 첨부해 주세요.");
  const content = Buffer.from(match[2], "base64");
  if (!content.length || content.length > ownerDocumentMaxBytes || Number(value.size) !== content.length) {
    throw new HttpError(400, "메뉴 사진은 5MB 이하로 첨부해 주세요.");
  }
  const validSignature = mimeType === "image/jpeg"
    ? content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff
    : mimeType === "image/png"
      ? content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : content.length >= 12 && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP";
  if (!validSignature) throw new HttpError(400, "사진 파일 형식을 확인해 주세요.");
  return { mimeType, content };
}

function cafeProfilePhotosInput(value) {
  if (!Array.isArray(value) || value.length > cafeProfilePhotoLimit) {
    throw new HttpError(400, "카페 사진은 최대 5장까지 등록할 수 있어요.");
  }
  return value.map((photo) => {
    if (!photo || typeof photo !== "object" || Array.isArray(photo)) throw new HttpError(400, "카페 사진을 확인해 주세요.");
    const mimeType = String(photo.mimeType || "").trim().toLocaleLowerCase("en-US");
    if (!cafeMenuPhotoMimeTypes.has(mimeType)) throw new HttpError(400, "카페 사진은 JPG, PNG 또는 WebP로 첨부해 주세요.");
    const dataUrl = String(photo.dataUrl || "");
    const match = /^data:([^;,]+);base64,((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/.exec(dataUrl);
    if (!match || match[1] !== mimeType) throw new HttpError(400, "카페 사진을 읽지 못했어요. 다시 첨부해 주세요.");
    const content = Buffer.from(match[2], "base64");
    if (!content.length || content.length > cafeProfilePhotoMaxBytes || Number(photo.size) !== content.length) {
      throw new HttpError(400, "카페 사진은 한 장당 2MB 이하로 첨부해 주세요.");
    }
    const validSignature = mimeType === "image/jpeg"
      ? content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff
      : mimeType === "image/png"
        ? content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : content.length >= 12 && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP";
    if (!validSignature) throw new HttpError(400, "사진 파일 형식을 확인해 주세요.");
    return { mimeType, content };
  });
}

function imageDimensions(content, mimeType) {
  if (mimeType === "image/png") {
    if (content.length < 24 || content.readUInt32BE(8) !== 13 || content.toString("ascii", 12, 16) !== "IHDR") return null;
    return { width: content.readUInt32BE(16), height: content.readUInt32BE(20) };
  }
  if (mimeType === "image/jpeg") {
    let offset = 2;
    while (offset + 4 <= content.length) {
      if (content[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (content[offset] === 0xff) offset += 1;
      const marker = content[offset];
      offset += 1;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
      if (offset + 2 > content.length) return null;
      const segmentLength = content.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > content.length) return null;
      const isStartOfFrame = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker);
      if (isStartOfFrame) {
        if (segmentLength < 7) return null;
        return { width: content.readUInt16BE(offset + 5), height: content.readUInt16BE(offset + 3) };
      }
      offset += segmentLength;
      if (marker === 0xda) return null;
    }
    return null;
  }
  if (mimeType === "image/webp" && content.length >= 20) {
    if (content.toString("ascii", 0, 4) !== "RIFF" || content.toString("ascii", 8, 12) !== "WEBP") return null;
    let offset = 12;
    while (offset + 8 <= content.length) {
      const chunkType = content.toString("ascii", offset, offset + 4);
      const chunkSize = content.readUInt32LE(offset + 4);
      const dataOffset = offset + 8;
      if (dataOffset + chunkSize > content.length) return null;
      if (chunkType === "VP8X" && chunkSize >= 10) {
        return {
          width: 1 + content.readUIntLE(dataOffset + 4, 3),
          height: 1 + content.readUIntLE(dataOffset + 7, 3),
        };
      }
      if (chunkType === "VP8 " && chunkSize >= 10
        && content[dataOffset + 3] === 0x9d && content[dataOffset + 4] === 0x01 && content[dataOffset + 5] === 0x2a) {
        return {
          width: content.readUInt16LE(dataOffset + 6) & 0x3fff,
          height: content.readUInt16LE(dataOffset + 8) & 0x3fff,
        };
      }
      if (chunkType === "VP8L" && chunkSize >= 5 && content[dataOffset] === 0x2f) {
        const bits1 = content[dataOffset + 1];
        const bits2 = content[dataOffset + 2];
        const bits3 = content[dataOffset + 3];
        const bits4 = content[dataOffset + 4];
        return {
          width: 1 + (((bits2 & 0x3f) << 8) | bits1),
          height: 1 + (((bits4 & 0x0f) << 10) | (bits3 << 2) | ((bits2 & 0xc0) >> 6)),
        };
      }
      offset = dataOffset + chunkSize + (chunkSize % 2);
    }
  }
  return null;
}

function cafeBannerAdImageInput(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "배너 이미지를 첨부해 주세요.");
  const mimeType = String(value.mimeType || "").trim().toLocaleLowerCase("en-US");
  if (!cafeMenuPhotoMimeTypes.has(mimeType)) throw new HttpError(400, "배너 이미지는 JPG, PNG 또는 WebP로 첨부해 주세요.");
  const dataUrl = String(value.dataUrl || "");
  const match = /^data:([^;,]+);base64,((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/.exec(dataUrl);
  if (!match || match[1] !== mimeType) throw new HttpError(400, "배너 이미지를 읽지 못했어요. 다시 첨부해 주세요.");
  const content = Buffer.from(match[2], "base64");
  if (!content.length || content.length > cafeBannerAdMaxBytes || Number(value.size) !== content.length) {
    throw new HttpError(400, "배너 이미지는 5MB 이하로 첨부해 주세요.");
  }
  const validSignature = mimeType === "image/jpeg"
    ? content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff
    : mimeType === "image/png"
      ? content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : content.length >= 12 && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP";
  if (!validSignature) throw new HttpError(400, "사진 파일 형식을 확인해 주세요.");
  const dimensions = imageDimensions(content, mimeType);
  if (!dimensions?.width || !dimensions?.height) throw new HttpError(400, "이미지 크기를 확인할 수 없어요. JPG, PNG 또는 WebP 원본을 첨부해 주세요.");
  if (dimensions.width < cafeBannerAdMinimumWidth
    || dimensions.width > cafeBannerAdMaximumWidth
    || dimensions.height > cafeBannerAdMaximumHeight) {
    throw new HttpError(400, "배너 이미지 가로는 600~12,000px, 세로는 6,000px 이하로 첨부해 주세요.");
  }
  if (dimensions.width < dimensions.height * cafeBannerAdMinimumAspectRatio) {
    throw new HttpError(400, "배너 이미지는 가로가 세로의 2배 이상이어야 해요.");
  }
  return { mimeType, content, ...dimensions };
}

function requiredText(value, label, maxLength = 180) {
  const text = String(value ?? "").trim();
  if (!text || text.length > maxLength) throw new HttpError(400, `${label}을(를) 확인해 주세요.`);
  return text;
}

function optionalText(value, label, maxLength = 500) {
  const text = String(value ?? "").trim();
  if (text.length > maxLength) throw new HttpError(400, `${label}은(는) ${maxLength}자까지 입력할 수 있어요.`);
  return text;
}

function openingHoursJson(value) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" && !Array.isArray(value) && (!value || typeof value !== "object")) {
    throw new HttpError(400, "영업 시간은 문자열, 목록 또는 요일별 객체로 입력해 주세요.");
  }
  const serialized = JSON.stringify(value);
  if (Buffer.byteLength(serialized, "utf8") > openingHoursMaxBytes) {
    throw new HttpError(400, "영업 시간은 5KB 이하로 입력해 주세요.");
  }
  return serialized;
}

function optionalHttpUrl(value, label, maxLength = 1000) {
  const text = optionalText(value, label, maxLength);
  if (!text) return "";
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    throw new HttpError(400, `${label}은(는) http 또는 https 주소여야 해요.`);
  }
  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
    throw new HttpError(400, `${label}은(는) http 또는 https 주소여야 해요.`);
  }
  return parsed.href;
}

function jsonValue(value, fallback = null) {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function mapCustomerPreferences(row) {
  return {
    coffeeTastes: jsonValue(row?.coffee_tastes, []),
    cafeAtmospheres: jsonValue(row?.cafe_atmospheres, []),
    completed: Boolean(row?.completed),
    updatedAt: row?.updated_at || null,
  };
}

function preferenceIds(value, allowedIds, label) {
  if (!Array.isArray(value) || value.length > 3) throw new HttpError(400, `${label}은(는) 최대 3개까지 선택해 주세요.`);
  const selected = [...new Set(value.map((item) => String(item)))];
  if (selected.some((id) => !allowedIds.has(id))) throw new HttpError(400, `${label} 선택을 확인해 주세요.`);
  return selected;
}

function mapCafe(row, extra = {}) {
  return {
    id: String(row.id),
    kakaoPlaceId: String(row.kakao_place_id),
    name: row.place_name,
    category: row.category || "카페",
    address: row.address || "",
    roadAddress: row.road_address || "",
    phone: row.phone || "",
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    tableCount: row.table_count === null || row.table_count === undefined ? null : Number(row.table_count),
    crowdMultiplier: Number(row.crowd_multiplier || 2),
    placeUrl: row.place_url || "",
    description: row.intro || "",
    openingHours: jsonValue(row.opening_hours, ""),
    tags: jsonValue(row.tags, []),
    atmosphereTags: jsonValue(row.atmosphere_tags, []),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...extra,
  };
}

function mapBannerAd(row) {
  const id = String(row.banner_id ?? row.id);
  const banner = {
    id,
    cafeId: String(row.cafe_id ?? row.id),
    cafeName: row.cafe_name || row.place_name || "",
    cafeAddress: row.cafe_address || row.address || "",
    status: row.ad_status || row.status,
    reviewNote: row.review_note || "",
    imageWidth: Number(row.image_width),
    imageHeight: Number(row.image_height),
    imageUrl: "/api/banner-images/" + id,
    requestedAt: row.requested_at || null,
    reviewedAt: row.reviewed_at || null,
  };
  if (row.requester_name !== undefined) {
    banner.requester = {
      id: String(row.requested_by),
      name: row.requester_name,
      email: row.requester_email || "",
    };
  }
  return banner;
}

function mapCustomerReview(row) {
  return {
    id: String(row.id),
    reviewerName: row.display_name || "BEANMAP 회원",
    targetType: row.target_type,
    targetId: String(row.target_id),
    targetName: row.target_name || "",
    rating: Number(row.rating),
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveReviewTarget(targetType, targetId, fallbackName = "") {
  if (!["cafe", "bean", "menu"].includes(targetType)) throw new HttpError(400, "리뷰 종류를 확인해 주세요.");
  const id = requiredText(targetId, "리뷰 대상", 64);
  if (targetType === "cafe") {
    if (!/^\d{1,64}$/.test(id)) throw new HttpError(400, "카페 장소 정보를 확인해 주세요.");
    const [rows] = await pool.execute("SELECT place_name FROM cafes WHERE kakao_place_id = ? LIMIT 1", [id]);
    return { targetType, targetId: id, targetName: rows[0]?.place_name || requiredText(fallbackName, "카페 이름", 180) };
  }

  const targetIdNumber = positiveId(id, targetType === "bean" ? "원두" : "메뉴");
  if (targetType === "bean") {
    const [rows] = await pool.execute(
      "SELECT b.name FROM beans b WHERE b.id = ? AND b.status = 'published' " +
      "AND EXISTS (SELECT 1 FROM cafe_beans cb JOIN cafes c ON c.id = cb.cafe_id " +
      "JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active' " +
      "JOIN users owner ON owner.id = cm.user_id AND owner.status = 'active' " +
      "WHERE cb.bean_id = b.id AND cb.status = 'active' AND c.status = 'published') LIMIT 1",
      [targetIdNumber],
    );
    if (!rows[0]) throw new HttpError(404, "공개된 원두 또는 콜드브루를 찾지 못했어요.");
    return { targetType, targetId: String(targetIdNumber), targetName: rows[0].name };
  }

  const [rows] = await pool.execute(
    "SELECT m.name FROM cafe_menus m JOIN cafes c ON c.id = m.cafe_id " +
    "WHERE m.id = ? AND m.status = 'published' AND c.status = 'published' " +
    "AND EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users owner ON owner.id = cm.user_id AND owner.status = 'active' " +
    "WHERE cm.cafe_id = c.id AND cm.status = 'active') LIMIT 1",
    [targetIdNumber],
  );
  if (!rows[0]) throw new HttpError(404, "공개된 카페 메뉴를 찾지 못했어요.");
  return { targetType, targetId: String(targetIdNumber), targetName: rows[0].name };
}

function mapCafeMenu(row) {
  return {
    id: String(row.id),
    cafeId: String(row.cafe_id),
    name: row.name,
    category: row.category || "",
    description: row.description || "",
    price: row.price_krw === null || row.price_krw === undefined ? null : Number(row.price_krw),
    hasPhoto: Boolean(row.image_mime_type),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cafeMenuInput(body) {
  const rawPrice = body.price === undefined || body.price === "" || body.price === null ? null : Number(body.price);
  if (rawPrice !== null && (!Number.isInteger(rawPrice) || rawPrice < 0 || rawPrice > 100000000)) {
    throw new HttpError(400, "메뉴 가격을 확인해 주세요.");
  }
  return {
    name: requiredText(body.name, "메뉴 이름", 120),
    category: optionalText(body.category, "메뉴 분류", 40),
    description: optionalText(body.description, "메뉴 설명", 1000),
    price: rawPrice,
  };
}

function coordinatePair(value, label) {
  const latitude = value?.latitude;
  const longitude = value?.longitude;
  if (latitude === null || latitude === undefined || latitude === "" || longitude === null || longitude === undefined || longitude === "") {
    throw new HttpError(400, `${label} 위치를 확인해 주세요.`);
  }
  const parsedLatitude = Number(latitude);
  const parsedLongitude = Number(longitude);
  if (!Number.isFinite(parsedLatitude) || parsedLatitude < -90 || parsedLatitude > 90
    || !Number.isFinite(parsedLongitude) || parsedLongitude < -180 || parsedLongitude > 180) {
    throw new HttpError(400, `${label} 위치를 확인해 주세요.`);
  }
  return { latitude: parsedLatitude, longitude: parsedLongitude };
}

function distanceMeters(first, second) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const firstLatitude = radians(first.latitude);
  const secondLatitude = radians(second.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function mapCafeProfileChange(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    description: row.intro || "",
    openingHours: jsonValue(row.opening_hours, ""),
    tags: jsonValue(row.tags, []),
    atmosphereTags: jsonValue(row.atmosphere_tags, []),
    status: row.status,
    reviewNote: row.review_note || "",
    requestedAt: row.requested_at,
    updatedAt: row.updated_at,
  };
}

function mapBean(row, extra = {}) {
  return {
    id: String(row.id),
    name: row.name,
    productType: row.product_type || "beans",
    roaster: row.roaster || "",
    description: row.description || "",
    aroma: row.aroma || "",
    flavor: row.flavor || "",
    notes: row.notes || "",
    origin: row.origin || "",
    process: row.process || "",
    roastProfile: row.roast_profile || "",
    weightGrams: row.weight_grams === null ? null : Number(row.weight_grams),
    volumeMl: row.volume_ml === null || row.volume_ml === undefined ? null : Number(row.volume_ml),
    price: row.price_krw === null ? null : Number(row.price_krw),
    image: row.image_url || "",
    status: row.status,
    updatedAt: row.updated_at,
    ...extra,
  };
}

function mapReservationItem(row) {
  return {
    id: String(row.id),
    productId: row.product_id === null ? null : String(row.product_id),
    productType: row.product_type,
    name: row.product_name,
    packageAmount: row.package_amount === null ? null : Number(row.package_amount),
    packageUnit: row.package_unit || "",
    quantity: Number(row.quantity),
    unitPrice: Number(row.unit_price_krw),
  };
}

async function reservationItemLists(reservationIds) {
  const result = new Map(reservationIds.map((id) => [String(id), []]));
  if (!reservationIds.length) return result;
  const placeholders = reservationIds.map(() => "?").join(",");
  const [rows] = await pool.execute(
    `SELECT * FROM cafe_reservation_items WHERE reservation_id IN (${placeholders}) ORDER BY id`,
    reservationIds,
  );
  for (const row of rows) result.get(String(row.reservation_id))?.push(mapReservationItem(row));
  return result;
}

function mapReservation(row, items = []) {
  return {
    id: String(row.id),
    cafeId: String(row.cafe_id),
    cafeName: row.place_name,
    cafeAddress: row.road_address || row.address || "",
    cafePhone: row.phone || "",
    pickupAt: row.pickup_at,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerNote: row.customer_note || "",
    ownerNote: row.owner_note || "",
    total: Number(row.total_krw),
    status: row.status,
    paymentStatus: row.payment_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  };
}

function mapCafeImage(row, url) {
  return { position: Number(row.image_position), url };
}

async function cafeImageLists(cafeIds) {
  const result = new Map(cafeIds.map((id) => [String(id), []]));
  if (!cafeIds.length) return result;
  const placeholders = cafeIds.map(() => "?").join(",");
  const [rows] = await pool.execute(
    `SELECT cafe_id, image_position FROM cafe_images WHERE cafe_id IN (${placeholders}) ORDER BY cafe_id, image_position`,
    cafeIds,
  );
  for (const row of rows) result.get(String(row.cafe_id))?.push(mapCafeImage(row, `/api/cafe-images/${row.cafe_id}/${row.image_position}`));
  return result;
}

async function profileChangeImageLists(changeIds, audience = "owner") {
  const result = new Map(changeIds.map((id) => [String(id), []]));
  if (!changeIds.length) return result;
  const placeholders = changeIds.map(() => "?").join(",");
  const [rows] = await pool.execute(
    `SELECT profile_change_id, image_position FROM cafe_profile_change_images
     WHERE profile_change_id IN (${placeholders}) ORDER BY profile_change_id, image_position`,
    changeIds,
  );
  for (const row of rows) {
    result.get(String(row.profile_change_id))?.push(mapCafeImage(row,
      `/api/${audience}/profile-images/${row.profile_change_id}/${row.image_position}`));
  }
  return result;
}

function placeInput(value) {
  const place = value || {};
  const latitude = Number(place.latitude);
  const longitude = Number(place.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new HttpError(400, "카카오 장소의 위치를 확인해 주세요.");
  }
  return {
    kakaoPlaceId: requiredText(place.kakaoPlaceId, "카카오 장소 ID", 64),
    name: requiredText(place.name, "카페 이름"),
    category: optionalText(place.category, "카테고리", 180),
    address: optionalText(place.address, "주소", 500),
    roadAddress: optionalText(place.roadAddress, "도로명 주소", 500),
    phone: optionalText(place.phone, "전화번호", 80),
    latitude,
    longitude,
    placeUrl: optionalHttpUrl(place.placeUrl, "카카오 장소 링크", 1000),
  };
}

async function insertOwnerClaim(connection, userId, place) {
  const [cafes] = await connection.execute(
    "SELECT * FROM cafes WHERE kakao_place_id = ? FOR UPDATE",
    [place.kakaoPlaceId],
  );
  let cafe = cafes[0];
  if (!cafe) {
    const [created] = await connection.execute(
      `INSERT INTO cafes
       (kakao_place_id, place_name, category, address, road_address, phone, latitude, longitude, place_url, intro, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'pending')`,
      [place.kakaoPlaceId, place.name, place.category, place.address, place.roadAddress, place.phone, place.latitude, place.longitude, place.placeUrl],
    );
    const [rows] = await connection.execute("SELECT * FROM cafes WHERE id = ?", [created.insertId]);
    cafe = rows[0];
  }
  const [memberships] = await connection.execute(
    "SELECT id, status FROM cafe_memberships WHERE cafe_id = ? AND user_id = ? FOR UPDATE",
    [cafe.id, userId],
  );
  if (memberships[0]?.status === "active") throw new HttpError(409, "이미 관리 권한이 있는 카페예요.");
  if (memberships[0]?.status === "pending") throw new HttpError(409, "이미 관리자 확인을 기다리는 카페예요.");
  if (memberships[0]) {
    await connection.execute(
      `UPDATE cafe_memberships SET status = 'pending', review_note = '', reviewed_by = NULL, reviewed_at = NULL,
       requested_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [memberships[0].id],
    );
  } else {
    await connection.execute(
      "INSERT INTO cafe_memberships (cafe_id, user_id, role, status) VALUES (?, ?, 'owner', 'pending')",
      [cafe.id, userId],
    );
  }
  return cafe;
}

async function requireOwnerMembership(userId, cafeId) {
  const [rows] = await pool.execute(
    `SELECT cm.status AS membership_status, cm.role AS membership_role, c.status AS cafe_status
     FROM cafe_memberships cm JOIN cafes c ON c.id = cm.cafe_id
     WHERE cm.cafe_id = ? AND cm.user_id = ? LIMIT 1`,
    [cafeId, userId],
  );
  if (!rows[0] || rows[0].membership_status !== "active") throw new HttpError(403, "관리자 승인 후 카페를 관리할 수 있어요.");
  return rows[0];
}

function positiveId(value, label = "항목") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, `${label} ID를 확인해 주세요.`);
  return id;
}

function beanInput(body, { allowStatus = true } = {}) {
  const weight = body.weightGrams === undefined || body.weightGrams === "" || body.weightGrams === null ? null : Number(body.weightGrams);
  const volume = body.volumeMl === undefined || body.volumeMl === "" || body.volumeMl === null ? null : Number(body.volumeMl);
  const price = body.price === undefined || body.price === "" || body.price === null ? null : Number(body.price);
  if (weight !== null && (!Number.isInteger(weight) || weight < 1 || weight > 50000)) throw new HttpError(400, "원두 중량을 확인해 주세요.");
  if (volume !== null && (!Number.isInteger(volume) || volume < 1 || volume > 50000)) throw new HttpError(400, "콜드브루 용량을 확인해 주세요.");
  if (price !== null && (!Number.isInteger(price) || price < 0 || price > 100000000)) throw new HttpError(400, "원두 가격을 확인해 주세요.");
  const image = optionalText(body.image, "상품 이미지 링크", 1000);
  if (image && !/^https?:\/\//i.test(image)) throw new HttpError(400, "이미지 링크는 http 또는 https 주소여야 해요.");
  const productType = body.productType === undefined ? "beans" : String(body.productType);
  if (!["beans", "cold_brew"].includes(productType)) throw new HttpError(400, "상품 종류를 확인해 주세요.");
  if (productType === "cold_brew" && volume === null) throw new HttpError(400, "콜드브루 원액 용량을 입력해 주세요.");
  const result = {
    name: requiredText(body.name, "원두 이름"),
    productType,
    roaster: optionalText(body.roaster, "로스터리", 180),
    description: optionalText(body.description, "상품 설명", 3000),
    aroma: optionalText(body.aroma, "향", 500),
    flavor: optionalText(body.flavor, "향미", 500),
    notes: optionalText(body.notes, "맛 노트", 1500),
    origin: optionalText(body.origin, "산지", 180),
    process: optionalText(body.process, "가공 방식", 120),
    roastProfile: optionalText(body.roastProfile, "로스팅 정도", 120),
    weightGrams: productType === "beans" ? weight : null,
    volumeMl: productType === "cold_brew" ? volume : null,
    price,
    image,
  };
  if (allowStatus && body.status !== undefined) {
    if (!["draft", "published", "archived"].includes(body.status)) throw new HttpError(400, "원두 공개 상태를 확인해 주세요.");
    result.status = body.status;
  }
  return result;
}

async function cafeBeans(cafeIds, { publicOnly = false, ownerUserId = null, includeInactive = false } = {}) {
  const result = new Map(cafeIds.map((id) => [String(id), []]));
  if (!cafeIds.length) return result;
  const placeholders = cafeIds.map(() => "?").join(",");
  const visibility = publicOnly
    ? `AND cb.status = 'active' AND b.status = 'published' AND c.status = 'published' AND u.status = 'active'
       AND EXISTS (SELECT 1 FROM cafe_memberships public_membership
         JOIN users public_owner ON public_owner.id = public_membership.user_id AND public_owner.status = 'active'
         WHERE public_membership.cafe_id = cb.cafe_id AND public_membership.status = 'active')`
    : "";
  const linkState = publicOnly ? "" : includeInactive ? "" : "AND cb.status IN ('active', 'pending')";
  const ownership = ownerUserId === null ? "" : "AND b.owner_user_id = ?";
  const [rows] = await pool.execute(
    `SELECT cb.cafe_id, cb.status AS link_status, b.*, u.status AS owner_status
     FROM cafe_beans cb JOIN cafes c ON c.id = cb.cafe_id
     JOIN beans b ON b.id = cb.bean_id JOIN users u ON u.id = b.owner_user_id
     WHERE cb.cafe_id IN (${placeholders}) ${linkState} ${visibility} ${ownership}
     ORDER BY b.name`,
    ownerUserId === null ? cafeIds : [...cafeIds, ownerUserId],
  );
  for (const row of rows) {
    result.get(String(row.cafe_id))?.push(mapBean(row, { linkStatus: row.link_status }));
  }
  return result;
}

async function cafeMenus(cafeIds, { publicOnly = false, includeInactive = false } = {}) {
  const result = new Map(cafeIds.map((id) => [String(id), []]));
  if (!cafeIds.length) return result;
  const placeholders = cafeIds.map(() => "?").join(",");
  const cafeJoin = publicOnly ? "JOIN cafes c ON c.id = cm.cafe_id" : "";
  const visibility = publicOnly ? "AND cm.status = 'published' AND c.status = 'published'" : includeInactive ? "" : "AND cm.status <> 'inactive'";
  const [rows] = await pool.execute(
    `SELECT cm.* FROM cafe_menus cm ${cafeJoin}
     WHERE cm.cafe_id IN (${placeholders}) ${visibility}
     ORDER BY CASE cm.status WHEN 'published' THEN 0 WHEN 'hidden' THEN 1 ELSE 2 END,
       cm.category, cm.sort_order, cm.name`,
    cafeIds,
  );
  for (const row of rows) result.get(String(row.cafe_id))?.push(mapCafeMenu(row));
  return result;
}

async function publicCafeRows(placeIds) {
  if (!placeIds.length) return [];
  const placeholders = placeIds.map(() => "?").join(",");
  const [rows] = await pool.execute(
    `SELECT DISTINCT c.* FROM cafes c
     JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
     JOIN users u ON u.id = cm.user_id AND u.status = 'active'
     WHERE c.status = 'published' AND c.kakao_place_id IN (${placeholders})`,
    placeIds,
  );
  const beans = await cafeBeans(rows.map((row) => row.id), { publicOnly: true });
  const menus = await cafeMenus(rows.map((row) => row.id), { publicOnly: true });
  const images = await cafeImageLists(rows.map((row) => row.id));
  return rows.map((row) => mapCafe(row, {
    beans: beans.get(String(row.id)) || [],
    menus: menus.get(String(row.id)) || [],
    images: images.get(String(row.id)) || [],
  }));
}

async function crowdSummaries(placeIds) {
  if (!placeIds.length) return {};
  const now = Date.now();
  pruneCrowdPresence(now);
  const presenceByCafe = new Map();
  for (const presence of crowdPresence.values()) {
    if (!presence.placeId) continue;
    const current = presenceByCafe.get(presence.placeId) || { count: 0, updatedAt: 0 };
    current.count += 1;
    current.updatedAt = Math.max(current.updatedAt, presence.updatedAt);
    presenceByCafe.set(presence.placeId, current);
  }
  const placeholders = placeIds.map(() => "?").join(",");
  const [settingsRows] = await pool.execute(
    `SELECT kakao_place_id, table_count, crowd_multiplier FROM cafes WHERE kakao_place_id IN (${placeholders})`,
    placeIds,
  );
  const settings = new Map(settingsRows.map((row) => [String(row.kakao_place_id), {
    tableCount: row.table_count === null ? null : Number(row.table_count),
    crowdMultiplier: Number(row.crowd_multiplier || 2),
  }]));
  const [rows] = await pool.execute(
    `SELECT kakao_place_id, crowd_level, COUNT(*) AS level_count, MAX(created_at) AS newest_at
     FROM crowd_reports
     WHERE kakao_place_id IN (${placeholders})
       AND location_verified_at IS NOT NULL
       AND created_at >= UTC_TIMESTAMP() - INTERVAL 30 MINUTE
     GROUP BY kakao_place_id, crowd_level`,
    placeIds,
  );
  const grouped = new Map();
  for (const row of rows) {
    const placeId = String(row.kakao_place_id);
    const items = grouped.get(placeId) || [];
    items.push({
      level: row.crowd_level,
      count: Number(row.level_count || 0),
      newestAt: row.newest_at,
    });
    grouped.set(placeId, items);
  }

  return Object.fromEntries(placeIds.map((placeId) => {
    const items = grouped.get(String(placeId)) || [];
    const reportCount = items.reduce((sum, item) => sum + item.count, 0);
    const latest = items.reduce((current, item) => (
      !current || new Date(item.newestAt) > new Date(current.newestAt) ? item : current
    ), null);
    const leading = [...items].sort((a, b) => b.count - a.count || new Date(b.newestAt) - new Date(a.newestAt))[0];
    const cafeSettings = settings.get(String(placeId)) || { tableCount: null, crowdMultiplier: null };
    const busyThreshold = cafeSettings.tableCount === null ? null : cafeSettings.tableCount * cafeSettings.crowdMultiplier;
    const thresholdReached = busyThreshold !== null && reportCount >= busyThreshold && reportCount > 0;
    const presence = cafeSettings.tableCount !== null && cafeSettings.tableCount > 0
      ? presenceByCafe.get(String(placeId)) || { count: 0, updatedAt: 0 }
      : { count: 0, updatedAt: 0 };
    const presenceThresholdReached = busyThreshold !== null && presence.count >= busyThreshold && presence.count > 0;
    const presenceLevel = presenceThresholdReached
      ? "busy"
      : presence.count >= 3 ? "moderate" : null;
    const reportLevel = thresholdReached ? "busy" : leading?.level || null;
    return [String(placeId), {
      level: thresholdReached || presenceThresholdReached ? "busy" : reportCount > 0 ? reportLevel : presenceLevel,
      reportCount,
      updatedAt: latest?.newestAt || null,
      presenceCount: presence.count,
      presenceUpdatedAt: presence.updatedAt ? new Date(presence.updatedAt).toISOString() : null,
      presenceThresholdReached,
      source: presenceThresholdReached && !thresholdReached ? "presence" : reportCount > 0 ? "reports" : presence.count > 0 ? "presence" : null,
      tableCount: cafeSettings.tableCount,
      crowdMultiplier: cafeSettings.crowdMultiplier,
      busyThreshold,
      thresholdReached,
    }];
  }));
}

async function publicCafeById(cafeId) {
  const [rows] = await pool.execute(
    `SELECT DISTINCT c.* FROM cafes c
     JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
     JOIN users u ON u.id = cm.user_id AND u.status = 'active'
     WHERE c.id = ? AND c.status = 'published' LIMIT 1`,
    [cafeId],
  );
  if (!rows[0]) throw new HttpError(404, "공개된 카페 정보를 찾지 못했어요.");
  const beans = await cafeBeans([rows[0].id], { publicOnly: true });
  const menus = await cafeMenus([rows[0].id], { publicOnly: true });
  const images = await cafeImageLists([rows[0].id]);
  return mapCafe(rows[0], {
    beans: beans.get(String(rows[0].id)) || [],
    menus: menus.get(String(rows[0].id)) || [],
    images: images.get(String(rows[0].id)) || [],
  });
}

async function publicBeanById(beanId) {
  const [rows] = await pool.execute(
    `SELECT DISTINCT b.* FROM beans b JOIN cafe_beans cb ON cb.bean_id = b.id AND cb.status = 'active'
     JOIN cafes c ON c.id = cb.cafe_id AND c.status = 'published'
     JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
     JOIN users u ON u.id = cm.user_id AND u.status = 'active'
     WHERE b.id = ? AND b.status = 'published' LIMIT 1`,
    [beanId],
  );
  if (!rows[0]) throw new HttpError(404, "공개된 원두 정보를 찾지 못했어요.");
  const [cafes] = await pool.execute(
    `SELECT DISTINCT c.* FROM cafes c JOIN cafe_beans cb ON cb.cafe_id = c.id AND cb.status = 'active'
     JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
     JOIN users u ON u.id = cm.user_id AND u.status = 'active'
     WHERE cb.bean_id = ? AND c.status = 'published' ORDER BY c.place_name`,
    [beanId],
  );
  const menus = await cafeMenus(cafes.map((cafe) => cafe.id), { publicOnly: true });
  const images = await cafeImageLists(cafes.map((cafe) => cafe.id));
  return {
    ...mapBean(rows[0]),
    cafes: cafes.map((cafe) => mapCafe(cafe, {
      menus: menus.get(String(cafe.id)) || [],
      images: images.get(String(cafe.id)) || [],
    })),
  };
}

async function registerUser({ email, password, name, role = "customer" }, connection = pool) {
  const normalizedEmail = normalizeEmail(email);
  const displayName = requiredText(name, "이름", 120);
  if (typeof password !== "string") {
    throw new HttpError(400, "비밀번호를 확인해 주세요.");
  }
  if (role === "owner") {
    if (password.length < 8 || password.length > 12) {
      throw new HttpError(400, "비밀번호는 8~12자로 입력해 주세요.");
    }
    if (!/[\p{P}\p{S}]/u.test(password)) {
      throw new HttpError(400, "특수문자를 1개 이상 포함해 주세요.");
    }
  } else if (role === "customer") {
    if (password.length < 8 || password.length > 12) {
      throw new HttpError(400, "비밀번호는 8~12자로 입력해 주세요.");
    }
    if (!/[A-Za-z]/.test(password)) {
      throw new HttpError(400, "영문을 1개 이상 포함해 주세요.");
    }
    if (!/[0-9]/.test(password)) {
      throw new HttpError(400, "숫자를 1개 이상 포함해 주세요.");
    }
    if (!/[\p{P}\p{S}]/u.test(password)) {
      throw new HttpError(400, "특수문자를 1개 이상 포함해 주세요.");
    }
  } else if (password.length < 12 || password.length > 200) {
    throw new HttpError(400, "비밀번호는 12자 이상 입력해 주세요.");
  }
  const passwordHash = await passwordDigest(password);
  try {
    const [result] = await connection.execute(
      "INSERT INTO users (email, password_hash, display_name, role, status) VALUES (?, ?, ?, ?, 'active')",
      [normalizedEmail, passwordHash, displayName, role],
    );
    const [rows] = await connection.execute(
      "SELECT id, email, display_name, role, status, created_at FROM users WHERE id = ?",
      [result.insertId],
    );
    return rows[0];
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "이미 가입된 이메일 주소예요.");
    throw error;
  }
}

async function ownerCafeDetails(cafeId, userId) {
  const access = await requireOwnerMembership(userId, cafeId);
  const [rows] = await pool.execute("SELECT * FROM cafes WHERE id = ? LIMIT 1", [cafeId]);
  if (!rows[0]) throw new HttpError(404, "카페 정보를 찾지 못했어요.");
  const [profileChanges] = await pool.execute(
    "SELECT * FROM cafe_profile_changes WHERE cafe_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1",
    [cafeId],
  );
  const beans = await cafeBeans([cafeId], { ownerUserId: userId });
  const menus = await cafeMenus([cafeId]);
  const images = await cafeImageLists([cafeId]);
  const pendingImages = await profileChangeImageLists(profileChanges.map((change) => change.id));
  const pendingProfileChange = mapCafeProfileChange(profileChanges[0]);
  if (pendingProfileChange) pendingProfileChange.images = pendingImages.get(String(profileChanges[0].id)) || [];
  return mapCafe(rows[0], {
    membershipStatus: access.membership_status,
    membershipRole: access.membership_role,
    images: images.get(String(cafeId)) || [],
    pendingProfileChange,
    beans: beans.get(String(cafeId)) || [],
    menus: menus.get(String(cafeId)) || [],
  });
}

async function requireOwnerBeanAccess(userId, beanId) {
  const [owned] = await pool.execute(
    "SELECT id FROM beans WHERE id = ? AND owner_user_id = ? LIMIT 1",
    [beanId, userId],
  );
  if (!owned[0]) throw new HttpError(404, "수정할 원두를 찾지 못했어요.");
  const [access] = await pool.execute(
    `SELECT 1 FROM cafe_beans cb JOIN cafe_memberships cm ON cm.cafe_id = cb.cafe_id
     WHERE cb.bean_id = ? AND cm.user_id = ? AND cm.status = 'active' LIMIT 1`,
    [beanId, userId],
  );
  if (!access[0]) throw new HttpError(403, "관리자 승인된 카페와 연결된 원두만 관리할 수 있어요.");
}

async function adminCafeRows(url) {
  const filters = [];
  const values = [];
  const search = optionalText(url.searchParams.get("search"), "검색어", 120);
  const status = url.searchParams.get("status");
  if (search) {
    filters.push(`(c.place_name LIKE ? OR c.address LIKE ? OR c.kakao_place_id = ? OR EXISTS (
      SELECT 1 FROM cafe_memberships search_membership
      JOIN users search_user ON search_user.id = search_membership.user_id
      WHERE search_membership.cafe_id = c.id AND search_user.email LIKE ?
    ))`);
    values.push(`%${search}%`, `%${search}%`, search, `%${search}%`);
  }
  if (["pending", "published", "hidden"].includes(status)) {
    filters.push("c.status = ?");
    values.push(status);
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await pool.execute(
    `SELECT c.*, u.id AS owner_user_id, u.display_name AS owner_name, u.email AS owner_email,
     cm.status AS membership_status,
     (SELECT COUNT(*) FROM cafe_beans cb WHERE cb.cafe_id = c.id AND cb.status = 'active') AS bean_count
     FROM cafes c
     LEFT JOIN cafe_memberships cm ON cm.id = (
       SELECT selected_membership.id FROM cafe_memberships selected_membership
       WHERE selected_membership.cafe_id = c.id
       ORDER BY CASE selected_membership.status WHEN 'active' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
         selected_membership.requested_at DESC, selected_membership.id DESC
       LIMIT 1
     )
     LEFT JOIN users u ON u.id = cm.user_id
     ${where} ORDER BY c.updated_at DESC LIMIT 200`,
    values,
  );
  return rows.map((row) => mapCafe(row, {
    owner: row.owner_user_id ? { id: String(row.owner_user_id), name: row.owner_name, email: row.owner_email } : null,
    membershipStatus: row.membership_status || "unclaimed",
    beanCount: Number(row.bean_count || 0),
  }));
}

async function handleApi(req, res) {
  setCors(req, res);
  if (req.method === "OPTIONS") return empty(res, 204, { "Access-Control-Max-Age": "600" });

  const requestTarget = req.url || "/";
  if (!requestTarget.startsWith("/") || requestTarget.startsWith("//")) {
    throw new HttpError(400, "요청 주소를 확인해 주세요.");
  }
  let url;
  try {
    url = new URL(requestTarget, "http://localhost");
  } catch {
    throw new HttpError(400, "요청 주소를 확인해 주세요.");
  }
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/api/health" && req.method === "GET") {
    await pool.query("SELECT 1");
    return json(res, 200, { status: "ok" });
  }

  if (path === "/api/auth/me" && req.method === "GET") {
    const user = await sessionUser(req);
    return json(res, 200, { user: user ? publicUser(user) : null });
  }

  if (path === "/api/auth/login" && req.method === "POST") {
    const body = await requestBody(req);
    const isAdminLogin = body.loginId !== undefined;
    const loginKey = isAdminLogin ? normalizeAdminId(body.loginId) : normalizeEmail(body.email);
    loginRateLimit(req, loginKey, isAdminLogin);
    const [rows] = isAdminLogin
      ? await pool.execute(
        "SELECT id, email, display_name, role, status, password_hash, created_at FROM users WHERE login_id = ? AND role = 'admin' LIMIT 1",
        [loginKey],
      )
      : await pool.execute(
        "SELECT id, email, display_name, role, status, password_hash, created_at FROM users WHERE email = ? AND role <> 'admin' LIMIT 1",
        [loginKey],
      );
    const user = rows[0];
    if (!user || !await passwordMatches(String(body.password || ""), user.password_hash)) {
      throw new HttpError(401, isAdminLogin ? "아이디 또는 비밀번호를 확인해 주세요." : "이메일 또는 비밀번호를 확인해 주세요.");
    }
    if (user.status !== "active") throw new HttpError(403, "현재 사용할 수 없는 계정이에요. 관리자에게 문의해 주세요.");
    await createSession(user.id, res);
    clearLoginIdentityLimit(req, loginKey, isAdminLogin);
    return json(res, 200, { user: publicUser(user) });
  }

  if (path === "/api/auth/logout" && req.method === "POST") {
    const token = cookies(req)[cookieName];
    if (token) await pool.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [hashToken(token)]);
    clearSessionCookie(res);
    return json(res, 200, { ok: true });
  }

  if (path === "/api/auth/register" && req.method === "POST") {
    registrationIpRateLimit(req);
    const body = await requestBody(req);
    const email = normalizeEmail(body.email);
    registrationIdentityRateLimit("customer", email);
    const user = await registerUser({ email, password: body.password, name: body.name, role: "customer" });
    await createSession(user.id, res);
    return json(res, 201, { user: publicUser(user) });
  }

  if (path === "/api/auth/register-owner" && req.method === "POST") {
    registrationIpRateLimit(req);
    const body = await requestBody(req, 8 * 1024 * 1024);
    const email = normalizeEmail(body.email);
    registrationIdentityRateLimit("owner", email);
    const place = placeInput(body.place);
    const businessDocument = ownerBusinessDocumentInput(body.businessDocument);
    const connection = await pool.getConnection();
    let user;
    let cafe;
    try {
      await connection.beginTransaction();
      user = await registerUser({ email, password: body.password, name: body.name, role: "owner" }, connection);
      if (businessDocument) {
        await connection.execute(
          `INSERT INTO owner_business_documents (user_id, file_name, mime_type, file_size, file_content)
           VALUES (?, ?, ?, ?, ?)`,
          [user.id, businessDocument.fileName, businessDocument.mimeType, businessDocument.content.length, businessDocument.content],
        );
      }
      cafe = await insertOwnerClaim(connection, user.id, place);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    await createSession(user.id, res);
    return json(res, 201, { user: publicUser(user), cafe: mapCafe(cafe), membershipStatus: "pending" });
  }

  if (path === "/api/cafes/by-place" && req.method === "GET") {
    const ids = [...new Set((url.searchParams.get("placeIds") || "").split(",").filter(Boolean))];
    if (ids.length > 50 || ids.some((id) => !/^\d{1,64}$/.test(id))) throw new HttpError(400, "카카오 장소 목록을 확인해 주세요.");
    return json(res, 200, { cafes: await publicCafeRows(ids) });
  }

  if (path === "/api/places/search" && req.method === "GET") {
    const apiKey = String(process.env.KAKAO_REST_API_KEY || "").trim();
    if (!apiKey) throw new HttpError(503, "카카오 장소 검색을 설정한 뒤 이용할 수 있어요.");
    recordAuthRateLimit(
      `place-search:ip:${clientAddress(req)}`,
      60,
      60_000,
      "검색 요청이 많아요. 잠시 후 다시 시도해 주세요.",
    );
    const query = requiredText(url.searchParams.get("query"), "검색어", 100);
    const requestedPage = Number(url.searchParams.get("page") || 1);
    if (!Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > 45) {
      throw new HttpError(400, "검색 페이지를 확인해 주세요.");
    }
    const params = new URLSearchParams({ query, category_group_code: "CE7", page: String(requestedPage), size: "15" });
    const hasX = url.searchParams.has("x");
    const hasY = url.searchParams.has("y");
    if (hasX !== hasY) throw new HttpError(400, "카페 검색 위치를 확인해 주세요.");
    if (hasX) {
      const location = coordinatePair({ longitude: url.searchParams.get("x"), latitude: url.searchParams.get("y") }, "검색");
      params.set("x", String(location.longitude));
      params.set("y", String(location.latitude));
      params.set("sort", "distance");
    }
    let kakaoResponse;
    try {
      kakaoResponse = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
        headers: { Authorization: `KakaoAK ${apiKey}` },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new HttpError(502, "카카오 장소 검색에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
    if (kakaoResponse.status === 429) throw new HttpError(429, "카카오 장소 검색 요청이 많아요. 잠시 후 다시 시도해 주세요.");
    if (!kakaoResponse.ok) throw new HttpError(502, "카카오 장소 검색 설정을 확인해 주세요.");
    const results = await kakaoResponse.json();
    return json(res, 200, { meta: results.meta || {}, documents: results.documents || [] });
  }

  if (path === "/api/crowd/status" && req.method === "GET") {
    const ids = [...new Set((url.searchParams.get("placeIds") || "").split(",").filter(Boolean))];
    if (ids.length > 50 || ids.some((id) => !/^\d{1,64}$/.test(id))) throw new HttpError(400, "카페 목록을 확인해 주세요.");
    return json(res, 200, { crowds: await crowdSummaries(ids) });
  }

  if (path === "/api/crowd/presence" && req.method === "POST") {
    const body = await requestBody(req, 4_096);
    crowdPresenceRateLimit(req);
    const user = requireRole(await sessionUser(req), "customer");
    crowdPresenceRateLimit(req, user.id, false);
    const visitorId = String(user.id);
    const now = Date.now();
    pruneCrowdPresence(now);
    const existing = crowdPresence.get(visitorId);
    if (body.placeId === null) {
      removeCrowdPresence(visitorId);
      return json(res, 200, { ok: true });
    }

    const placeId = String(body.placeId || "").trim();
    const accuracy = Number(body.location?.accuracy);
    if (!/^\d{1,64}$/.test(placeId)) throw new HttpError(400, "카페 위치 신호를 확인해 주세요.");
    if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > crowdLocationAccuracyMeters) {
      throw new HttpError(400, "위치 정확도를 확인해 주세요.");
    }
    const currentLocation = coordinatePair(body.location, "현재 위치");
    const [cafeRows] = await pool.execute(
      "SELECT c.latitude, c.longitude, c.table_count FROM cafes c " +
      "WHERE c.kakao_place_id = ? AND c.status = 'published' AND c.table_count > 0 " +
      "AND EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id AND u.status = 'active' " +
      "WHERE cm.cafe_id = c.id AND cm.status = 'active') LIMIT 1",
      [placeId],
    );
    if (!cafeRows[0] || cafeRows[0].table_count === null || Number(cafeRows[0].table_count) < 1) {
      removeCrowdPresence(visitorId);
      return json(res, 200, { ok: true });
    }
    const cafeLocation = coordinatePair(cafeRows[0], "카페");
    if (distanceMeters(currentLocation, cafeLocation) + accuracy > crowdReportRadiusMeters) {
      throw new HttpError(400, "카페에서 100m 안에 있을 때만 위치 신호를 보낼 수 있어요.");
    }
    if (existing?.placeId === placeId && now - existing.updatedAt < 10_000) {
      return json(res, 200, { ok: true });
    }
    if (!existing && crowdPresence.size >= crowdPresenceLimit) {
      return json(res, 200, { ok: true, accepted: false });
    }
    storeCrowdPresence(visitorId, placeId, now);
    return json(res, 200, { ok: true });
  }

  if (path === "/api/cafes" && req.method === "GET") {
    const search = optionalText(url.searchParams.get("search"), "검색어", 120);
    const values = (search || "").split(/\s+/).filter((term) => term && !/^(카페|cafe|café)$/iu.test(term));
    const filter = values.map(() => "AND LOCATE(LOWER(?), LOWER(CONCAT_WS(' ', c.place_name, c.address, c.road_address, c.category, c.intro, c.tags, c.atmosphere_tags))) > 0").join(" ");
    const [rows] = await pool.execute(
      `SELECT DISTINCT c.* FROM cafes c JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
       JOIN users u ON u.id = cm.user_id AND u.status = 'active'
       WHERE c.status = 'published' ${filter} ORDER BY c.updated_at DESC LIMIT 100`,
      values,
    );
    const beans = await cafeBeans(rows.map((row) => row.id), { publicOnly: true });
    const menus = await cafeMenus(rows.map((row) => row.id), { publicOnly: true });
    const images = await cafeImageLists(rows.map((row) => row.id));
    return json(res, 200, { cafes: rows.map((row) => mapCafe(row, {
      beans: beans.get(String(row.id)) || [],
      menus: menus.get(String(row.id)) || [],
      images: images.get(String(row.id)) || [],
    })) });
  }

  if (path === "/api/banners" && req.method === "GET") {
    const [rows] = await pool.execute(
      "SELECT c.*, a.id AS banner_id, a.cafe_id AS banner_cafe_id, a.status AS ad_status, a.image_width, a.image_height, a.requested_at, a.reviewed_at " +
      "FROM cafe_banner_ads a JOIN cafes c ON c.id = a.cafe_id " +
      "WHERE a.status = 'approved' AND c.status = 'published' " +
      "AND EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id AND u.status = 'active' WHERE cm.cafe_id = c.id AND cm.status = 'active') " +
      "AND NOT EXISTS (SELECT 1 FROM cafe_banner_ads newer WHERE newer.cafe_id = a.cafe_id AND newer.status = 'approved' AND newer.id > a.id) " +
      "ORDER BY a.reviewed_at DESC, a.id DESC LIMIT 12",
    );
    const cafeIds = rows.map((row) => row.id);
    const beans = await cafeBeans(cafeIds, { publicOnly: true });
    const menus = await cafeMenus(cafeIds, { publicOnly: true });
    const images = await cafeImageLists(cafeIds);
    return json(res, 200, { banners: rows.map((row) => ({
      ...mapBannerAd(row),
      cafe: mapCafe(row, {
        beans: beans.get(String(row.id)) || [],
        menus: menus.get(String(row.id)) || [],
        images: images.get(String(row.id)) || [],
      }),
    })) });
  }

  const publicCafeMatch = path.match(/^\/api\/cafes\/(\d+)$/);
  if (publicCafeMatch && req.method === "GET") {
    return json(res, 200, { cafe: await publicCafeById(positiveId(publicCafeMatch[1], "카페")) });
  }

  if (path === "/api/beans" && req.method === "GET") {
    const search = optionalText(url.searchParams.get("search"), "검색어", 120);
    const values = [];
    const filter = search ? "AND (b.name LIKE ? OR b.roaster LIKE ? OR b.notes LIKE ? OR b.description LIKE ? OR b.aroma LIKE ? OR b.flavor LIKE ? OR b.origin LIKE ?)" : "";
    if (search) values.push(...Array.from({ length: 7 }, () => `%${search}%`));
    const [beans] = await pool.execute(
      `SELECT DISTINCT b.* FROM beans b JOIN cafe_beans cb ON cb.bean_id = b.id AND cb.status = 'active'
       JOIN cafes c ON c.id = cb.cafe_id AND c.status = 'published'
       JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
       JOIN users u ON u.id = cm.user_id AND u.status = 'active'
       WHERE b.status = 'published' ${filter} ORDER BY b.updated_at DESC LIMIT 100`,
      values,
    );
    const cafeByBean = new Map(beans.map((bean) => [String(bean.id), []]));
    if (beans.length) {
      const beanIds = beans.map((bean) => bean.id);
      const placeholders = beanIds.map(() => "?").join(",");
      const [relatedCafes] = await pool.execute(
        `SELECT DISTINCT cb.bean_id AS linked_bean_id, c.* FROM cafes c
         JOIN cafe_beans cb ON cb.cafe_id = c.id AND cb.status = 'active'
         JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.status = 'active'
         JOIN users u ON u.id = cm.user_id AND u.status = 'active'
         WHERE cb.bean_id IN (${placeholders}) AND c.status = 'published'
         ORDER BY c.place_name`,
        beanIds,
      );
      for (const row of relatedCafes) {
        const { linked_bean_id: beanId, ...cafe } = row;
        cafeByBean.get(String(beanId))?.push(cafe);
      }
    }
    const cafeIds = [...new Set([...cafeByBean.values()].flat().map((cafe) => cafe.id))];
    const menus = await cafeMenus(cafeIds, { publicOnly: true });
    const images = await cafeImageLists(cafeIds);
    return json(res, 200, { beans: beans.map((bean) => ({
      ...mapBean(bean),
      cafes: cafeByBean.get(String(bean.id)).map((cafe) => mapCafe(cafe, {
        menus: menus.get(String(cafe.id)) || [],
        images: images.get(String(cafe.id)) || [],
      })),
    })) });
  }

  const publicBeanMatch = path.match(/^\/api\/beans\/(\d+)$/);
  if (publicBeanMatch && req.method === "GET") {
    return json(res, 200, { bean: await publicBeanById(positiveId(publicBeanMatch[1], "원두")) });
  }

  const user = await sessionUser(req);

  const bannerImageMatch = path.match(/^\/api\/banner-images\/(\d+)$/);
  if (bannerImageMatch && req.method === "GET") {
    const bannerId = positiveId(bannerImageMatch[1], "배너 광고");
    const [rows] = await pool.execute(
      "SELECT ad.cafe_id, ad.status, ad.image_mime_type, ad.image_content, c.status AS cafe_status, " +
      "EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id AND u.status = 'active' " +
      "WHERE cm.cafe_id = c.id AND cm.status = 'active') AS has_active_owner " +
      "FROM cafe_banner_ads ad JOIN cafes c ON c.id = ad.cafe_id WHERE ad.id = ? LIMIT 1",
      [bannerId],
    );
    const image = rows[0];
    if (!image?.image_content) throw new HttpError(404, "배너 이미지를 찾지 못했어요.");
    const isPublic = image.status === "approved" && image.cafe_status === "published" && Boolean(image.has_active_owner);
    if (!isPublic) {
      if (user?.role === "admin") {
        requireRole(user, "admin");
      } else if (user?.role === "owner") {
        await requireOwnerMembership(user.id, Number(image.cafe_id));
      } else {
        throw new HttpError(404, "배너 이미지를 찾지 못했어요.");
      }
    }
    res.writeHead(200, {
      "Content-Type": image.image_mime_type,
      "Content-Length": image.image_content.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    return res.end(image.image_content);
  }

  if (path === "/api/reviews" && req.method === "GET") {
    const targetType = String(url.searchParams.get("targetType") || "");
    const targetId = String(url.searchParams.get("targetId") || "");
    const target = await resolveReviewTarget(targetType, targetId, url.searchParams.get("targetName") || "");
    const [[summary]] = await pool.execute(
      "SELECT COUNT(*) AS review_count, AVG(r.rating) AS average_rating " +
      "FROM customer_reviews r JOIN users reviewer ON reviewer.id = r.user_id AND reviewer.status = 'active' " +
      "WHERE r.target_type = ? AND r.target_id = ?",
      [target.targetType, target.targetId],
    );
    const [rows] = await pool.execute(
      "SELECT r.*, reviewer.display_name FROM customer_reviews r " +
      "JOIN users reviewer ON reviewer.id = r.user_id AND reviewer.status = 'active' " +
      "WHERE r.target_type = ? AND r.target_id = ? ORDER BY r.updated_at DESC, r.id DESC LIMIT 50",
      [target.targetType, target.targetId],
    );
    let myReview = null;
    if (user?.role === "customer") {
      const [ownRows] = await pool.execute(
        "SELECT r.*, reviewer.display_name FROM customer_reviews r " +
        "JOIN users reviewer ON reviewer.id = r.user_id " +
        "WHERE r.user_id = ? AND r.target_type = ? AND r.target_id = ? LIMIT 1",
        [user.id, target.targetType, target.targetId],
      );
      if (ownRows[0]) myReview = mapCustomerReview(ownRows[0]);
    }
    return json(res, 200, {
      target,
      summary: {
        count: Number(summary.review_count || 0),
        average: summary.average_rating === null ? 0 : Number(Number(summary.average_rating).toFixed(1)),
      },
      reviews: rows.map((row) => mapCustomerReview(row)),
      myReview,
    });
  }

  if (path === "/api/reviews" && req.method === "POST") {
    requireRole(user, "customer");
    const body = await requestBody(req, 16 * 1024);
    const target = await resolveReviewTarget(
      String(body.targetType || ""),
      String(body.targetId || ""),
      String(body.targetName || ""),
    );
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, "별점은 1~5점으로 선택해 주세요.");
    const content = requiredText(body.content, "리뷰 내용", 1000);
    if (content.length < 5) throw new HttpError(400, "리뷰는 5자 이상 적어 주세요.");
    await pool.execute(
      "INSERT INTO customer_reviews (user_id, target_type, target_id, target_name, rating, content) VALUES (?, ?, ?, ?, ?, ?) " +
      "ON DUPLICATE KEY UPDATE target_name = VALUES(target_name), rating = VALUES(rating), content = VALUES(content)",
      [user.id, target.targetType, target.targetId, target.targetName, rating, content],
    );
    const [rows] = await pool.execute(
      "SELECT r.*, reviewer.display_name FROM customer_reviews r " +
      "JOIN users reviewer ON reviewer.id = r.user_id " +
      "WHERE r.user_id = ? AND r.target_type = ? AND r.target_id = ? LIMIT 1",
      [user.id, target.targetType, target.targetId],
    );
    return json(res, 200, { review: mapCustomerReview(rows[0]) });
  }

  if (path === "/api/my/preferences" && req.method === "GET") {
    requireRole(user, "customer");
    const [rows] = await pool.execute(
      "SELECT coffee_tastes, cafe_atmospheres, completed, updated_at FROM customer_preferences WHERE user_id = ? LIMIT 1",
      [user.id],
    );
    return json(res, 200, { preferences: mapCustomerPreferences(rows[0]) });
  }

  if (path === "/api/my/preferences" && req.method === "PATCH") {
    requireRole(user, "customer");
    const body = await requestBody(req, 8 * 1024);
    if (typeof body.completed !== "boolean") throw new HttpError(400, "취향 설정 상태를 확인해 주세요.");
    const coffeeTastes = preferenceIds(body.coffeeTastes, customerCoffeeTasteIds, "커피 취향");
    const cafeAtmospheres = preferenceIds(body.cafeAtmospheres, customerCafeAtmosphereIds, "카페 분위기");
    await pool.execute(
      `INSERT INTO customer_preferences (user_id, coffee_tastes, cafe_atmospheres, completed)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE coffee_tastes = VALUES(coffee_tastes), cafe_atmospheres = VALUES(cafe_atmospheres),
         completed = VALUES(completed)`,
      [user.id, JSON.stringify(coffeeTastes), JSON.stringify(cafeAtmospheres), body.completed],
    );
    const [rows] = await pool.execute(
      "SELECT coffee_tastes, cafe_atmospheres, completed, updated_at FROM customer_preferences WHERE user_id = ? LIMIT 1",
      [user.id],
    );
    return json(res, 200, { preferences: mapCustomerPreferences(rows[0]) });
  }

  if (path === "/api/reservations" && req.method === "POST") {
    requireRole(user, "customer");
    const body = await requestBody(req, 64 * 1024);
    const cafeId = positiveId(body.cafeId, "카페");
    const pickupDate = new Date(body.pickupAt);
    if (!Number.isFinite(pickupDate.getTime()) || pickupDate.getTime() < Date.now() + 15 * 60_000
      || pickupDate.getTime() > Date.now() + 30 * 24 * 60 * 60_000) {
      throw new HttpError(400, "수령 시간은 지금부터 15분 이후, 30일 이내로 선택해 주세요.");
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) throw new HttpError(400, "예약 상품을 확인해 주세요.");
    const itemMap = new Map();
    for (const item of body.items) {
      const productId = positiveId(item?.productId, "상품");
      const quantity = Number(item?.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new HttpError(400, "상품 수량은 1~20개로 입력해 주세요.");
      itemMap.set(productId, (itemMap.get(productId) || 0) + quantity);
    }
    if ([...itemMap.values()].some((quantity) => quantity > 20)) throw new HttpError(400, "상품별 예약 수량은 최대 20개예요.");
    const productIds = [...itemMap.keys()];
    const connection = await pool.getConnection();
    let reservationId;
    try {
      await connection.beginTransaction();
      const [cafes] = await connection.execute(
        `SELECT c.id FROM cafes c WHERE c.id = ? AND c.status = 'published'
         AND EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id AND u.status = 'active'
           WHERE cm.cafe_id = c.id AND cm.status = 'active') FOR UPDATE`,
        [cafeId],
      );
      if (!cafes.length) throw new HttpError(404, "예약을 받을 수 있는 공개 카페가 아니에요.");
      const placeholders = productIds.map(() => "?").join(",");
      const [products] = await connection.execute(
        `SELECT b.* FROM beans b JOIN cafe_beans cb ON cb.bean_id = b.id AND cb.cafe_id = ? AND cb.status = 'active'
         JOIN users owner ON owner.id = b.owner_user_id AND owner.status = 'active'
         WHERE b.id IN (${placeholders}) AND b.status = 'published' FOR UPDATE`,
        [cafeId, ...productIds],
      );
      if (products.length !== productIds.length) throw new HttpError(409, "예약 가능한 카페 상품이 바뀌었어요. 장바구니를 확인해 주세요.");
      const byId = new Map(products.map((product) => [Number(product.id), product]));
      let total = 0;
      const orderItems = productIds.map((productId) => {
        const product = byId.get(productId);
        const quantity = itemMap.get(productId);
        if (product.price_krw === null) throw new HttpError(400, "가격이 등록되지 않은 상품은 예약할 수 없어요.");
        const unitPrice = Number(product.price_krw);
        total += unitPrice * quantity;
        if (!Number.isSafeInteger(total) || total > 4_294_967_295) throw new HttpError(400, "예약 금액이 너무 커요.");
        const productType = product.product_type || "beans";
        return {
          productId,
          productType,
          productName: product.name,
          packageAmount: productType === "cold_brew" ? product.volume_ml : product.weight_grams,
          packageUnit: productType === "cold_brew" ? "ml" : "g",
          quantity,
          unitPrice,
        };
      });
      const pickupAt = pickupDate.toISOString().slice(0, 19).replace("T", " ");
      const note = optionalText(body.note || "", "요청 사항", 1000);
      const [created] = await connection.execute(
        `INSERT INTO cafe_reservations (customer_user_id, cafe_id, pickup_at, customer_note, total_krw, status, payment_status)
         VALUES (?, ?, ?, ?, ?, 'requested', 'not_configured')`,
        [user.id, cafeId, pickupAt, note, total],
      );
      reservationId = created.insertId;
      for (const item of orderItems) {
        await connection.execute(
          `INSERT INTO cafe_reservation_items
           (reservation_id, product_id, product_type, product_name, package_amount, package_unit, quantity, unit_price_krw)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [reservationId, item.productId, item.productType, item.productName, item.packageAmount, item.packageUnit, item.quantity, item.unitPrice],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    const [[row]] = await pool.execute(
      `SELECT r.*, c.place_name, c.address, c.road_address, c.phone, u.display_name AS customer_name, u.email AS customer_email
       FROM cafe_reservations r JOIN cafes c ON c.id = r.cafe_id JOIN users u ON u.id = r.customer_user_id WHERE r.id = ?`,
      [reservationId],
    );
    const itemLists = await reservationItemLists([reservationId]);
    return json(res, 201, { reservation: mapReservation(row, itemLists.get(String(reservationId))) });
  }

  if (path === "/api/my/reservations" && req.method === "GET") {
    requireRole(user, "customer");
    const [rows] = await pool.execute(
      `SELECT r.*, c.place_name, c.address, c.road_address, c.phone, u.display_name AS customer_name, u.email AS customer_email
       FROM cafe_reservations r JOIN cafes c ON c.id = r.cafe_id JOIN users u ON u.id = r.customer_user_id
       WHERE r.customer_user_id = ? ORDER BY r.created_at DESC LIMIT 100`,
      [user.id],
    );
    const itemLists = await reservationItemLists(rows.map((row) => row.id));
    return json(res, 200, { reservations: rows.map((row) => mapReservation(row, itemLists.get(String(row.id)) || [])) });
  }

  const customerReservationMatch = path.match(/^\/api\/my\/reservations\/(\d+)$/);
  if (customerReservationMatch && req.method === "PATCH") {
    requireRole(user, "customer");
    const reservationId = positiveId(customerReservationMatch[1], "예약");
    const body = await requestBody(req, 8 * 1024);
    if (body.status !== "cancelled") throw new HttpError(400, "예약 상태를 확인해 주세요.");
    const [result] = await pool.execute(
      `UPDATE cafe_reservations SET status = 'cancelled'
       WHERE id = ? AND customer_user_id = ? AND status IN ('requested', 'accepted') AND payment_status <> 'paid'`,
      [reservationId, user.id],
    );
    if (!result.affectedRows) throw new HttpError(409, "현재 상태에서는 예약을 취소할 수 없어요. 카페에 문의해 주세요.");
    return json(res, 200, { status: "cancelled" });
  }

  const cafeImageMatch = path.match(/^\/api\/cafe-images\/(\d+)\/(\d+)$/);
  if (cafeImageMatch && req.method === "GET") {
    const cafeId = positiveId(cafeImageMatch[1], "카페");
    const position = Number(cafeImageMatch[2]);
    if (!Number.isInteger(position) || position < 0 || position >= cafeProfilePhotoLimit) throw new HttpError(404, "카페 사진을 찾지 못했어요.");
    const [rows] = await pool.execute(
      `SELECT ci.cafe_id, ci.image_mime_type, ci.image_content, c.status AS cafe_status,
         EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id AND u.status = 'active'
           WHERE cm.cafe_id = c.id AND cm.status = 'active') AS has_active_owner
       FROM cafe_images ci
       JOIN cafes c ON c.id = ci.cafe_id
       WHERE ci.cafe_id = ? AND ci.image_position = ? LIMIT 1`,
      [cafeId, position],
    );
    const image = rows[0];
    if (!image?.image_content) throw new HttpError(404, "카페 사진을 찾지 못했어요.");
    const isPublic = image.cafe_status === "published" && Boolean(image.has_active_owner);
    if (!isPublic) {
      if (user?.role === "admin") {
        requireRole(user, "admin");
      } else if (user?.role === "owner") {
        await requireOwnerMembership(user.id, Number(image.cafe_id));
      } else {
        throw new HttpError(404, "카페 사진을 찾지 못했어요.");
      }
    }
    res.writeHead(200, {
      "Content-Type": image.image_mime_type,
      "Content-Length": image.image_content.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    return res.end(image.image_content);
  }

  const ownerProfileImageMatch = path.match(/^\/api\/owner\/profile-images\/(\d+)\/(\d+)$/);
  if (ownerProfileImageMatch && req.method === "GET") {
    requireRole(user, "owner");
    const changeId = positiveId(ownerProfileImageMatch[1], "카페 정보 변경");
    const position = Number(ownerProfileImageMatch[2]);
    const [rows] = await pool.execute(
      `SELECT image.image_mime_type, image.image_content FROM cafe_profile_change_images image
       JOIN cafe_profile_changes change_row ON change_row.id = image.profile_change_id AND change_row.status = 'pending'
       JOIN cafe_memberships membership ON membership.cafe_id = change_row.cafe_id AND membership.user_id = ? AND membership.status = 'active'
       WHERE image.profile_change_id = ? AND image.image_position = ? LIMIT 1`,
      [user.id, changeId, position],
    );
    const image = rows[0];
    if (!image?.image_content) throw new HttpError(404, "검토 중인 카페 사진을 찾지 못했어요.");
    res.writeHead(200, { "Content-Type": image.image_mime_type, "Content-Length": image.image_content.length, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" });
    return res.end(image.image_content);
  }

  const adminProfileImageMatch = path.match(/^\/api\/admin\/profile-images\/(\d+)\/(\d+)$/);
  if (adminProfileImageMatch && req.method === "GET") {
    requireRole(user, "admin");
    const changeId = positiveId(adminProfileImageMatch[1], "카페 정보 변경");
    const position = Number(adminProfileImageMatch[2]);
    const [rows] = await pool.execute(
      `SELECT image.image_mime_type, image.image_content FROM cafe_profile_change_images image
       JOIN cafe_profile_changes change_row ON change_row.id = image.profile_change_id AND change_row.status = 'pending'
       WHERE image.profile_change_id = ? AND image.image_position = ? LIMIT 1`,
      [changeId, position],
    );
    const image = rows[0];
    if (!image?.image_content) throw new HttpError(404, "검토 중인 카페 사진을 찾지 못했어요.");
    res.writeHead(200, { "Content-Type": image.image_mime_type, "Content-Length": image.image_content.length, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" });
    return res.end(image.image_content);
  }

  const cafeMenuImageMatch = path.match(/^\/api\/menu-images\/(\d+)$/);
  if (cafeMenuImageMatch && req.method === "GET") {
    const menuId = positiveId(cafeMenuImageMatch[1], "메뉴");
    const [rows] = await pool.execute(
      `SELECT cm.cafe_id, cm.image_mime_type, cm.image_content, cm.status, c.status AS cafe_status,
       EXISTS (SELECT 1 FROM cafe_memberships active_membership JOIN users active_owner
         ON active_owner.id = active_membership.user_id AND active_owner.status = 'active'
         WHERE active_membership.cafe_id = c.id AND active_membership.status = 'active') AS has_active_owner
       FROM cafe_menus cm JOIN cafes c ON c.id = cm.cafe_id WHERE cm.id = ? LIMIT 1`,
      [menuId],
    );
    const menu = rows[0];
    if (!menu?.image_content) throw new HttpError(404, "메뉴 사진을 찾지 못했어요.");
    const isPublic = menu.status === "published" && menu.cafe_status === "published" && Boolean(menu.has_active_owner);
    if (!isPublic) {
      if (user?.role === "admin") {
        requireRole(user, "admin");
      } else if (user?.role === "owner") {
        await requireOwnerMembership(user.id, Number(menu.cafe_id));
      } else {
        throw new HttpError(404, "메뉴 사진을 찾지 못했어요.");
      }
    }
    res.writeHead(200, {
      "Content-Type": menu.image_mime_type,
      "Content-Length": menu.image_content.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    return res.end(menu.image_content);
  }

  if (path === "/api/crowd/reports" && req.method === "POST") {
    requireRole(user, "customer");
    const body = await requestBody(req);
    const placeId = String(body.placeId || "").trim();
    const level = String(body.level || "").trim();
    if (!/^\d{1,64}$/.test(placeId)) throw new HttpError(400, "카페 정보를 확인해 주세요.");
    if (!["calm", "moderate", "busy"].includes(level)) throw new HttpError(400, "혼잡도 선택을 확인해 주세요.");

    const currentLocation = coordinatePair(body.location, "현재 위치");
    const accuracy = Number(body.location?.accuracy);
    if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > crowdLocationAccuracyMeters) {
      throw new HttpError(400, "정확한 위치를 확인하지 못했어요. 위치 서비스를 켜고 다시 시도해 주세요.");
    }
    const [cafeRows] = await pool.execute(
      "SELECT c.latitude, c.longitude FROM cafes c WHERE c.kakao_place_id = ? AND c.status = 'published' " +
      "AND EXISTS (SELECT 1 FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id AND u.status = 'active' " +
      "WHERE cm.cafe_id = c.id AND cm.status = 'active') LIMIT 1",
      [placeId],
    );
    let cafeLocation;
    if (cafeRows[0]) {
      cafeLocation = coordinatePair(cafeRows[0], "카페");
    } else {
      const apiKey = String(process.env.KAKAO_REST_API_KEY || "").trim();
      if (!apiKey) throw new HttpError(503, "카페 위치를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.");
      recordAuthRateLimit(
        `crowd-place-check:ip:${clientAddress(req)}`,
        30,
        60_000,
        "제보 요청이 많아요. 잠시 후 다시 시도해 주세요.",
      );
      const placeName = requiredText(body.place?.name, "카페 이름", 180);
      const placeHint = coordinatePair(body.place, "카페");
      const params = new URLSearchParams({
        query: placeName,
        category_group_code: "CE7",
        page: "1",
        size: "15",
        x: String(placeHint.longitude),
        y: String(placeHint.latitude),
        sort: "distance",
      });
      let kakaoResponse;
      try {
        kakaoResponse = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
          headers: { Authorization: `KakaoAK ${apiKey}` },
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new HttpError(502, "카페 위치 확인에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
      if (kakaoResponse.status === 429) throw new HttpError(429, "카페 위치 확인 요청이 많아요. 잠시 후 다시 시도해 주세요.");
      if (!kakaoResponse.ok) throw new HttpError(502, "카페 위치 확인 설정을 확인해 주세요.");
      const results = await kakaoResponse.json();
      const matchedPlace = (results.documents || []).find((document) => String(document.id) === placeId);
      if (!matchedPlace) throw new HttpError(404, "카카오 지도에서 카페 위치를 확인할 수 없어요. 다시 검색해 주세요.");
      cafeLocation = coordinatePair({ latitude: matchedPlace.y, longitude: matchedPlace.x }, "카페");
    }
    if (distanceMeters(currentLocation, cafeLocation) > crowdReportRadiusMeters) {
      throw new HttpError(403, "카페에서 100m 안에 있을 때만 혼잡도를 제보할 수 있어요.");
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [existing] = await connection.execute(
        "SELECT id, created_at FROM crowd_reports WHERE user_id = ? AND kakao_place_id = ? LIMIT 1 FOR UPDATE",
        [user.id, placeId],
      );
      if (existing[0]) {
        const lastReportAt = new Date(existing[0].created_at).getTime();
        if (Number.isFinite(lastReportAt) && Date.now() - lastReportAt < 10 * 60 * 1000) {
          throw new HttpError(429, "같은 카페는 10분 뒤에 다시 제보할 수 있어요.");
        }
        await connection.execute(
          "UPDATE crowd_reports SET crowd_level = ?, location_verified_at = UTC_TIMESTAMP(3), created_at = UTC_TIMESTAMP(3) WHERE id = ?",
          [level, existing[0].id],
        );
      } else {
        await connection.execute(
          "INSERT INTO crowd_reports (kakao_place_id, user_id, crowd_level, location_verified_at, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))",
          [placeId, user.id, level],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const crowd = (await crowdSummaries([placeId]))[placeId];
    return json(res, 201, { crowd });
  }

  if (path === "/api/owner/banner-ads" && req.method === "GET") {
    requireRole(user, "owner");
    const [rows] = await pool.execute(
      "SELECT ad.*, c.place_name AS cafe_name, c.address AS cafe_address, requester.display_name AS requester_name, requester.email AS requester_email " +
      "FROM cafe_banner_ads ad " +
      "JOIN cafe_memberships membership ON membership.cafe_id = ad.cafe_id AND membership.user_id = ? AND membership.status = 'active' " +
      "JOIN cafes c ON c.id = ad.cafe_id JOIN users requester ON requester.id = ad.requested_by " +
      "ORDER BY ad.requested_at DESC, ad.id DESC LIMIT 200",
      [user.id],
    );
    return json(res, 200, { bannerAds: rows.map((row) => mapBannerAd(row)) });
  }

  const ownerBannerAdMatch = path.match(/^\/api\/owner\/cafes\/(\d+)\/banner-ads$/);
  if (ownerBannerAdMatch && req.method === "POST") {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerBannerAdMatch[1], "카페");
    const body = await requestBody(req, 7 * 1024 * 1024);
    const image = cafeBannerAdImageInput(body.image);
    const connection = await pool.getConnection();
    let bannerId;
    try {
      await connection.beginTransaction();
      const [cafes] = await connection.execute(
        "SELECT c.status FROM cafes c JOIN cafe_memberships membership ON membership.cafe_id = c.id " +
        "WHERE c.id = ? AND membership.user_id = ? AND membership.status = 'active' LIMIT 1 FOR UPDATE",
        [cafeId, user.id],
      );
      if (!cafes[0]) throw new HttpError(403, "관리자 승인 후 카페 배너 광고를 신청할 수 있어요.");
      if (cafes[0].status !== "published") throw new HttpError(409, "카페 공개 승인 후 배너 광고를 신청할 수 있어요.");
      const [pending] = await connection.execute(
        "SELECT id FROM cafe_banner_ads WHERE cafe_id = ? AND status = 'pending' LIMIT 1 FOR UPDATE",
        [cafeId],
      );
      if (pending.length) throw new HttpError(409, "이 카페의 배너 광고 신청을 이미 검토하고 있어요.");
      const [created] = await connection.execute(
        "INSERT INTO cafe_banner_ads (cafe_id, requested_by, image_mime_type, image_width, image_height, image_content) VALUES (?, ?, ?, ?, ?, ?)",
        [cafeId, user.id, image.mimeType, image.width, image.height, image.content],
      );
      bannerId = created.insertId;
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 201, { bannerAd: { id: String(bannerId), cafeId: String(cafeId), status: "pending" } });
  }

  if (path === "/api/owner/cafes" && req.method === "GET") {
    requireRole(user, "owner");
    const [rows] = await pool.execute(
      `SELECT c.*, cm.status AS membership_status, cm.role AS membership_role, cm.review_note
       FROM cafe_memberships cm JOIN cafes c ON c.id = cm.cafe_id WHERE cm.user_id = ?
       ORDER BY cm.requested_at DESC`,
      [user.id],
    );
    const [profileChanges] = await pool.execute(
      `SELECT change_rows.* FROM cafe_profile_changes change_rows
       JOIN (
         SELECT cafe_id, MAX(id) AS latest_id FROM cafe_profile_changes
         WHERE status = 'pending' AND cafe_id IN (SELECT cafe_id FROM cafe_memberships WHERE user_id = ? AND status = 'active')
         GROUP BY cafe_id
       ) latest ON latest.latest_id = change_rows.id`,
      [user.id],
    );
    const pendingImageLists = await profileChangeImageLists(profileChanges.map((change) => change.id));
    const profileChangesByCafe = new Map(profileChanges.map((change) => {
      const profile = mapCafeProfileChange(change);
      profile.images = pendingImageLists.get(String(change.id)) || [];
      return [String(change.cafe_id), profile];
    }));
    const beans = await cafeBeans(rows.map((row) => row.id), { ownerUserId: user.id });
    const activeCafeIds = rows.filter((row) => row.membership_status === "active").map((row) => row.id);
    const menus = await cafeMenus(activeCafeIds);
    const images = await cafeImageLists(activeCafeIds);
    return json(res, 200, { cafes: rows.map((row) => mapCafe(row, {
      membershipStatus: row.membership_status,
      membershipRole: row.membership_role,
      reviewNote: row.review_note,
      pendingProfileChange: profileChangesByCafe.get(String(row.id)) || null,
      images: images.get(String(row.id)) || [],
      beans: row.membership_status === "active" ? beans.get(String(row.id)) || [] : [],
      menus: row.membership_status === "active" ? menus.get(String(row.id)) || [] : [],
    })) });
  }

  const ownerCafeCrowdSettingsMatch = path.match(/^\/api\/owner\/cafes\/(\d+)\/crowd-settings$/);
  if (ownerCafeCrowdSettingsMatch && req.method === "PATCH") {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerCafeCrowdSettingsMatch[1], "카페");
    await requireOwnerMembership(user.id, cafeId);
    const body = await requestBody(req);
    const rawTableCount = body.tableCount;
    const tableCount = rawTableCount === null ? null : Number(rawTableCount);
    if (rawTableCount === undefined || (rawTableCount !== null
      && (rawTableCount === "" || !Number.isInteger(tableCount) || tableCount < 1 || tableCount > 1000))) {
      throw new HttpError(400, "테이블 수를 1~1,000 사이의 숫자로 입력해 주세요.");
    }
    const crowdMultiplier = Number(body.crowdMultiplier);
    if (![2, 4].includes(crowdMultiplier)) throw new HttpError(400, "혼잡 기준은 테이블당 2명 또는 4명으로 선택해 주세요.");
    await pool.execute(
      "UPDATE cafes SET table_count = ?, crowd_multiplier = ? WHERE id = ?",
      [tableCount, crowdMultiplier, cafeId],
    );
    return json(res, 200, { cafe: await ownerCafeDetails(cafeId, user.id) });
  }

  if (path === "/api/owner/claims" && req.method === "POST") {
    requireRole(user, "owner");
    const body = await requestBody(req);
    const place = placeInput(body.place);
    const connection = await pool.getConnection();
    let cafe;
    try {
      await connection.beginTransaction();
      cafe = await insertOwnerClaim(connection, user.id, place);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 201, { cafe: mapCafe(cafe), membershipStatus: "pending" });
  }

  const ownerCafeMatch = path.match(/^\/api\/owner\/cafes\/(\d+)$/);
  if (ownerCafeMatch && req.method === "GET") {
    requireRole(user, "owner");
    return json(res, 200, { cafe: await ownerCafeDetails(positiveId(ownerCafeMatch[1], "카페"), user.id) });
  }

  if (ownerCafeMatch && req.method === "PATCH") {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerCafeMatch[1], "카페");
    await requireOwnerMembership(user.id, cafeId);
    const body = await requestBody(req, 15 * 1024 * 1024);
    const submittedFields = ["intro", "openingHours", "tags", "atmosphereTags", "images"].filter((field) => Object.hasOwn(body, field));
    if (!submittedFields.length) throw new HttpError(400, "수정할 카페 정보를 입력해 주세요.");
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [cafes] = await connection.execute("SELECT * FROM cafes WHERE id = ? FOR UPDATE", [cafeId]);
      if (!cafes[0]) throw new HttpError(404, "카페 정보를 찾지 못했어요.");
      const [pendingRows] = await connection.execute(
        "SELECT * FROM cafe_profile_changes WHERE cafe_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1 FOR UPDATE",
        [cafeId],
      );
      const base = pendingRows[0] || cafes[0];
      const intro = Object.hasOwn(body, "intro")
        ? optionalText(body.intro, "카페 소개", 3000)
        : base.intro || "";
      const openingHours = Object.hasOwn(body, "openingHours")
        ? openingHoursJson(body.openingHours)
        : base.opening_hours === null ? null : JSON.stringify(jsonValue(base.opening_hours, null));
      let tags = base.tags === null ? [] : jsonValue(base.tags, []);
      if (Object.hasOwn(body, "tags")) {
        if (!Array.isArray(body.tags) || body.tags.length > 20) throw new HttpError(400, "카페 태그를 확인해 주세요.");
        tags = [...new Set(body.tags.map((tag) => requiredText(tag, "카페 태그", 40)))];
      }
      const tagsJson = JSON.stringify(tags);
      let atmosphereTags = base.atmosphere_tags === null ? [] : jsonValue(base.atmosphere_tags, []);
      if (Object.hasOwn(body, "atmosphereTags")) {
        if (!Array.isArray(body.atmosphereTags) || body.atmosphereTags.length > 10) throw new HttpError(400, "분위기 정보는 최대 10개까지 입력할 수 있어요.");
        atmosphereTags = [...new Set(body.atmosphereTags.map((tag) => requiredText(tag, "분위기 정보", 40)))];
      }
      const atmosphereTagsJson = JSON.stringify(atmosphereTags);
      let changeId = pendingRows[0]?.id;
      if (pendingRows[0]) {
        await connection.execute(
          `UPDATE cafe_profile_changes SET requested_by = ?, intro = ?, opening_hours = ?, tags = ?, atmosphere_tags = ?,
           review_note = '', reviewed_by = NULL, reviewed_at = NULL WHERE id = ?`,
          [user.id, intro, openingHours, tagsJson, atmosphereTagsJson, pendingRows[0].id],
        );
      } else {
        const [created] = await connection.execute(
          `INSERT INTO cafe_profile_changes (cafe_id, requested_by, intro, opening_hours, tags, atmosphere_tags)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [cafeId, user.id, intro, openingHours, tagsJson, atmosphereTagsJson],
        );
        changeId = created.insertId;
      }
      if (Object.hasOwn(body, "images")) {
        const photos = cafeProfilePhotosInput(body.images);
        await connection.execute("DELETE FROM cafe_profile_change_images WHERE profile_change_id = ?", [changeId]);
        for (let position = 0; position < photos.length; position += 1) {
          const photo = photos[position];
          await connection.execute(
            `INSERT INTO cafe_profile_change_images (profile_change_id, image_position, image_mime_type, image_content)
             VALUES (?, ?, ?, ?)`,
            [changeId, position, photo.mimeType, photo.content],
          );
        }
      } else if (!pendingRows[0]) {
        await connection.execute(
          `INSERT INTO cafe_profile_change_images (profile_change_id, image_position, image_mime_type, image_content)
           SELECT ?, image_position, image_mime_type, image_content FROM cafe_images WHERE cafe_id = ?`,
          [changeId, cafeId],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 200, { cafe: await ownerCafeDetails(cafeId, user.id) });
  }

  const ownerCafeMenusMatch = path.match(/^\/api\/owner\/cafes\/(\d+)\/menus$/);
  if (ownerCafeMenusMatch && req.method === "POST") {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerCafeMenusMatch[1], "카페");
    await requireOwnerMembership(user.id, cafeId);
    const body = await requestBody(req, 8 * 1024 * 1024);
    const menu = cafeMenuInput(body);
    const photo = cafeMenuPhotoInput(body.photo);
    const [created] = await pool.execute(
      `INSERT INTO cafe_menus
       (cafe_id, name, category, description, price_krw, image_mime_type, image_content, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'published')`,
      [cafeId, menu.name, menu.category, menu.description, menu.price, photo?.mimeType || null, photo?.content || null],
    );
    const [rows] = await pool.execute("SELECT * FROM cafe_menus WHERE id = ?", [created.insertId]);
    return json(res, 201, { menu: mapCafeMenu(rows[0]) });
  }

  const ownerCafeMenuMatch = path.match(/^\/api\/owner\/cafes\/(\d+)\/menus\/(\d+)$/);
  if (ownerCafeMenuMatch && ["PATCH", "DELETE"].includes(req.method)) {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerCafeMenuMatch[1], "카페");
    const menuId = positiveId(ownerCafeMenuMatch[2], "메뉴");
    await requireOwnerMembership(user.id, cafeId);
    const [currentRows] = await pool.execute(
      "SELECT * FROM cafe_menus WHERE id = ? AND cafe_id = ? AND status <> 'inactive' LIMIT 1",
      [menuId, cafeId],
    );
    const current = currentRows[0];
    if (!current) throw new HttpError(404, "수정할 메뉴를 찾지 못했어요.");

    if (req.method === "DELETE") {
      await pool.execute("UPDATE cafe_menus SET status = 'inactive' WHERE id = ? AND cafe_id = ?", [menuId, cafeId]);
      return json(res, 200, { deleted: true });
    }

    const body = await requestBody(req, 8 * 1024 * 1024);
    const menu = cafeMenuInput(body);
    if (body.removePhoto !== undefined && typeof body.removePhoto !== "boolean") throw new HttpError(400, "사진 삭제 설정을 확인해 주세요.");
    const photo = Object.hasOwn(body, "photo") ? cafeMenuPhotoInput(body.photo) : null;
    if (photo && body.removePhoto) throw new HttpError(400, "새 사진을 첨부하거나 기존 사진을 삭제해 주세요.");
    const imageMimeType = photo ? photo.mimeType : body.removePhoto ? null : current.image_mime_type;
    const imageContent = photo ? photo.content : body.removePhoto ? null : current.image_content;
    await pool.execute(
      `UPDATE cafe_menus SET name = ?, category = ?, description = ?, price_krw = ?,
       image_mime_type = ?, image_content = ? WHERE id = ? AND cafe_id = ? AND status <> 'inactive'`,
      [menu.name, menu.category, menu.description, menu.price, imageMimeType, imageContent, menuId, cafeId],
    );
    const [rows] = await pool.execute(
      "SELECT * FROM cafe_menus WHERE id = ? AND cafe_id = ? AND status <> 'inactive' LIMIT 1",
      [menuId, cafeId],
    );
    if (!rows[0]) throw new HttpError(404, "수정할 메뉴를 찾지 못했어요.");
    return json(res, 200, { menu: mapCafeMenu(rows[0]) });
  }

  const ownerCafeBeansMatch = path.match(/^\/api\/owner\/cafes\/(\d+)\/beans$/);
  if (ownerCafeBeansMatch && req.method === "POST") {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerCafeBeansMatch[1], "카페");
    await requireOwnerMembership(user.id, cafeId);
    const body = await requestBody(req);
    const bean = beanInput(body, { allowStatus: false });
    const status = "draft";
    const connection = await pool.getConnection();
    let beanId;
    try {
      await connection.beginTransaction();
      const [created] = await connection.execute(
        `INSERT INTO beans
         (owner_user_id, name, product_type, roaster, description, aroma, flavor, notes, origin, process, roast_profile,
          weight_grams, volume_ml, price_krw, image_url, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, bean.name, bean.productType, bean.roaster, bean.description, bean.aroma, bean.flavor, bean.notes,
          bean.origin, bean.process, bean.roastProfile, bean.weightGrams, bean.volumeMl, bean.price, bean.image, status],
      );
      beanId = created.insertId;
      await connection.execute(
        "INSERT INTO cafe_beans (cafe_id, bean_id, status) VALUES (?, ?, 'pending')",
        [cafeId, beanId],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    const [rows] = await pool.execute("SELECT * FROM beans WHERE id = ?", [beanId]);
    return json(res, 201, { bean: mapBean(rows[0]) });
  }

  const ownerBeanMatch = path.match(/^\/api\/owner\/beans\/(\d+)$/);
  if (ownerBeanMatch && req.method === "PATCH") {
    requireRole(user, "owner");
    const beanId = positiveId(ownerBeanMatch[1], "원두");
    await requireOwnerBeanAccess(user.id, beanId);
    const body = await requestBody(req);
    const bean = beanInput(body, { allowStatus: false });
    await pool.execute(
      `UPDATE beans SET name = ?, product_type = ?, roaster = ?, description = ?, aroma = ?, flavor = ?, notes = ?,
       origin = ?, process = ?, roast_profile = ?, weight_grams = ?, volume_ml = ?, price_krw = ?, image_url = ?,
       status = 'draft' WHERE id = ? AND owner_user_id = ?`,
      [bean.name, bean.productType, bean.roaster, bean.description, bean.aroma, bean.flavor, bean.notes,
        bean.origin, bean.process, bean.roastProfile, bean.weightGrams, bean.volumeMl, bean.price, bean.image, beanId, user.id],
    );
    const [rows] = await pool.execute("SELECT * FROM beans WHERE id = ?", [beanId]);
    return json(res, 200, { bean: mapBean(rows[0]) });
  }

  const ownerLinkMatch = path.match(/^\/api\/owner\/cafes\/(\d+)\/beans\/(\d+)$/);
  if (ownerLinkMatch && ["PUT", "DELETE"].includes(req.method)) {
    requireRole(user, "owner");
    const cafeId = positiveId(ownerLinkMatch[1], "카페");
    const beanId = positiveId(ownerLinkMatch[2], "원두");
    await requireOwnerMembership(user.id, cafeId);
    const [ownedBean] = await pool.execute("SELECT id FROM beans WHERE id = ? AND owner_user_id = ?", [beanId, user.id]);
    if (!ownedBean.length) throw new HttpError(404, "관리할 원두를 찾지 못했어요.");
    if (req.method === "PUT") {
      await pool.execute(
        `INSERT INTO cafe_beans (cafe_id, bean_id, status) VALUES (?, ?, 'pending')
         ON DUPLICATE KEY UPDATE status = IF(status = 'active', 'active', 'pending')`,
        [cafeId, beanId],
      );
      return json(res, 200, { linked: true });
    }
    await pool.execute("UPDATE cafe_beans SET status = 'inactive' WHERE cafe_id = ? AND bean_id = ?", [cafeId, beanId]);
    return json(res, 200, { linked: false });
  }

  if (path === "/api/owner/beans" && req.method === "GET") {
    requireRole(user, "owner");
    const [rows] = await pool.execute(
      `SELECT b.*, c.id AS related_cafe_id, c.kakao_place_id AS related_place_id,
       c.place_name AS related_cafe_name, c.address AS related_cafe_address,
       c.status AS related_cafe_status, cm.status AS related_membership_status,
       cb.status AS related_link_status
       FROM beans b
       LEFT JOIN cafe_beans cb ON cb.bean_id = b.id
       LEFT JOIN cafes c ON c.id = cb.cafe_id
       LEFT JOIN cafe_memberships cm ON cm.cafe_id = c.id AND cm.user_id = b.owner_user_id AND cm.status = 'active'
       WHERE b.owner_user_id = ? AND (c.id IS NULL OR cm.id IS NOT NULL)
       AND EXISTS (
         SELECT 1 FROM cafe_beans owned_links JOIN cafe_memberships active_memberships
           ON active_memberships.cafe_id = owned_links.cafe_id AND active_memberships.user_id = b.owner_user_id
         WHERE owned_links.bean_id = b.id AND active_memberships.status = 'active'
       )
       ORDER BY b.updated_at DESC, c.place_name`,
      [user.id],
    );
    const grouped = new Map();
    for (const row of rows) {
      const id = String(row.id);
      if (!grouped.has(id)) grouped.set(id, { ...mapBean(row), cafes: [] });
      if (row.related_cafe_id !== null) {
        grouped.get(id).cafes.push({
          id: String(row.related_cafe_id),
          kakaoPlaceId: String(row.related_place_id),
          name: row.related_cafe_name,
          address: row.related_cafe_address,
          cafeStatus: row.related_cafe_status,
          membershipStatus: row.related_membership_status,
          linkStatus: row.related_link_status,
        });
      }
    }
    return json(res, 200, { beans: [...grouped.values()] });
  }

  if (path === "/api/owner/reservations" && req.method === "GET") {
    requireRole(user, "owner");
    const [rows] = await pool.execute(
      `SELECT r.*, c.place_name, c.address, c.road_address, c.phone,
       customer.display_name AS customer_name, customer.email AS customer_email
       FROM cafe_reservations r
       JOIN cafes c ON c.id = r.cafe_id
       JOIN cafe_memberships membership ON membership.cafe_id = c.id AND membership.user_id = ? AND membership.status = 'active'
       JOIN users customer ON customer.id = r.customer_user_id
       ORDER BY r.pickup_at ASC, r.created_at DESC LIMIT 200`,
      [user.id],
    );
    const itemLists = await reservationItemLists(rows.map((row) => row.id));
    return json(res, 200, { reservations: rows.map((row) => mapReservation(row, itemLists.get(String(row.id)) || [])) });
  }

  const ownerReservationMatch = path.match(/^\/api\/owner\/reservations\/(\d+)$/);
  if (ownerReservationMatch && req.method === "PATCH") {
    requireRole(user, "owner");
    const reservationId = positiveId(ownerReservationMatch[1], "예약");
    const body = await requestBody(req, 8 * 1024);
    const nextStatus = String(body.status || "");
    if (!["accepted", "declined", "ready", "completed"].includes(nextStatus)) throw new HttpError(400, "예약 상태를 확인해 주세요.");
    const hasOwnerNote = Object.hasOwn(body, "ownerNote");
    const ownerNote = hasOwnerNote ? optionalText(body.ownerNote, "점주 메모", 1000) : undefined;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        `SELECT r.status FROM cafe_reservations r
         JOIN cafe_memberships membership ON membership.cafe_id = r.cafe_id AND membership.user_id = ? AND membership.status = 'active'
         WHERE r.id = ? FOR UPDATE`,
        [user.id, reservationId],
      );
      const currentStatus = rows[0]?.status;
      const allowedNext = {
        requested: ["accepted", "declined"],
        accepted: ["ready"],
        ready: ["completed"],
      };
      if (!currentStatus) throw new HttpError(404, "관리 중인 예약을 찾지 못했어요.");
      if (!allowedNext[currentStatus]?.includes(nextStatus)) throw new HttpError(409, "현재 상태에서는 이 단계로 변경할 수 없어요.");
      if (hasOwnerNote) {
        await connection.execute(
          "UPDATE cafe_reservations SET status = ?, owner_note = ? WHERE id = ?",
          [nextStatus, ownerNote, reservationId],
        );
      } else {
        await connection.execute(
          "UPDATE cafe_reservations SET status = ? WHERE id = ?",
          [nextStatus, reservationId],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 200, { status: nextStatus });
  }

  if (path === "/api/admin/banner-ads" && req.method === "GET") {
    requireRole(user, "admin");
    const requestedStatus = url.searchParams.get("status");
    const status = ["pending", "approved", "rejected", "inactive"].includes(requestedStatus) ? requestedStatus : "";
    const where = status ? "WHERE ad.status = ?" : "";
    const [rows] = await pool.execute(
      "SELECT ad.*, c.place_name AS cafe_name, c.address AS cafe_address, c.status AS cafe_status, " +
      "requester.display_name AS requester_name, requester.email AS requester_email " +
      "FROM cafe_banner_ads ad JOIN cafes c ON c.id = ad.cafe_id " +
      "JOIN users requester ON requester.id = ad.requested_by " + where +
      " ORDER BY CASE ad.status WHEN 'pending' THEN 0 ELSE 1 END, ad.requested_at DESC LIMIT 200",
      status ? [status] : [],
    );
    return json(res, 200, { bannerAds: rows.map((row) => mapBannerAd(row)) });
  }

  const adminBannerAdMatch = path.match(/^\/api\/admin\/banner-ads\/(\d+)$/);
  if (adminBannerAdMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const bannerId = positiveId(adminBannerAdMatch[1], "배너 광고");
    const body = await requestBody(req, 8 * 1024);
    const decision = String(body.decision || "");
    if (!["approve", "reject"].includes(decision)) throw new HttpError(400, "배너 광고 검토 결과를 확인해 주세요.");
    const reviewNote = optionalText(body.note || "", "관리자 검토 메모", 500);
    const nextStatus = decision === "approve" ? "approved" : "rejected";
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        "SELECT cafe_id, status FROM cafe_banner_ads WHERE id = ? LIMIT 1 FOR UPDATE",
        [bannerId],
      );
      const current = rows[0];
      if (!current) throw new HttpError(404, "배너 광고 신청을 찾지 못했어요.");
      if (current.status !== "pending") throw new HttpError(409, "검토 대기 중인 배너 광고만 처리할 수 있어요.");
      if (decision === "approve") {
        await connection.execute(
          "UPDATE cafe_banner_ads SET status = 'inactive', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP " +
          "WHERE cafe_id = ? AND status = 'approved' AND id <> ?",
          [user.id, current.cafe_id, bannerId],
        );
      }
      await connection.execute(
        "UPDATE cafe_banner_ads SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?",
        [nextStatus, reviewNote, user.id, bannerId],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 200, { bannerAd: { id: String(bannerId), status: nextStatus, reviewNote } });
  }

  if (path === "/api/admin/overview" && req.method === "GET") {
    requireRole(user, "admin");
    const [[members]] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role IN ('owner', 'customer')");
    const [[owners]] = await pool.query("SELECT COUNT(*) AS total FROM cafe_memberships WHERE status = 'pending'");
    const [[cafes]] = await pool.query("SELECT COUNT(*) AS total FROM cafes WHERE status = 'pending'");
    const [[bannerAds]] = await pool.query("SELECT COUNT(*) AS total FROM cafe_banner_ads WHERE status = 'pending'");
    const [[payments]] = await pool.query("SELECT COUNT(*) AS total FROM payments WHERE status IN ('pending', 'refund_requested')");
    return json(res, 200, {
      members: Number(members.total),
      ownerRequests: Number(owners.total),
      cafeReviews: Number(cafes.total),
      bannerAds: Number(bannerAds.total),
      paymentAttention: Number(payments.total),
    });
  }

  if (path === "/api/admin/members" && req.method === "GET") {
    requireRole(user, "admin");
    const filters = [];
    const values = [];
    const search = optionalText(url.searchParams.get("search"), "검색어", 120);
    const role = url.searchParams.get("role");
    const status = url.searchParams.get("status");
    if (search) {
      filters.push("(u.email LIKE ? OR u.display_name LIKE ?)");
      values.push(`%${search}%`, `%${search}%`);
    }
    if (["owner", "customer", "admin"].includes(role)) {
      filters.push("u.role = ?");
      values.push(role);
    }
    if (["pending", "active", "suspended"].includes(status)) {
      filters.push("u.status = ?");
      values.push(status);
    }
    filters.push("u.role IN ('owner', 'customer')");
    const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const [rows] = await pool.execute(
      `SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at,
       (SELECT COUNT(*) FROM cafe_memberships cm WHERE cm.user_id = u.id AND cm.status = 'active') AS cafe_count
       FROM users u ${where} ORDER BY u.created_at DESC LIMIT 200`,
      values,
    );
    return json(res, 200, { members: rows.map((row) => ({
      ...publicUser(row),
      cafeCount: Number(row.cafe_count || 0),
    })) });
  }

  const adminMemberMatch = path.match(/^\/api\/admin\/members\/(\d+)$/);
  if (adminMemberMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const memberId = positiveId(adminMemberMatch[1], "회원");
    if (String(user.id) === String(memberId)) throw new HttpError(400, "현재 로그인한 관리자 계정은 여기서 변경할 수 없어요.");
    const body = await requestBody(req);
    if (!["active", "suspended"].includes(body.status)) throw new HttpError(400, "회원 상태를 확인해 주세요.");
    const [result] = await pool.execute("UPDATE users SET status = ? WHERE id = ? AND role <> 'admin'", [body.status, memberId]);
    if (!result.affectedRows) throw new HttpError(404, "회원을 찾지 못했어요.");
    const [rows] = await pool.execute("SELECT id, email, display_name, role, status, created_at FROM users WHERE id = ?", [memberId]);
    return json(res, 200, { member: publicUser(rows[0]) });
  }

  if (path === "/api/admin/claims" && req.method === "GET") {
    requireRole(user, "admin");
    const status = ["pending", "active", "rejected"].includes(url.searchParams.get("status"))
      ? url.searchParams.get("status")
      : "pending";
    const [rows] = await pool.execute(
      `SELECT cm.id, cm.cafe_id, cm.user_id, cm.role, cm.status, cm.review_note, cm.requested_at, cm.reviewed_at,
       u.display_name, u.email, c.kakao_place_id, c.place_name, c.address,
       c.place_url, c.status AS cafe_status,
       EXISTS (SELECT 1 FROM owner_business_documents d WHERE d.user_id = cm.user_id) AS business_document_available
       FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id JOIN cafes c ON c.id = cm.cafe_id
       WHERE cm.status = ? ORDER BY cm.requested_at DESC LIMIT 200`,
      [status],
    );
    return json(res, 200, { claims: rows.map((row) => ({
      id: String(row.id),
      cafeId: String(row.cafe_id),
      memberId: String(row.user_id),
      memberName: row.display_name,
      memberEmail: row.email,
      role: row.role,
      status: row.status,
      note: row.review_note,
      businessDocumentAvailable: Boolean(row.business_document_available),
      requestedAt: row.requested_at,
      reviewedAt: row.reviewed_at,
      cafe: {
        id: String(row.cafe_id),
        kakaoPlaceId: row.kakao_place_id,
        name: row.place_name,
        address: row.address,
        placeUrl: row.place_url,
        status: row.cafe_status,
      },
    })) });
  }

  const adminClaimDocumentMatch = path.match(/^\/api\/admin\/claims\/(\d+)\/business-document$/);
  if (adminClaimDocumentMatch && req.method === "GET") {
    requireRole(user, "admin");
    const claimId = positiveId(adminClaimDocumentMatch[1], "점주 요청");
    const [rows] = await pool.execute(
      `SELECT d.file_name, d.mime_type, d.file_size, d.file_content
       FROM cafe_memberships cm JOIN owner_business_documents d ON d.user_id = cm.user_id
       WHERE cm.id = ? LIMIT 1`,
      [claimId],
    );
    const document = rows[0];
    if (!document) throw new HttpError(404, "첨부된 사업자등록증을 찾지 못했어요.");
    const fallbackName = document.file_name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    res.writeHead(200, {
      "Content-Type": document.mime_type,
      "Content-Length": Number(document.file_size),
      "Content-Disposition": `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(document.file_name)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    return res.end(document.file_content);
  }

  const adminClaimReviewMatch = path.match(/^\/api\/admin\/claims\/(\d+)\/review$/);
  if (adminClaimReviewMatch && req.method === "POST") {
    requireRole(user, "admin");
    const claimId = positiveId(adminClaimReviewMatch[1], "점주 요청");
    const body = await requestBody(req);
    if (!["approve", "reject"].includes(body.decision)) throw new HttpError(400, "승인 또는 반려를 선택해 주세요.");
    const note = optionalText(body.note, "검토 메모", 500);
    const connection = await pool.getConnection();
    let claim;
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        "SELECT * FROM cafe_memberships WHERE id = ? FOR UPDATE",
        [claimId],
      );
      claim = rows[0];
      if (!claim || claim.status !== "pending") throw new HttpError(409, "이미 처리된 요청이에요.");
      const nextStatus = body.decision === "approve" ? "active" : "rejected";
      await connection.execute(
        `UPDATE cafe_memberships SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [nextStatus, note, user.id, claimId],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 200, { id: String(claim.id), status: body.decision === "approve" ? "active" : "rejected" });
  }

  if (path === "/api/admin/cafes" && req.method === "GET") {
    requireRole(user, "admin");
    return json(res, 200, { cafes: await adminCafeRows(url) });
  }

  const adminCafeMatch = path.match(/^\/api\/admin\/cafes\/(\d+)$/);
  if (adminCafeMatch && req.method === "GET") {
    requireRole(user, "admin");
    const cafeId = positiveId(adminCafeMatch[1], "카페");
    const [rows] = await pool.execute("SELECT * FROM cafes WHERE id = ? LIMIT 1", [cafeId]);
    if (!rows[0]) throw new HttpError(404, "카페 정보를 찾지 못했어요.");
    const beans = await cafeBeans([cafeId], { includeInactive: true });
    const menus = await cafeMenus([cafeId]);
    const [memberships] = await pool.execute(
      `SELECT cm.id, cm.role, cm.status, cm.review_note, u.id AS user_id, u.display_name, u.email,
       u.status AS user_status
       FROM cafe_memberships cm JOIN users u ON u.id = cm.user_id WHERE cm.cafe_id = ? ORDER BY cm.requested_at DESC`,
      [cafeId],
    );
    const [profileChanges] = await pool.execute(
      "SELECT * FROM cafe_profile_changes WHERE cafe_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1",
      [cafeId],
    );
    const images = await cafeImageLists([cafeId]);
    const pendingImages = await profileChangeImageLists(profileChanges.map((change) => change.id), "admin");
    const pendingProfileChange = mapCafeProfileChange(profileChanges[0]);
    if (pendingProfileChange) pendingProfileChange.images = pendingImages.get(String(profileChanges[0].id)) || [];
    return json(res, 200, { cafe: mapCafe(rows[0], {
      beans: beans.get(String(cafeId)) || [],
      menus: menus.get(String(cafeId)) || [],
      images: images.get(String(cafeId)) || [],
      pendingProfileChange,
      memberships: memberships.map((item) => ({
        id: String(item.id), userId: String(item.user_id), role: item.role, status: item.status,
        reviewNote: item.review_note, name: item.display_name, email: item.email, userStatus: item.user_status,
      })),
    }) });
  }

  const adminCafeMenuMatch = path.match(/^\/api\/admin\/cafes\/(\d+)\/menus\/(\d+)$/);
  if (adminCafeMenuMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const cafeId = positiveId(adminCafeMenuMatch[1], "카페");
    const menuId = positiveId(adminCafeMenuMatch[2], "메뉴");
    const body = await requestBody(req);
    if (!["published", "hidden"].includes(body.status)) throw new HttpError(400, "메뉴 공개 상태를 확인해 주세요.");
    await pool.execute(
      "UPDATE cafe_menus SET status = ? WHERE id = ? AND cafe_id = ? AND status <> 'inactive'",
      [body.status, menuId, cafeId],
    );
    const [rows] = await pool.execute(
      "SELECT * FROM cafe_menus WHERE id = ? AND cafe_id = ? AND status <> 'inactive' LIMIT 1",
      [menuId, cafeId],
    );
    if (!rows[0]) throw new HttpError(404, "메뉴를 찾지 못했어요.");
    return json(res, 200, { menu: mapCafeMenu(rows[0]) });
  }

  const adminCafeProfileMatch = path.match(/^\/api\/admin\/cafes\/(\d+)\/profile-change$/);
  if (adminCafeProfileMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const cafeId = positiveId(adminCafeProfileMatch[1], "카페");
    const body = await requestBody(req);
    if (!["approve", "reject"].includes(body.decision)) throw new HttpError(400, "승인 또는 반려를 선택해 주세요.");
    const reviewNote = optionalText(body.reviewNote || "", "검토 메모", 500);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [cafes] = await connection.execute("SELECT id FROM cafes WHERE id = ? FOR UPDATE", [cafeId]);
      if (!cafes[0]) throw new HttpError(404, "카페 정보를 찾지 못했어요.");
      const [changes] = await connection.execute(
        "SELECT * FROM cafe_profile_changes WHERE cafe_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1 FOR UPDATE",
        [cafeId],
      );
      const change = changes[0];
      if (!change) throw new HttpError(409, "검토할 카페 정보 변경 요청이 없어요.");
      if (body.decision === "approve") {
        await connection.execute(
          "UPDATE cafes SET intro = ?, opening_hours = ?, tags = ?, atmosphere_tags = ? WHERE id = ?",
          [change.intro, change.opening_hours === null ? null : JSON.stringify(jsonValue(change.opening_hours, null)),
            change.tags === null ? null : JSON.stringify(jsonValue(change.tags, [])),
            change.atmosphere_tags === null ? null : JSON.stringify(jsonValue(change.atmosphere_tags, [])), cafeId],
        );
        await connection.execute("DELETE FROM cafe_images WHERE cafe_id = ?", [cafeId]);
        await connection.execute(
          `INSERT INTO cafe_images (cafe_id, image_position, image_mime_type, image_content)
           SELECT ?, image_position, image_mime_type, image_content FROM cafe_profile_change_images WHERE profile_change_id = ?`,
          [cafeId, change.id],
        );
      }
      await connection.execute(
        `UPDATE cafe_profile_changes SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [body.decision === "approve" ? "approved" : "rejected", reviewNote, user.id, change.id],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return json(res, 200, { status: body.decision === "approve" ? "approved" : "rejected" });
  }

  if (adminCafeMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const cafeId = positiveId(adminCafeMatch[1], "카페");
    const body = await requestBody(req);
    const updates = [];
    const values = [];
    if (body.status !== undefined) {
      if (!["pending", "published", "hidden"].includes(body.status)) throw new HttpError(400, "카페 공개 상태를 확인해 주세요.");
      updates.push("status = ?");
      values.push(body.status);
    }
    if (body.intro !== undefined) {
      updates.push("intro = ?");
      values.push(optionalText(body.intro, "카페 소개", 3000));
    }
    if (body.openingHours !== undefined) {
      updates.push("opening_hours = ?");
      values.push(openingHoursJson(body.openingHours));
    }
    if (body.tags !== undefined) {
      if (!Array.isArray(body.tags) || body.tags.length > 20) throw new HttpError(400, "카페 태그를 확인해 주세요.");
      updates.push("tags = ?");
      values.push(JSON.stringify([...new Set(body.tags.map((tag) => requiredText(tag, "카페 태그", 40)))]));
    }
    if (!updates.length) throw new HttpError(400, "변경할 카페 정보를 입력해 주세요.");
    values.push(cafeId);
    const [result] = await pool.execute(`UPDATE cafes SET ${updates.join(", ")} WHERE id = ?`, values);
    if (!result.affectedRows) throw new HttpError(404, "카페 정보를 찾지 못했어요.");
    const [rows] = await pool.execute("SELECT * FROM cafes WHERE id = ?", [cafeId]);
    return json(res, 200, { cafe: mapCafe(rows[0]) });
  }

  if (path === "/api/admin/beans" && req.method === "GET") {
    requireRole(user, "admin");
    const search = optionalText(url.searchParams.get("search"), "검색어", 120);
    const status = url.searchParams.get("status");
    const filters = [];
    const values = [];
    if (search) {
      filters.push("(b.name LIKE ? OR b.roaster LIKE ? OR b.description LIKE ? OR b.aroma LIKE ? OR b.flavor LIKE ? OR b.notes LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?)");
      values.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (["draft", "published", "archived"].includes(status)) {
      filters.push("b.status = ?");
      values.push(status);
    }
    const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const [rows] = await pool.execute(
      `SELECT b.*, u.display_name AS owner_name, u.email AS owner_email FROM beans b
       JOIN users u ON u.id = b.owner_user_id ${where} ORDER BY b.updated_at DESC LIMIT 200`,
      values,
    );
    const beans = await Promise.all(rows.map(async (row) => {
      const [links] = await pool.execute(
        `SELECT c.id, c.kakao_place_id, c.place_name, c.address, c.status AS cafe_status,
         cb.status AS link_status FROM cafe_beans cb JOIN cafes c ON c.id = cb.cafe_id
         WHERE cb.bean_id = ? ORDER BY c.place_name`,
        [row.id],
      );
      return mapBean(row, {
        owner: { name: row.owner_name, email: row.owner_email },
        cafes: links.map((cafe) => ({
          id: String(cafe.id),
          kakaoPlaceId: String(cafe.kakao_place_id),
          name: cafe.place_name,
          address: cafe.address || "",
          status: cafe.cafe_status,
          linkStatus: cafe.link_status,
        })),
      });
    }));
    return json(res, 200, { beans });
  }

  const adminBeanMatch = path.match(/^\/api\/admin\/beans\/(\d+)$/);
  if (adminBeanMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const beanId = positiveId(adminBeanMatch[1], "상품");
    const body = await requestBody(req);
    if (!["draft", "published", "archived"].includes(body.status)) throw new HttpError(400, "상품 공개 상태를 확인해 주세요.");
    const [result] = await pool.execute("UPDATE beans SET status = ? WHERE id = ?", [body.status, beanId]);
    if (!result.affectedRows) throw new HttpError(404, "상품 정보를 찾지 못했어요.");
    const [rows] = await pool.execute("SELECT * FROM beans WHERE id = ?", [beanId]);
    return json(res, 200, { bean: mapBean(rows[0]) });
  }

  const adminLinkMatch = path.match(/^\/api\/admin\/cafes\/(\d+)\/beans\/(\d+)$/);
  if (adminLinkMatch && ["PUT", "DELETE"].includes(req.method)) {
    requireRole(user, "admin");
    const cafeId = positiveId(adminLinkMatch[1], "카페");
    const beanId = positiveId(adminLinkMatch[2], "원두");
    if (req.method === "PUT") {
      const [entities] = await pool.execute(
        "SELECT c.id FROM cafes c JOIN beans b ON b.id = ? WHERE c.id = ? LIMIT 1",
        [beanId, cafeId],
      );
      if (!entities[0]) throw new HttpError(404, "카페 또는 상품을 찾지 못했어요.");
      await pool.execute(
        `INSERT INTO cafe_beans (cafe_id, bean_id, status) VALUES (?, ?, 'active')
         ON DUPLICATE KEY UPDATE status = 'active'`,
        [cafeId, beanId],
      );
      return json(res, 200, { linked: true });
    }
    await pool.execute("UPDATE cafe_beans SET status = 'inactive' WHERE cafe_id = ? AND bean_id = ?", [cafeId, beanId]);
    return json(res, 200, { linked: false });
  }

  if (path === "/api/admin/payments" && req.method === "GET") {
    requireRole(user, "admin");
    const status = url.searchParams.get("status");
    const search = optionalText(url.searchParams.get("search"), "검색어", 120);
    const filters = [];
    const values = [];
    if (["pending", "approved", "cancelled", "refund_requested", "refunded", "failed"].includes(status)) {
      filters.push("p.status = ?");
      values.push(status);
    }
    if (search) {
      filters.push("(p.order_reference LIKE ? OR p.provider_transaction_id LIKE ? OR u.email LIKE ?)");
      values.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const [rows] = await pool.execute(
      `SELECT p.id, p.order_reference, p.provider, p.provider_transaction_id, p.amount_krw, p.status,
       p.admin_note, p.created_at, p.updated_at, u.email AS customer_email
       FROM payments p LEFT JOIN users u ON u.id = p.customer_user_id
       ${where} ORDER BY p.created_at DESC LIMIT 200`,
      values,
    );
    return json(res, 200, { payments: rows.map((row) => ({
      id: String(row.id),
      orderReference: row.order_reference,
      provider: row.provider,
      transactionId: row.provider_transaction_id,
      amount: Number(row.amount_krw),
      status: row.status,
      note: row.admin_note,
      customerEmail: row.customer_email || "",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })), gatewayConfigured: false });
  }

  const adminPaymentMatch = path.match(/^\/api\/admin\/payments\/(\d+)$/);
  if (adminPaymentMatch && req.method === "PATCH") {
    requireRole(user, "admin");
    const paymentId = positiveId(adminPaymentMatch[1], "결제");
    const body = await requestBody(req);
    const note = optionalText(body.note, "관리자 메모", 1000);
    const [result] = await pool.execute("UPDATE payments SET admin_note = ? WHERE id = ?", [note, paymentId]);
    if (!result.affectedRows) throw new HttpError(404, "결제 기록을 찾지 못했어요.");
    return json(res, 200, { id: String(paymentId), note });
  }

  throw new HttpError(404, "요청한 정보를 찾지 못했어요.");
}

const server = createServer(async (req, res) => {
  try {
    await handleApi(req, res);
  } catch (error) {
    const status = error instanceof HttpError ? error.status : error.code === "ER_DUP_ENTRY" ? 409 : 500;
    if (status >= 500) console.error(`[api] ${req.method} ${req.url}:`, error.message);
    const message = error instanceof HttpError
      ? error.message
      : status === 409
        ? "이미 등록된 정보예요. 목록을 새로고침해 주세요."
        : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
    if (res.headersSent) return res.destroy();
    return json(res, status, { error: message });
  }
});

async function ensureAdminLoginSchema() {
  const [columns] = await pool.execute(
    "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'login_id' LIMIT 1",
  );
  if (!columns.length) await pool.query("ALTER TABLE users ADD COLUMN login_id VARCHAR(64) NULL AFTER email");

  const [indexes] = await pool.execute(
    "SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'users_login_id_unique' LIMIT 1",
  );
  if (!indexes.length) await pool.query("CREATE UNIQUE INDEX users_login_id_unique ON users (login_id)");
}

async function ensureCustomerPreferencesSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS customer_preferences (
    user_id BIGINT UNSIGNED NOT NULL,
    coffee_tastes JSON NOT NULL,
    cafe_atmospheres JSON NOT NULL,
    completed TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT customer_preferences_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

async function ensureOwnerBusinessDocumentSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS owner_business_documents (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_size INT UNSIGNED NOT NULL,
    file_content MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY owner_business_documents_user_unique (user_id),
    CONSTRAINT owner_business_documents_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

async function ensureCafeCrowdSettingsSchema() {
  const columns = [
    ["table_count", "SMALLINT UNSIGNED NULL AFTER longitude"],
    ["crowd_multiplier", "TINYINT UNSIGNED NOT NULL DEFAULT 2 AFTER table_count"],
  ];
  for (const [columnName, definition] of columns) {
    const [rows] = await pool.execute(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cafes' AND COLUMN_NAME = ? LIMIT 1",
      [columnName],
    );
    if (!rows.length) await pool.query(`ALTER TABLE cafes ADD COLUMN ${columnName} ${definition}`);
  }
}

async function ensureCrowdReportSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS crowd_reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    kakao_place_id VARCHAR(64) NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    crowd_level ENUM('calm', 'moderate', 'busy') NOT NULL,
    location_verified_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY crowd_reports_user_place_unique (user_id, kakao_place_id),
    KEY crowd_reports_place_time (kakao_place_id, created_at),
    CONSTRAINT crowd_reports_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  const [locationMarkerColumns] = await pool.execute(
    "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crowd_reports' AND COLUMN_NAME = 'location_verified_at' LIMIT 1",
  );
  if (!locationMarkerColumns.length) await pool.query("ALTER TABLE crowd_reports ADD COLUMN location_verified_at DATETIME(3) NULL AFTER crowd_level");
  await ensureCafeCrowdSettingsSchema();
}

async function ensureCafeMenusSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS cafe_menus (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    cafe_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(120) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT '',
    description TEXT NOT NULL,
    price_krw INT UNSIGNED NULL,
    image_mime_type VARCHAR(100) NULL,
    image_content MEDIUMBLOB NULL,
    status ENUM('published', 'hidden', 'inactive') NOT NULL DEFAULT 'published',
    sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY cafe_menus_public_order (cafe_id, status, sort_order, name),
    CONSTRAINT cafe_menus_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

async function ensureCafeBannerAdsSchema() {
  const definition = [
    "CREATE TABLE IF NOT EXISTS cafe_banner_ads (",
    "  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,",
    "  cafe_id BIGINT UNSIGNED NOT NULL,",
    "  requested_by BIGINT UNSIGNED NOT NULL,",
    "  image_mime_type VARCHAR(100) NOT NULL,",
    "  image_width SMALLINT UNSIGNED NOT NULL,",
    "  image_height SMALLINT UNSIGNED NOT NULL,",
    "  image_content MEDIUMBLOB NOT NULL,",
    "  status ENUM('pending', 'approved', 'rejected', 'inactive') NOT NULL DEFAULT 'pending',",
    "  review_note VARCHAR(500) NOT NULL DEFAULT '',",
    "  reviewed_by BIGINT UNSIGNED NULL,",
    "  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,",
    "  reviewed_at TIMESTAMP NULL,",
    "  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,",
    "  PRIMARY KEY (id),",
    "  KEY cafe_banner_ads_review_queue (status, requested_at),",
    "  KEY cafe_banner_ads_cafe_status (cafe_id, status, id),",
    "  KEY cafe_banner_ads_requester (requested_by, requested_at),",
    "  CONSTRAINT cafe_banner_ads_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE,",
    "  CONSTRAINT cafe_banner_ads_requester_fk FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,",
    "  CONSTRAINT cafe_banner_ads_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL",
    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci",
  ].join("\n");
  await pool.query(definition);
}

async function ensureCustomerReviewsSchema() {
  const definition = [
    "CREATE TABLE IF NOT EXISTS customer_reviews (",
    "  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,",
    "  user_id BIGINT UNSIGNED NOT NULL,",
    "  target_type ENUM('cafe', 'bean', 'menu') NOT NULL,",
    "  target_id VARCHAR(64) NOT NULL,",
    "  target_name VARCHAR(180) NOT NULL,",
    "  rating TINYINT UNSIGNED NOT NULL,",
    "  content VARCHAR(1000) NOT NULL,",
    "  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,",
    "  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,",
    "  PRIMARY KEY (id),",
    "  UNIQUE KEY customer_reviews_user_target_unique (user_id, target_type, target_id),",
    "  KEY customer_reviews_target_latest (target_type, target_id, created_at, id),",
    "  CONSTRAINT customer_reviews_rating_check CHECK (rating BETWEEN 1 AND 5),",
    "  CONSTRAINT customer_reviews_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE",
    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci",
  ].join("\n");
  await pool.query(definition);
}

async function ensurePaymentsSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS payments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_reference VARCHAR(120) NOT NULL,
    customer_user_id BIGINT UNSIGNED NULL,
    provider VARCHAR(80) NOT NULL,
    provider_transaction_id VARCHAR(180) NOT NULL,
    amount_krw INT UNSIGNED NOT NULL,
    status ENUM('pending', 'approved', 'cancelled', 'refund_requested', 'refunded', 'failed') NOT NULL,
    admin_note VARCHAR(1000) NOT NULL DEFAULT '',
    provider_payload JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY payments_provider_transaction_unique (provider, provider_transaction_id),
    KEY payments_status_created (status, created_at),
    KEY payments_order_reference (order_reference),
    CONSTRAINT payments_customer_fk FOREIGN KEY (customer_user_id) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

async function ensureRoadmapSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS cafe_profile_changes (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    cafe_id BIGINT UNSIGNED NOT NULL,
    requested_by BIGINT UNSIGNED NOT NULL,
    intro TEXT NOT NULL,
    opening_hours JSON NULL,
    tags JSON NULL,
    atmosphere_tags JSON NULL,
    status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    review_note VARCHAR(500) NOT NULL DEFAULT '',
    reviewed_by BIGINT UNSIGNED NULL,
    requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY cafe_profile_changes_pending (cafe_id, status, id),
    KEY cafe_profile_changes_requester (requested_by, requested_at),
    CONSTRAINT cafe_profile_changes_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE,
    CONSTRAINT cafe_profile_changes_requester_fk FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT cafe_profile_changes_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);

  const columns = [
    ["cafes", "atmosphere_tags", "JSON NULL AFTER tags"],
    ["cafe_profile_changes", "atmosphere_tags", "JSON NULL AFTER tags"],
    ["beans", "product_type", "ENUM('beans', 'cold_brew') NOT NULL DEFAULT 'beans' AFTER name"],
    ["beans", "description", "TEXT NULL AFTER roaster"],
    ["beans", "aroma", "VARCHAR(500) NOT NULL DEFAULT '' AFTER description"],
    ["beans", "flavor", "VARCHAR(500) NOT NULL DEFAULT '' AFTER aroma"],
    ["beans", "volume_ml", "INT UNSIGNED NULL AFTER weight_grams"],
  ];
  for (const [tableName, columnName, definition] of columns) {
    const [rows] = await pool.execute(
      "SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1",
      [tableName, columnName],
    );
    if (!rows.length) await pool.query(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
  const [descriptionColumns] = await pool.execute(
    "SELECT DATA_TYPE, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'beans' AND COLUMN_NAME = 'description' LIMIT 1",
  );
  if (descriptionColumns[0]?.IS_NULLABLE === "YES") {
    await pool.execute("UPDATE beans SET description = '' WHERE description IS NULL");
  }
  if (descriptionColumns[0]?.DATA_TYPE !== "text" || descriptionColumns[0]?.IS_NULLABLE !== "NO") {
    await pool.query("ALTER TABLE beans MODIFY COLUMN description TEXT NOT NULL");
  }

  await pool.query(`CREATE TABLE IF NOT EXISTS cafe_images (
    cafe_id BIGINT UNSIGNED NOT NULL,
    image_position TINYINT UNSIGNED NOT NULL,
    image_mime_type VARCHAR(100) NOT NULL,
    image_content MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (cafe_id, image_position),
    CONSTRAINT cafe_images_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  await pool.query(`CREATE TABLE IF NOT EXISTS cafe_profile_change_images (
    profile_change_id BIGINT UNSIGNED NOT NULL,
    image_position TINYINT UNSIGNED NOT NULL,
    image_mime_type VARCHAR(100) NOT NULL,
    image_content MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (profile_change_id, image_position),
    CONSTRAINT cafe_profile_change_images_change_fk FOREIGN KEY (profile_change_id) REFERENCES cafe_profile_changes (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  await pool.query(`CREATE TABLE IF NOT EXISTS cafe_reservations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_user_id BIGINT UNSIGNED NOT NULL,
    cafe_id BIGINT UNSIGNED NOT NULL,
    pickup_at DATETIME NOT NULL,
    customer_note VARCHAR(1000) NOT NULL DEFAULT '',
    owner_note VARCHAR(1000) NOT NULL DEFAULT '',
    total_krw INT UNSIGNED NOT NULL,
    status ENUM('requested', 'accepted', 'declined', 'ready', 'completed', 'cancelled') NOT NULL DEFAULT 'requested',
    payment_status ENUM('not_configured', 'pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'not_configured',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY cafe_reservations_customer_created (customer_user_id, created_at),
    KEY cafe_reservations_cafe_status (cafe_id, status, pickup_at),
    CONSTRAINT cafe_reservations_customer_fk FOREIGN KEY (customer_user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT cafe_reservations_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  await pool.query(`CREATE TABLE IF NOT EXISTS cafe_reservation_items (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    reservation_id BIGINT UNSIGNED NOT NULL,
    product_id BIGINT UNSIGNED NULL,
    product_type ENUM('beans', 'cold_brew') NOT NULL,
    product_name VARCHAR(180) NOT NULL,
    package_amount INT UNSIGNED NULL,
    package_unit ENUM('g', 'ml') NULL,
    quantity SMALLINT UNSIGNED NOT NULL,
    unit_price_krw INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY cafe_reservation_items_product (product_id),
    CONSTRAINT cafe_reservation_items_reservation_fk FOREIGN KEY (reservation_id) REFERENCES cafe_reservations (id) ON DELETE CASCADE,
    CONSTRAINT cafe_reservation_items_product_fk FOREIGN KEY (product_id) REFERENCES beans (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

async function ensureAdmin() {
  const loginId = normalizeAdminId(process.env.ADMIN_ID);
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD || "";
  const [rows] = await pool.execute("SELECT id, role FROM users WHERE email = ? LIMIT 1", [email]);
  if (rows[0]) {
    if (rows[0].role !== "admin") throw new Error("ADMIN_EMAIL already belongs to a non-admin account.");
    const [matches] = await pool.execute("SELECT id FROM users WHERE login_id = ? LIMIT 1", [loginId]);
    if (matches[0] && String(matches[0].id) !== String(rows[0].id)) throw new Error("ADMIN_ID is already in use by another account.");
    await pool.execute("UPDATE users SET login_id = ? WHERE id = ?", [loginId, rows[0].id]);
    return;
  }
  const [matches] = await pool.execute("SELECT id FROM users WHERE login_id = ? LIMIT 1", [loginId]);
  if (matches.length) throw new Error("ADMIN_ID is already in use by another account.");
  const passwordHash = await passwordDigest(password);
  await pool.execute(
    "INSERT INTO users (email, login_id, password_hash, display_name, role, status) VALUES (?, ?, ?, 'BEANMAP 관리자', 'admin', 'active')",
    [email, loginId, passwordHash],
  );
}

async function start() {
  if (!process.env.ADMIN_ID || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw new Error("Set ADMIN_ID, ADMIN_EMAIL, and ADMIN_PASSWORD before starting the API.");
  }
  if (process.env.NODE_ENV === "production" && !cookieSecure) {
    console.warn("[api] COOKIE_SECURE=false; set COOKIE_SECURE=true when serving this API over HTTPS.");
  }
  await pool.query("SELECT 1");
  await ensureAdminLoginSchema();
  await ensureCustomerPreferencesSchema();
  await ensureOwnerBusinessDocumentSchema();
  await ensureCrowdReportSchema();
  await ensureCafeMenusSchema();
  await ensureCafeBannerAdsSchema();
  await ensureCustomerReviewsSchema();
  await ensurePaymentsSchema();
  await ensureRoadmapSchema();
  await pool.query("DELETE FROM crowd_reports WHERE created_at < UTC_TIMESTAMP() - INTERVAL 90 DAY");
  await pool.query("DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP()");
  await ensureAdmin();
  server.listen(port, "0.0.0.0", () => console.log(`[api] listening on 0.0.0.0:${port}`));
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await pool.end();
    process.exit(0);
  });
}

start().catch(async (error) => {
  console.error("[api] startup failed:", error.message);
  await pool.end();
  process.exit(1);
});
