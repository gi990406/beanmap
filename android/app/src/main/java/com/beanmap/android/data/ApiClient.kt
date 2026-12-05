package com.beanmap.android.data

import android.content.Context
import com.beanmap.android.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

class ApiException(message: String, val status: Int? = null) : Exception(message)

class ApiClient(context: Context) {
    private val preferences = context.applicationContext.getSharedPreferences("beanmap_session", Context.MODE_PRIVATE)
    private val baseUrl = BuildConfig.API_BASE_URL.trimEnd('/')

    init {
        val previousBase = preferences.getString("api_base_url", null)
        if (previousBase != null && previousBase != baseUrl) {
            preferences.edit().clear().apply()
        }
        preferences.edit().putString("api_base_url", baseUrl).apply()
    }

    suspend fun request(path: String, method: String = "GET", body: JSONObject? = null): JSONObject =
        withContext(Dispatchers.IO) {
            val connection = (URL(baseUrl + path).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 12_000
                readTimeout = 20_000
                setRequestProperty("Accept", "application/json")
                preferences.getString("session_token", null)?.let { token ->
                    val secure = preferences.getBoolean("session_secure", false)
                    if (!secure || baseUrl.startsWith("https://", ignoreCase = true)) {
                        setRequestProperty("Cookie", "beanmap_session=$token")
                    }
                }
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
            }
            try {
                if (body != null) connection.outputStream.use { stream ->
                    stream.write(body.toString().toByteArray(StandardCharsets.UTF_8))
                }
                val status = connection.responseCode
                val setCookie = connection.getHeaderField("Set-Cookie")
                if (setCookie != null) saveSessionCookie(setCookie)
                val stream = if (status in 200..299) connection.inputStream else connection.errorStream
                val rawBody = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()
                val response = if (rawBody.isBlank()) JSONObject() else runCatching { JSONObject(rawBody) }.getOrElse { JSONObject() }
                if (status !in 200..299) {
                    val fallback = when {
                        status >= 500 -> "서버에서 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요."
                        status == 401 -> "먼저 로그인해 주세요."
                        else -> "요청을 처리하지 못했어요."
                    }
                    throw ApiException(response.optString("error").ifBlank { fallback }, status)
                }
                response
            } catch (error: ApiException) {
                throw error
            } catch (_: Exception) {
                throw ApiException("BEANMAP 서버에 연결할 수 없어요. API 주소와 실행 상태를 확인해 주세요.")
            } finally {
                connection.disconnect()
            }
        }

    fun clearSession() {
        preferences.edit().remove("session_token").remove("session_expires_at").remove("session_secure").apply()
    }

    fun sessionIsSaved(): Boolean =
        preferences.getLong("session_expires_at", 0L) > System.currentTimeMillis() &&
            !preferences.getString("session_token", null).isNullOrBlank()

    private fun saveSessionCookie(header: String) {
        val pair = header.substringBefore(';')
        val token = pair.substringAfter('=', "").trim()
        val maxAge = Regex("(?i)(?:^|;)\\s*Max-Age=(\\d+)").find(header)?.groupValues?.getOrNull(1)?.toLongOrNull()
        if (token.isBlank() || maxAge == 0L) {
            clearSession()
            return
        }
        val expiry = System.currentTimeMillis() + (maxAge ?: 1_209_600L) * 1000L
        val secure = Regex("(?i)(?:^|;)\\s*Secure(?:;|$)").containsMatchIn(header)
        preferences.edit()
            .putString("session_token", token)
            .putLong("session_expires_at", expiry)
            .putBoolean("session_secure", secure)
            .apply()
    }
}
