package com.beanmap.android.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ElevatedButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.beanmap.android.data.BeanProduct
import com.beanmap.android.data.CafeBanner
import com.beanmap.android.data.CafePlace
import com.beanmap.android.data.CartEntry
import com.beanmap.android.data.CrowdStatus
import com.beanmap.android.data.Customer
import com.beanmap.android.data.CustomerPreferences
import com.beanmap.android.data.PickupReservation
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val pagePadding = PaddingValues(horizontal = 20.dp, vertical = 18.dp)
private val cardShape = RoundedCornerShape(16.dp)

private fun money(value: Int?): String = value?.let {
    "₩" + NumberFormat.getNumberInstance(Locale.KOREA).format(it)
} ?: "가격 정보 없음"

private fun productAmount(product: BeanProduct): String = if (product.type == "cold_brew") {
    product.volumeMl?.let { "${NumberFormat.getNumberInstance(Locale.KOREA).format(it)}ml" } ?: "용량 정보 없음"
} else {
    product.weightGrams?.let { "${NumberFormat.getNumberInstance(Locale.KOREA).format(it)}g" } ?: "중량 정보 없음"
}

private fun freshness(value: String?): String {
    if (value.isNullOrBlank()) return "최근 업데이트 정보 없음"
    val instant = runCatching { Instant.parse(value) }.getOrNull() ?: return "최근 업데이트 정보 있음"
    val minutes = ((System.currentTimeMillis() - instant.toEpochMilli()) / 60_000).coerceAtLeast(0)
    return when {
        minutes == 0L -> "방금 업데이트"
        minutes < 60 -> "${minutes}분 전"
        minutes < 24 * 60 -> "${minutes / 60}시간 전"
        else -> "${minutes / (24 * 60)}일 전"
    }
}

private fun crowdLabel(level: String?): String = when (level) {
    "calm" -> "여유"
    "moderate" -> "보통"
    "busy" -> "혼잡"
    else -> "정보 없음"
}

