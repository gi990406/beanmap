package com.beanmap.android.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

class BeanmapRepository(context: Context) {
    private val api = ApiClient(context)

    suspend fun loadCatalog(): Catalog {
        val cafeResponse = api.request("/cafes")
        val beanResponse = api.request("/beans")
        val bannerResponse = api.request("/banners")
        return Catalog(
            cafes = cafeResponse.optJSONArray("cafes").jsonObjects().map(JSONObject::toCafeProfile),
            beans = beanResponse.optJSONArray("beans").jsonObjects().map(JSONObject::toBeanProduct),
            banners = bannerResponse.optJSONArray("banners").jsonObjects().map(JSONObject::toCafeBanner),
        )
    }

    suspend fun searchPlaces(query: String, latitude: Double?, longitude: Double?, page: Int = 1): List<CafePlace> {
        val encodedQuery = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name())
        val location = if (latitude != null && longitude != null) "&x=$longitude&y=$latitude" else ""
        val response = api.request("/places/search?query=$encodedQuery&page=$page$location")
        val places = response.optJSONArray("documents").jsonObjects().map(JSONObject::toKakaoPlace)
        if (places.isEmpty()) return emptyList()
        val ids = places.map(CafePlace::placeId).filter(String::isNotBlank)
        val encodedIds = URLEncoder.encode(ids.joinToString(","), StandardCharsets.UTF_8.name())
        val profiles = api.request("/cafes/by-place?placeIds=$encodedIds")
            .optJSONArray("cafes").jsonObjects().map(JSONObject::toCafeProfile).associateBy(CafePlace::placeId)
        return places.map { place ->
            val profile = profiles[place.placeId] ?: return@map place
            place.copy(
                ownerCafeId = profile.ownerCafeId,
                description = profile.description,
                openingHours = profile.openingHours,
                atmosphereTags = profile.atmosphereTags,
                beans = profile.beans,
                menus = profile.menus,
            )
        }
    }

    suspend fun loadCrowds(placeIds: List<String>): Map<String, CrowdStatus> {
        if (placeIds.isEmpty()) return emptyMap()
        val ids = URLEncoder.encode(placeIds.distinct().joinToString(","), StandardCharsets.UTF_8.name())
        val response = api.request("/crowd/status?placeIds=$ids")
        val crowds = response.optJSONObject("crowds") ?: return emptyMap()
        return buildMap {
            val keys = crowds.keys()
            while (keys.hasNext()) {
                val id = keys.next()
                crowds.optJSONObject(id)?.let { put(id, it.toCrowdStatus()) }
            }
        }
    }

    suspend fun currentCustomer(): Customer? = api.request("/auth/me").optJSONObject("user")?.toCustomer()

    suspend fun login(email: String, password: String): Customer? =
        api.request("/auth/login", "POST", JSONObject().put("email", email).put("password", password))
            .optJSONObject("user")?.toCustomer()

    suspend fun register(name: String, email: String, password: String): Customer? =
        api.request("/auth/register", "POST", JSONObject().put("name", name).put("email", email).put("password", password))
            .optJSONObject("user")?.toCustomer()

    suspend fun logout() {
        api.request("/auth/logout", "POST", JSONObject())
        api.clearSession()
    }

    suspend fun loadPreferences(): CustomerPreferences =
        api.request("/my/preferences").optJSONObject("preferences")?.toCustomerPreferences() ?: CustomerPreferences()

    suspend fun savePreferences(preferences: CustomerPreferences): CustomerPreferences {
        val body = JSONObject()
            .put("coffeeTastes", JSONArray(preferences.coffeeTastes))
            .put("cafeAtmospheres", JSONArray(preferences.cafeAtmospheres))
            .put("completed", preferences.completed)
        return api.request("/my/preferences", "PATCH", body)
            .optJSONObject("preferences")?.toCustomerPreferences() ?: preferences
    }

    suspend fun reportCrowd(place: CafePlace, level: String, latitude: Double, longitude: Double, accuracy: Float) {
        val body = JSONObject()
            .put("placeId", place.placeId)
            .put("level", level)
            .put("location", JSONObject().put("latitude", latitude).put("longitude", longitude).put("accuracy", accuracy.toDouble()))
            .put("placeLocation", JSONObject().put("latitude", place.latitude).put("longitude", place.longitude))
        api.request("/crowd/reports", "POST", body)
    }

    suspend fun loadReservations(): List<PickupReservation> =
        api.request("/my/reservations").optJSONArray("reservations").jsonObjects().map(JSONObject::toPickupReservation)

    suspend fun cancelReservation(id: String) {
        api.request("/my/reservations/$id", "PATCH", JSONObject().put("status", "cancelled"))
    }

    suspend fun createReservation(cafeId: String, pickupAt: String, note: String, items: List<Pair<String, Int>>) {
        val bodyItems = JSONArray().apply {
            items.forEach { (productId, quantity) -> put(JSONObject().put("productId", productId).put("quantity", quantity)) }
        }
        api.request(
            "/reservations",
            "POST",
            JSONObject().put("cafeId", cafeId.toLongOrNull()).put("pickupAt", pickupAt).put("note", note).put("items", bodyItems),
        )
    }
}

private fun JSONArray?.jsonObjects(): List<JSONObject> = this?.jsonObjects().orEmpty()
