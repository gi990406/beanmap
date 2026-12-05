package com.beanmap.android.data

import org.json.JSONArray
import org.json.JSONObject

data class Customer(
    val id: String,
    val name: String,
    val email: String,
    val role: String,
)

data class CafePlace(
    val placeId: String,
    val name: String,
    val category: String,
    val address: String,
    val roadAddress: String,
    val phone: String,
    val latitude: Double?,
    val longitude: Double?,
    val placeUrl: String,
    val ownerCafeId: String? = null,
    val description: String = "",
    val openingHours: String = "",
    val atmosphereTags: List<String> = emptyList(),
    val beans: List<BeanProduct> = emptyList(),
    val menus: List<CafeMenu> = emptyList(),
)

data class CafeMenu(
    val id: String,
    val name: String,
    val category: String,
    val description: String,
    val price: Int?,
)

data class BeanProduct(
    val id: String,
    val name: String,
    val type: String,
    val roaster: String,
    val description: String,
    val aroma: String,
    val flavor: String,
    val notes: String,
    val origin: String,
    val process: String,
    val roastProfile: String,
    val weightGrams: Int?,
    val volumeMl: Int?,
    val price: Int?,
    val imageUrl: String,
    val cafes: List<CafePlace>,
)

data class CrowdStatus(
    val level: String?,
    val source: String?,
    val reportCount: Int,
    val presenceCount: Int,
    val updatedAt: String?,
    val tableCount: Int?,
    val crowdMultiplier: Int?,
    val thresholdReached: Boolean,
)

data class CafeBanner(val cafe: CafePlace, val imageUrl: String)

data class ReservationLine(val id: String, val productName: String, val quantity: Int, val unitPrice: Int)

data class PickupReservation(
    val id: String,
    val cafeId: String,
    val cafeName: String,
    val pickupAt: String,
    val total: Int,
    val status: String,
    val items: List<ReservationLine>,
)

data class CustomerPreferences(
    val coffeeTastes: List<String> = emptyList(),
    val cafeAtmospheres: List<String> = emptyList(),
    val completed: Boolean = false,
)

data class Catalog(
    val cafes: List<CafePlace>,
    val beans: List<BeanProduct>,
    val banners: List<CafeBanner>,
)

data class CartEntry(val product: BeanProduct, val quantity: Int)

private fun JSONObject.text(key: String, fallback: String = ""): String {
    if (isNull(key)) return fallback
    val value = optString(key, fallback)
    return if (value == "null") fallback else value
}

private fun JSONObject.numberOrNull(key: String): Double? =
    if (isNull(key)) null else optDouble(key).takeIf { it.isFinite() }

private fun JSONObject.intOrNull(key: String): Int? = numberOrNull(key)?.toInt()

private fun JSONObject.stringList(key: String): List<String> = buildList {
    val values = optJSONArray(key) ?: return@buildList
    for (index in 0 until values.length()) values.optString(index).takeIf(String::isNotBlank)?.let(::add)
}

private fun JSONObject.objectList(key: String): List<JSONObject> = buildList {
    val values = optJSONArray(key) ?: return@buildList
    for (index in 0 until values.length()) values.optJSONObject(index)?.let(::add)
}

fun JSONObject.toKakaoPlace(): CafePlace = CafePlace(
    placeId = text("id"),
    name = text("place_name", "카페 이름 정보 없음"),
    category = text("category_name").substringAfterLast(" > ").ifBlank { "카페" },
    address = text("address_name"),
    roadAddress = text("road_address_name"),
    phone = text("phone"),
    latitude = text("y").toDoubleOrNull(),
    longitude = text("x").toDoubleOrNull(),
    placeUrl = text("place_url"),
)

fun JSONObject.toCafeProfile(): CafePlace = CafePlace(
    placeId = text("kakaoPlaceId"),
    name = text("name", "카페 이름 정보 없음"),
    category = text("category", "카페").substringAfterLast(" > "),
    address = text("address"),
    roadAddress = text("roadAddress"),
    phone = text("phone"),
    latitude = numberOrNull("latitude"),
    longitude = numberOrNull("longitude"),
    placeUrl = text("placeUrl"),
    ownerCafeId = text("id").takeIf(String::isNotBlank),
    description = text("description"),
    openingHours = text("openingHours"),
    atmosphereTags = stringList("atmosphereTags"),
    beans = objectList("beans").map(JSONObject::toBeanProduct),
    menus = objectList("menus").map(JSONObject::toCafeMenu),
)

fun JSONObject.toBeanProduct(): BeanProduct = BeanProduct(
    id = text("id"),
    name = text("name", "상품 이름 정보 없음"),
    type = text("productType", "beans"),
    roaster = text("roaster"),
    description = text("description"),
    aroma = text("aroma"),
    flavor = text("flavor"),
    notes = text("notes"),
    origin = text("origin"),
    process = text("process"),
    roastProfile = text("roastProfile"),
    weightGrams = intOrNull("weightGrams"),
    volumeMl = intOrNull("volumeMl"),
    price = intOrNull("price"),
    imageUrl = text("image"),
    cafes = objectList("cafes").map(JSONObject::toCafeProfile),
)

private fun JSONObject.toCafeMenu() = CafeMenu(
    id = text("id"),
    name = text("name"),
    category = text("category"),
    description = text("description"),
    price = intOrNull("price"),
)

fun JSONObject.toCrowdStatus(): CrowdStatus = CrowdStatus(
    level = text("level").takeIf(String::isNotBlank),
    source = text("source").takeIf(String::isNotBlank),
    reportCount = optInt("reportCount"),
    presenceCount = optInt("presenceCount"),
    updatedAt = text("updatedAt").takeIf(String::isNotBlank),
    tableCount = intOrNull("tableCount"),
    crowdMultiplier = intOrNull("crowdMultiplier"),
    thresholdReached = optBoolean("thresholdReached"),
)

fun JSONObject.toCustomer(): Customer? {
    if (isNull("id")) return null
    return Customer(text("id"), text("name"), text("email"), text("role"))
}

fun JSONObject.toCustomerPreferences(): CustomerPreferences = CustomerPreferences(
    coffeeTastes = stringList("coffeeTastes"),
    cafeAtmospheres = stringList("cafeAtmospheres"),
    completed = optBoolean("completed"),
)

fun JSONObject.toPickupReservation(): PickupReservation = PickupReservation(
    id = text("id"),
    cafeId = text("cafeId"),
    cafeName = text("cafeName", "카페"),
    pickupAt = text("pickupAt"),
    total = optInt("total"),
    status = text("status"),
    items = objectList("items").map { item ->
        ReservationLine(
            id = item.text("id"),
            productName = item.text("productName", item.text("name", "상품")),
            quantity = item.optInt("quantity", 1),
            unitPrice = item.optInt("unitPrice"),
        )
    },
)

fun JSONObject.toCafeBanner(): CafeBanner {
    val cafeJson = optJSONObject("cafe") ?: JSONObject()
    return CafeBanner(cafeJson.toCafeProfile(), text("imageUrl"))
}

fun JSONArray.jsonObjects(): List<JSONObject> = buildList {
    for (index in 0 until length()) optJSONObject(index)?.let(::add)
}