@Composable
private fun PageHeading(title: String, body: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        if (!body.isNullOrBlank()) Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun SectionHeading(title: String, action: String? = null, onAction: (() -> Unit)? = null) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
        if (action != null && onAction != null) TextButton(onClick = onAction) {
            Text(action)
            Icon(Icons.Default.ArrowForward, contentDescription = null, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun EmptyMessage(title: String, detail: String, action: String? = null, onAction: (() -> Unit)? = null) {
    Column(
        modifier = Modifier.fillMaxWidth().padding(vertical = 26.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Text(detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (action != null && onAction != null) OutlinedButton(onClick = onAction) { Text(action) }
    }
}

@Composable
fun HomeScreen(
    cafes: List<CafePlace>,
    beans: List<BeanProduct>,
    banners: List<CafeBanner>,
    loading: Boolean,
    error: String?,
    onSearch: () -> Unit,
    onOpenMarket: () -> Unit,
    onOpenCafe: (CafePlace) -> Unit,
    onOpenBean: (BeanProduct) -> Unit,
    onReload: () -> Unit,
) {
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(18.dp)) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("오늘은 어떤 커피를 만나볼까요?", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("카페를 찾고, 그곳에서 만난 원두를 확인해 보세요.", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(2.dp))
                Button(onClick = onSearch, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                    Icon(Icons.Default.Search, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("카페 찾기")
                }
            }
        }
        if (banners.isNotEmpty()) {
            item { SectionHeading("카페 소식") }
            items(banners, key = { "banner-${it.cafe.placeId}" }) { banner ->
                Surface(
                    onClick = { onOpenCafe(banner.cafe) },
                    shape = cardShape,
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                ) {
                    Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text("광고", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
                            Text(banner.cafe.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(banner.cafe.roadAddress.ifBlank { banner.cafe.address }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Icon(Icons.Default.ArrowForward, contentDescription = "카페 정보 보기")
                    }
                }
            }
        }
        item { SectionHeading("공개된 카페", "카페 찾기", onSearch) }
        if (loading) item { LoadingMessage("카페 정보를 불러오고 있어요") }
        else if (error != null && cafes.isEmpty()) item { EmptyMessage("카페 정보를 불러오지 못했어요", error, "다시 시도", onReload) }
        else if (cafes.isEmpty()) item { EmptyMessage("공개된 카페가 아직 없어요", "주변 카페는 카페 찾기에서 검색할 수 있어요.", "카페 찾아보기", onSearch) }
        else items(cafes.take(4), key = { "home-${it.placeId}" }) { cafe -> CafeRow(cafe, null, onClick = { onOpenCafe(cafe) }) }
        item { SectionHeading("카페에서 만난 커피", "마켓 보기", onAction = onOpenMarket) }
        if (beans.isEmpty() && !loading) item { Text("공개된 원두나 콜드브루 원액이 없어요.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        else items(beans.take(3), key = { "home-bean-${it.id}" }) { product -> BeanRow(product, onOpen = { onOpenBean(product) }) }
    }
}

@Composable
fun CafeSearchScreen(
    query: String,
    onQueryChange: (String) -> Unit,
    places: List<CafePlace>,
    crowds: Map<String, CrowdStatus>,
    center: MapCenter,
    loading: Boolean,
    error: String?,
    showMap: Boolean,
    favorites: Set<String>,
    onSearch: () -> Unit,
    onMapToggle: (Boolean) -> Unit,
    onMyLocation: () -> Unit,
    onMapError: (String) -> Unit,
    onOpenCafe: (CafePlace) -> Unit,
    onFavorite: (CafePlace) -> Unit,
    onRetry: () -> Unit,
) {
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { PageHeading("카페 찾기", "장소 이름이나 동네를 검색해 보세요.") }
        item {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = query,
                    onValueChange = onQueryChange,
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                    label = { Text("지역 또는 카페명") },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { onSearch() }),
                )
                IconButton(onClick = onMyLocation, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Default.MyLocation, contentDescription = "현재 위치에서 검색")
                }
            }
        }
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = showMap, onClick = { onMapToggle(true) }, label = { Text("지도") }, leadingIcon = if (showMap) ({ Icon(Icons.Default.LocationOn, null) }) else null)
                FilterChip(selected = !showMap, onClick = { onMapToggle(false) }, label = { Text("목록") })
                Spacer(Modifier.weight(1f))
                AssistChip(onClick = { onSearch() }, label = { Text("카페") }, leadingIcon = { Icon(Icons.Default.Storefront, null) })
            }
        }
        if (showMap) item {
            KakaoMapPanel(
                center = center,
                modifier = Modifier.fillMaxWidth().height(248.dp),
                onMapError = onMapError,
            )
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                SectionHeading(if (loading) "카페를 찾고 있어요" else "검색 결과 ${places.size}곳")
                Text("장소 이름과 주소는 카카오 장소 정보예요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (loading) item { LoadingMessage("카카오 장소 정보를 불러오고 있어요") }
        else if (error != null) item { EmptyMessage("검색을 완료하지 못했어요", error, "다시 검색", onRetry) }
        else if (places.isEmpty()) item { EmptyMessage("검색 결과가 없어요", "검색어를 바꾸거나 현재 위치에서 다시 찾아보세요.") }
        else items(places, key = { "place-${it.placeId}" }) { cafe ->
            CafeRow(
                cafe = cafe,
                crowd = crowds[cafe.placeId],
                onClick = { onOpenCafe(cafe) },
                isFavorite = favorites.contains(cafe.placeId),
                onFavorite = { onFavorite(cafe) },
            )
        }
    }
}

@Composable
fun CafeDetailScreen(
    cafe: CafePlace,
    crowd: CrowdStatus?,
    isFavorite: Boolean,
    account: Customer?,
    message: String?,
    onFavorite: () -> Unit,
    onReport: (String) -> Unit,
    onOpenBean: (BeanProduct) -> Unit,
    onLogin: () -> Unit,
) {
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(18.dp)) {
        item {
            Row(verticalAlignment = Alignment.Top) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text(cafe.category.ifBlank { "카페" }, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.tertiary)
                    Text(cafe.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text(cafe.roadAddress.ifBlank { cafe.address }.ifBlank { "주소 정보 없음" }, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onFavorite, modifier = Modifier.size(48.dp)) {
                    Icon(if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder, contentDescription = if (isFavorite) "찜 해제" else "카페 찜하기", tint = if (isFavorite) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        item { CrowdPanel(cafe, crowd, account, message, onReport, onLogin) }
        if (cafe.description.isNotBlank() || cafe.atmosphereTags.isNotEmpty()) item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionHeading("카페 소개")
                if (cafe.description.isNotBlank()) Text(cafe.description, style = MaterialTheme.typography.bodyLarge)
                if (cafe.atmosphereTags.isNotEmpty()) Text(cafe.atmosphereTags.joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.secondary)
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionHeading("장소 정보")
                DetailLine("주소", cafe.roadAddress.ifBlank { cafe.address }.ifBlank { "정보 없음" }, "카카오 장소 정보")
                DetailLine("전화번호", cafe.phone.ifBlank { "정보 없음" }, if (cafe.phone.isNotBlank()) "카카오 장소 정보" else null)
                if (cafe.openingHours.isNotBlank()) DetailLine("영업 정보", cafe.openingHours, "카페 공개 정보")
                if (cafe.placeUrl.isNotBlank()) Text("장소 정보는 Kakao 지도에서 확인할 수 있어요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (cafe.menus.isNotEmpty()) {
            item { SectionHeading("카페 메뉴") }
            items(cafe.menus, key = { "menu-${it.id}" }) { menu ->
                Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(menu.name, fontWeight = FontWeight.SemiBold)
                        Text(money(menu.price), color = MaterialTheme.colorScheme.tertiary)
                    }
                    if (menu.category.isNotBlank()) Text(menu.category, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (menu.description.isNotBlank()) Text(menu.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    HorizontalDivider(Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        } else item { EmptyMessage("공개된 메뉴가 없어요", "카페가 메뉴를 공개하면 여기에서 확인할 수 있어요.") }
        item { SectionHeading("이 카페의 커피") }
        if (cafe.beans.isEmpty()) item { Text("연결된 원두나 콜드브루가 없어요.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        else items(cafe.beans, key = { "cafe-bean-${it.id}" }) { product -> BeanRow(product, onOpen = { onOpenBean(product) }) }
        item {
            Text(
                "장소·주소·전화번호는 카카오 장소 정보이며, 소개·메뉴·원두 정보는 카페가 공개한 내용이에요.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun CrowdPanel(
    cafe: CafePlace,
    crowd: CrowdStatus?,
    account: Customer?,
    message: String?,
    onReport: (String) -> Unit,
    onLogin: () -> Unit,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = cardShape,
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("지금 혼잡도", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(color = if (crowd?.level == "busy") MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.secondaryContainer, shape = CircleShape) {
                    Text(crowdLabel(crowd?.level), modifier = Modifier.padding(horizontal = 13.dp, vertical = 7.dp), fontWeight = FontWeight.SemiBold)
                }
                Text(
                    when (crowd?.source) {
                        "reports" -> "최근 현장 제보 ${crowd.reportCount}건"
                        "presence" -> "위치 기반 추정 · 신호 ${crowd.presenceCount}건"
                        else -> "최근 혼잡도 정보 없음"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            Text(freshness(crowd?.updatedAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (crowd?.tableCount != null && crowd.crowdMultiplier != null) {
                Text("혼잡 기준 ${crowd.tableCount}개 × ${crowd.crowdMultiplier}명", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text("정확한 좌석 수가 아닌 최근 정보예요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (account?.role == "customer" && !cafe.ownerCafeId.isNullOrBlank()) {
                Text("카페 현장에서 혼잡도 제보", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Button(onClick = { onReport("calm") }, modifier = Modifier.weight(1f).heightIn(min = 48.dp), contentPadding = PaddingValues(horizontal = 7.dp, vertical = 8.dp)) { Text("여유") }
                    OutlinedButton(onClick = { onReport("moderate") }, modifier = Modifier.weight(1f).heightIn(min = 48.dp), contentPadding = PaddingValues(horizontal = 7.dp, vertical = 8.dp)) { Text("보통") }
                    OutlinedButton(onClick = { onReport("busy") }, modifier = Modifier.weight(1f).heightIn(min = 48.dp), contentPadding = PaddingValues(horizontal = 7.dp, vertical = 8.dp)) { Text("혼잡") }
                }
                Text("100m 이내, 위치 정확도 50m 이내에서만 제보할 수 있어요. 좌표는 현장 확인 후 저장하지 않아요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else if (account?.role == "customer") {
                Text("공개 승인된 BEANMAP 카페에서만 혼잡도를 제보할 수 있어요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                Text("로그인한 일반 회원만 현장 제보를 할 수 있어요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(onClick = onLogin, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("로그인하기") }
            }
            if (!message.isNullOrBlank()) Text(message, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
fun BeanMarketScreen(
    beans: List<BeanProduct>,
    cart: Map<String, Int>,
    onAdd: (BeanProduct) -> Unit,
    onOpen: (BeanProduct) -> Unit,
) {
    var query by rememberSaveable { mutableStateOf("") }
    var type by rememberSaveable { mutableStateOf("all") }
    val visible = beans.filter { product ->
        val typeMatches = type == "all" || product.type == type
        val textMatches = listOf(product.name, product.roaster, product.description, product.aroma, product.flavor, product.notes).joinToString(" ").contains(query.trim(), ignoreCase = true)
        typeMatches && textMatches
    }
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { PageHeading("커피 마켓", "카페가 공개한 원두와 콜드브루 원액이에요.") }
        item {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                label = { Text("상품, 로스터리, 향미 검색") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
            )
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = type == "all", onClick = { type = "all" }, label = { Text("전체") })
                FilterChip(selected = type == "beans", onClick = { type = "beans" }, label = { Text("원두") })
                FilterChip(selected = type == "cold_brew", onClick = { type = "cold_brew" }, label = { Text("콜드브루") })
            }
        }
        item { SectionHeading(if (query.isBlank()) "공개된 상품 ${visible.size}종" else "검색 결과 ${visible.size}종") }
        if (visible.isEmpty()) item { EmptyMessage(if (beans.isEmpty()) "공개된 상품이 없어요" else "검색 결과가 없어요", "상품명, 로스터리, 설명과 향미를 다시 확인해 보세요.") }
        else items(visible, key = { "market-${it.id}" }) { product ->
            BeanRow(product, onOpen = { onOpen(product) }, onAdd = { onAdd(product) }, quantity = cart[product.id] ?: 0)
        }
        item { Text("상품 설명과 가격은 점주가 공개한 정보예요. 현장 수령 예약 요청은 결제사 연동 없이 접수됩니다.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
fun BeanDetailScreen(
    product: BeanProduct,
    inCart: Int,
    onAdd: () -> Unit,
    onCafe: (CafePlace) -> Unit,
) {
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(18.dp)) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(if (product.type == "cold_brew") "콜드브루 원액" else "원두", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.tertiary)
                Text(product.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                if (product.roaster.isNotBlank()) Text(product.roaster, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(product.flavor.ifBlank { product.notes }.ifBlank { "향미 정보 없음" }, style = MaterialTheme.typography.bodyLarge)
            }
        }
        item {
            Surface(color = MaterialTheme.colorScheme.tertiaryContainer, shape = cardShape) {
                Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(money(product.price), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(productAmount(product), style = MaterialTheme.typography.bodyMedium)
                    }
                    Button(onClick = onAdd, enabled = product.price != null && product.cafes.isNotEmpty(), modifier = Modifier.heightIn(min = 48.dp)) {
                        Icon(Icons.Default.ShoppingBag, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text(if (inCart > 0) "담기 $inCart" else "장바구니 담기")
                    }
                }
            }
        }
        if (product.description.isNotBlank()) item { Text(product.description, style = MaterialTheme.typography.bodyLarge) }
        item { SectionHeading("상품 정보") }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                if (product.aroma.isNotBlank()) DetailLine("향", product.aroma)
                if (product.origin.isNotBlank()) DetailLine("원산지", product.origin)
                if (product.process.isNotBlank()) DetailLine("가공", product.process)
                if (product.roastProfile.isNotBlank()) DetailLine("로스팅", product.roastProfile)
                if (product.flavor.isNotBlank()) DetailLine("향미", product.flavor)
                DetailLine(if (product.type == "cold_brew") "용량" else "중량", productAmount(product))
                if (product.cafes.isEmpty()) Text("공개 카페 연결 정보가 없어요.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        item { SectionHeading("이 상품을 만날 수 있는 카페") }
        if (product.cafes.isEmpty()) item { Text("상품을 공개한 카페 정보가 없어요.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        else items(product.cafes, key = { "bean-cafe-${it.placeId}" }) { cafe -> CafeRow(cafe, null, onClick = { onCafe(cafe) }) }
        item { Text("상품 종류와 가격은 점주가 공개한 정보예요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
fun ReservationsScreen(
    account: Customer?,
    reservations: List<PickupReservation>,
    reservationsLoading: Boolean,
    reservationError: String?,
    cart: List<CartEntry>,
    favoriteCafes: List<CafePlace>,
    reservationBusy: Boolean,
    onOpenBeans: () -> Unit,
    onGoMy: () -> Unit,
    onRefresh: () -> Unit,
    onCancel: (String) -> Unit,
    onRemoveCart: (String) -> Unit,
    onOpenCafe: (CafePlace) -> Unit,
    onQuantity: (String, Int) -> Unit,
    onCreateReservation: (String, String, String, List<Pair<String, Int>>) -> Unit,
) {
    var showBooking by rememberSaveable { mutableStateOf(false) }
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item { PageHeading("예약 · 대기", "카페 상품을 현장 수령으로 예약하고 진행 상태를 확인해요.") }
        item {
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = cardShape, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("카페에서 만나 받아 가세요", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                    Text("상품을 고른 뒤 카페와 방문 시간을 정해 예약 요청을 보내세요. 결제와 실시간 대기는 아직 연결되지 않았어요.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedButton(onClick = onOpenBeans, modifier = Modifier.heightIn(min = 48.dp)) { Text("상품 둘러보기") }
                }
            }
        }
        if (cart.isNotEmpty()) {
            item { SectionHeading("장바구니 ${cart.sumOf { it.quantity }}개") }
            items(cart, key = { "cart-${it.product.id}" }) { entry -> CartRow(entry, onQuantity, onRemoveCart) }
            item {
                Button(
                    onClick = { if (account?.role == "customer") showBooking = true else onGoMy() },
                    enabled = !reservationBusy && cart.any { it.product.price != null && it.product.cafes.any { cafe -> !cafe.ownerCafeId.isNullOrBlank() } },
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) { Text(if (account?.role == "customer") "현장 수령 예약 요청" else "로그인하고 예약 요청") }
            }
        } else {
            item { EmptyMessage("장바구니가 비어 있어요", "마켓에서 카페 상품을 담으면 현장 수령을 예약할 수 있어요.", "상품 둘러보기", onOpenBeans) }
        }
        if (favoriteCafes.isNotEmpty()) {
            item { SectionHeading("찜한 카페") }
            items(favoriteCafes, key = { "favorite-${it.placeId}" }) { CafeRow(it, null, onClick = { onOpenCafe(it) }) }
        }
        item { SectionHeading("내 예약") }
        if (reservationsLoading) item { LoadingMessage("예약 정보를 불러오고 있어요") }
        else if (reservationError != null) item { EmptyMessage("예약 정보를 불러오지 못했어요", reservationError, "다시 불러오기", onRefresh) }
        else if (reservations.isEmpty()) item { Text("예약 내역이 없어요.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        else items(reservations, key = { "reservation-${it.id}" }) { reservation -> ReservationRow(reservation, onCancel) }
    }

    if (showBooking) {
        PickupBookingDialog(
            cart = cart,
            busy = reservationBusy,
            onDismiss = { showBooking = false },
            onConfirm = { cafeId, pickupAt, note, items ->
                showBooking = false
                onCreateReservation(cafeId, pickupAt, note, items)
            },
        )
    }
}

@Composable
private fun PickupBookingDialog(
    cart: List<CartEntry>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (String, String, String, List<Pair<String, Int>>) -> Unit,
) {
    val context = LocalContext.current
    val availableCafes = cart.flatMap { it.product.cafes }.filter { !it.ownerCafeId.isNullOrBlank() }.distinctBy { it.ownerCafeId }
    var cafeId by rememberSaveable { mutableStateOf(availableCafes.firstOrNull()?.ownerCafeId.orEmpty()) }
    var cafeMenuOpen by remember { mutableStateOf(false) }
    var note by rememberSaveable { mutableStateOf("") }
    var pickupAt by remember { mutableStateOf(LocalDateTime.now().plusHours(1).withSecond(0).withNano(0)) }
    val selectedCafe = availableCafes.firstOrNull { it.ownerCafeId == cafeId }
    val lines = cart.filter { entry -> entry.product.cafes.any { it.ownerCafeId == cafeId } }
    val hasPrices = lines.isNotEmpty() && lines.all { it.product.price != null }
    val now = LocalDateTime.now()
    val validTime = !pickupAt.isBefore(now.plusMinutes(15)) && !pickupAt.isAfter(now.plusDays(30))
    val pickupFormatter = remember { DateTimeFormatter.ofPattern("M월 d일 (E) HH:mm", Locale.KOREAN) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("현장 수령 예약") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Box {
                    OutlinedButton(onClick = { cafeMenuOpen = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                        Text(selectedCafe?.name ?: "수령 카페 선택")
                    }
                    DropdownMenu(expanded = cafeMenuOpen, onDismissRequest = { cafeMenuOpen = false }) {
                        availableCafes.forEach { cafe ->
                            DropdownMenuItem(
                                text = { Text(cafe.name) },
                                onClick = { cafeId = cafe.ownerCafeId.orEmpty(); cafeMenuOpen = false },
                            )
                        }
                    }
                }
                OutlinedButton(
                    onClick = {
                        val datePicker = DatePickerDialog(
                            context,
                            { _, year, month, day ->
                                val selectedDate = LocalDate.of(year, month + 1, day).atTime(pickupAt.toLocalTime())
                                TimePickerDialog(
                                    context,
                                    { _, hour, minute -> pickupAt = selectedDate.withHour(hour).withMinute(minute) },
                                    pickupAt.hour,
                                    pickupAt.minute,
                                    true,
                                ).show()
                            },
                            pickupAt.year,
                            pickupAt.monthValue - 1,
                            pickupAt.dayOfMonth,
                        )
                        datePicker.datePicker.minDate = System.currentTimeMillis() + 15 * 60_000
                        datePicker.datePicker.maxDate = System.currentTimeMillis() + 30L * 24 * 60 * 60_000
                        datePicker.show()
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("수령 시간 · ${pickupAt.format(pickupFormatter)}") }
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it.take(1000) },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("요청 사항 · 선택") },
                    minLines = 2,
                    maxLines = 4,
                )
                Text(
                    if (hasPrices) "이번 요청 합계 ${money(lines.sumOf { (it.product.price ?: 0) * it.quantity })} · 결제는 아직 연결되지 않았어요."
                    else "선택한 카페에서 받을 수 있고 가격이 등록된 상품이 필요해요.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        confirmButton = {
            TextButton(
                enabled = !busy && hasPrices && selectedCafe != null && validTime,
                onClick = {
                    val timestamp = pickupAt.atZone(ZoneId.systemDefault()).toInstant().toString()
                    onConfirm(cafeId, timestamp, note, lines.map { it.product.id to it.quantity })
                },
            ) { Text(if (busy) "요청 중…" else "예약 요청") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("닫기") } },
    )
}

@Composable
private fun CartRow(entry: CartEntry, onQuantity: (String, Int) -> Unit, onRemove: (String) -> Unit) {
    Surface(shape = cardShape, color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(Icons.Default.ShoppingBag, contentDescription = null, tint = MaterialTheme.colorScheme.tertiary)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(entry.product.name, fontWeight = FontWeight.SemiBold)
                Text("${money(entry.product.price)} · ${productAmount(entry.product)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            IconButton(onClick = { onQuantity(entry.product.id, -1) }, modifier = Modifier.size(48.dp)) { Icon(Icons.Default.Remove, contentDescription = "수량 줄이기") }
            Text(entry.quantity.toString(), style = MaterialTheme.typography.titleMedium)
            IconButton(onClick = { onQuantity(entry.product.id, 1) }, modifier = Modifier.size(48.dp)) { Icon(Icons.Default.Add, contentDescription = "수량 늘리기") }
            TextButton(onClick = { onRemove(entry.product.id) }) { Text("삭제") }
        }
    }
}

@Composable
private fun ReservationRow(reservation: PickupReservation, onCancel: (String) -> Unit) {
    val status = when (reservation.status) {
        "requested" -> "카페 확인 대기"
        "accepted" -> "예약 확정"
        "declined" -> "예약 거절"
        "ready" -> "수령 준비 완료"
        "completed" -> "수령 완료"
        "cancelled" -> "취소됨"
        else -> "상태 확인"
    }
    val pickupTime = runCatching {
        Instant.parse(reservation.pickupAt).atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("yyyy년 M월 d일 HH:mm", Locale.KOREAN))
    }.getOrDefault(reservation.pickupAt)
    Surface(shape = cardShape, color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(reservation.cafeName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(status, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.secondary)
            }
            Text(pickupTime, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            reservation.items.forEach { item -> Text("${item.productName} · ${item.quantity}개", style = MaterialTheme.typography.bodySmall) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("합계 ${money(reservation.total)}")
                Text("선결제 미연동", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (reservation.status == "requested" || reservation.status == "accepted") {
                TextButton(onClick = { onCancel(reservation.id) }, modifier = Modifier.align(Alignment.End)) { Text("예약 취소") }
            }
        }
    }
}

@Composable
fun MyPage(
    account: Customer?,
    accountLoading: Boolean,
    accountBusy: Boolean,
    accountError: String?,
    preferences: CustomerPreferences,
    preferencesBusy: Boolean,
    preferencesError: String?,
    favorites: List<CafePlace>,
    onAccountSubmit: (String, String, String, Boolean) -> Unit,
    onLogout: () -> Unit,
    onSavePreferences: (CustomerPreferences) -> Unit,
    onOpenCafe: (CafePlace) -> Unit,
) {
    var registerMode by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var draft by remember { mutableStateOf(preferences) }
    LaunchedEffect(account?.id, preferences) { draft = preferences }
    LazyColumn(contentPadding = pagePadding, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item { PageHeading("마이 BEANMAP", "로그인하고 취향과 예약을 관리해 보세요.") }
        if (accountLoading) item { LoadingMessage("회원 정보를 확인하고 있어요") }
        else if (account == null) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (registerMode) OutlinedTextField(name, { name = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("이름") })
                    OutlinedTextField(email, { email = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("이메일") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next))
                    OutlinedTextField(password, { password = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("비밀번호") }, visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done))
                    if (registerMode) Text("8~12자이며 영문·숫자·특수문자를 하나씩 포함해 주세요.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (!accountError.isNullOrBlank()) Text(accountError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    Button(
                        onClick = { onAccountSubmit(name, email, password, registerMode) },
                        enabled = !accountBusy && email.isNotBlank() && password.isNotBlank() && (!registerMode || name.isNotBlank()),
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                    ) { Text(if (accountBusy) "처리 중…" else if (registerMode) "일반 회원 가입" else "로그인") }
                    TextButton(onClick = { registerMode = !registerMode; password = "" }, modifier = Modifier.align(Alignment.CenterHorizontally).heightIn(min = 48.dp)) {
                        Text(if (registerMode) "이미 계정이 있어요 · 로그인" else "처음이신가요? 일반 회원 가입")
                    }
                }
            }
        } else {
            item {
                Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = cardShape) {
                    Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Icon(Icons.Default.LocationOn, contentDescription = null, tint = MaterialTheme.colorScheme.secondary)
                        Column(Modifier.weight(1f)) {
                            Text(account.name.ifBlank { "BEANMAP 회원" }, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(account.email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        TextButton(onClick = onLogout, modifier = Modifier.heightIn(min = 48.dp)) { Text("로그아웃") }
                    }
                }
            }
            if (account.role == "customer") {
                item { SectionHeading("커피 취향") }
                item {
                    PreferenceGroup(
                        title = "좋아하는 향미",
                        options = listOf("nutty" to "고소함", "chocolate" to "초콜릿", "fruity" to "과일", "floral" to "꽃 향", "sweet" to "단맛", "bold" to "진한 맛"),
                        selected = draft.coffeeTastes,
                        onChange = { draft = draft.copy(coffeeTastes = it) },
                    )
                }
                item {
                    PreferenceGroup(
                        title = "선호하는 공간",
                        options = listOf("quiet" to "조용함", "work" to "작업", "conversation" to "대화", "cozy" to "아늑함", "spacious" to "넓은 공간", "natural" to "자연 채광"),
                        selected = draft.cafeAtmospheres,
                        onChange = { draft = draft.copy(cafeAtmospheres = it) },
                    )
                }
                item {
                    if (!preferencesError.isNullOrBlank()) Text(preferencesError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    Button(onClick = { onSavePreferences(draft.copy(completed = true)) }, enabled = !preferencesBusy, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                        Text(if (preferencesBusy) "저장 중…" else "취향 저장")
                    }
                }
            } else item { Text("일반 회원으로 로그인하면 혼잡도 제보와 취향 저장을 이용할 수 있어요.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
        if (favorites.isNotEmpty()) {
            item { SectionHeading("찜한 카페") }
            items(favorites, key = { "my-favorite-${it.placeId}" }) { cafe -> CafeRow(cafe, null, onClick = { onOpenCafe(cafe) }) }
        }
    }
}

@Composable
private fun PreferenceGroup(
    title: String,
    options: List<Pair<String, String>>,
    selected: List<String>,
    onChange: (List<String>) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        options.chunked(3).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { (id, label) ->
                    val isSelected = id in selected
                    FilterChip(
                        selected = isSelected,
                        onClick = {
                            val next = if (isSelected) selected - id else if (selected.size < 3) selected + id else selected
                            onChange(next)
                        },
                        label = { Text(label) },
                    )
                }
            }
        }
        Text("최대 3개 선택", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun CafeRow(
    cafe: CafePlace,
    crowd: CrowdStatus?,
    onClick: () -> Unit,
    isFavorite: Boolean = false,
    onFavorite: (() -> Unit)? = null,
) {
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = cardShape,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(12.dp), modifier = Modifier.size(52.dp)) {
                Box(contentAlignment = Alignment.Center) { Icon(Icons.Default.Storefront, contentDescription = null, tint = MaterialTheme.colorScheme.secondary) }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(cafe.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(cafe.category.ifBlank { "카페" }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.tertiary)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(crowdLabel(crowd?.level), style = MaterialTheme.typography.labelLarge, color = if (crowd?.level == "busy") MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.secondary)
                    Text("·", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        when (crowd?.source) {
                            "reports" -> "현장 제보 ${crowd.reportCount}건"
                            "presence" -> "위치 추정"
                            else -> "최근 정보 없음"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Text(cafe.roadAddress.ifBlank { cafe.address }.ifBlank { "주소 정보 없음" }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
            }
            if (onFavorite != null) IconButton(onClick = onFavorite, modifier = Modifier.size(48.dp)) {
                Icon(if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder, contentDescription = if (isFavorite) "찜 해제" else "카페 찜하기", tint = if (isFavorite) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant)
            } else Icon(Icons.Default.ArrowForward, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun BeanRow(
    product: BeanProduct,
    onOpen: () -> Unit,
    onAdd: (() -> Unit)? = null,
    quantity: Int = 0,
) {
    Surface(
        shape = cardShape,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Surface(color = MaterialTheme.colorScheme.tertiaryContainer, shape = RoundedCornerShape(12.dp), modifier = Modifier.size(50.dp).clickable(onClick = onOpen)) {
                Box(contentAlignment = Alignment.Center) { Icon(Icons.Default.ShoppingBag, contentDescription = "상품 상세 보기", tint = MaterialTheme.colorScheme.tertiary) }
            }
            Column(Modifier.weight(1f).clickable(onClick = onOpen), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(if (product.type == "cold_brew") "콜드브루 원액" else "원두", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
                Text(product.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(product.roaster.ifBlank { "로스터리 정보 없음" }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(product.flavor.ifBlank { product.notes }.ifBlank { productAmount(product) }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                Text("${money(product.price)} · ${productAmount(product)}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.tertiary)
            }
            if (onAdd != null) IconButton(onClick = onAdd, enabled = product.price != null && product.cafes.isNotEmpty(), modifier = Modifier.size(48.dp)) {
                Icon(Icons.Default.Add, contentDescription = if (quantity > 0) "장바구니에 $quantity개, 하나 더 담기" else "장바구니 담기", tint = MaterialTheme.colorScheme.primary)
            } else Icon(Icons.Default.ArrowForward, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun DetailLine(label: String, value: String, source: String? = null) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, modifier = Modifier.width(82.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(value, style = MaterialTheme.typography.bodyMedium)
            if (!source.isNullOrBlank()) Text(source, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun LoadingMessage(text: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 20.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
        Spacer(Modifier.width(10.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
