package com.beanmap.android.ui

import android.Manifest
import android.app.Activity
import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.beanmap.android.R
import com.beanmap.android.data.ApiException
import com.beanmap.android.data.BeanProduct
import com.beanmap.android.data.BeanmapRepository
import com.beanmap.android.data.CafePlace
import com.beanmap.android.data.CartEntry
import com.beanmap.android.data.Catalog
import com.beanmap.android.data.CrowdStatus
import com.beanmap.android.data.Customer
import com.beanmap.android.data.CustomerPreferences
import com.beanmap.android.data.PickupReservation
import kotlinx.coroutines.launch

private enum class AppTab(val label: String, val icon: ImageVector) {
    HOME("홈", Icons.Outlined.Home),
    EXPLORE("카페 찾기", Icons.Outlined.Place),
    MARKET("커피 마켓", Icons.Outlined.ShoppingBag),
    RESERVATIONS("예약·대기", Icons.Outlined.EventAvailable),
    MY("마이", Icons.Outlined.PersonOutline),
}

private sealed class LocationRequest {
    data object SearchNearby : LocationRequest()
    data class Report(val cafe: CafePlace, val level: String) : LocationRequest()
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BeanmapApp() {
    val context = LocalContext.current
    val activity = context as? Activity
    val repository = remember(context) { BeanmapRepository(context.applicationContext) }
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    val localPreferences = remember(context) { context.getSharedPreferences("beanmap_local", Context.MODE_PRIVATE) }

    var tab by rememberSaveable { mutableStateOf(AppTab.EXPLORE) }
    var selectedCafe by remember { mutableStateOf<CafePlace?>(null) }
    var selectedBean by remember { mutableStateOf<BeanProduct?>(null) }
    var catalog by remember { mutableStateOf(Catalog(emptyList(), emptyList(), emptyList())) }
    var catalogLoading by remember { mutableStateOf(true) }
    var catalogError by remember { mutableStateOf<String?>(null) }
    var searchQuery by rememberSaveable { mutableStateOf("카페") }
    var searchResults by remember { mutableStateOf<List<CafePlace>>(emptyList()) }
    var searchLoading by remember { mutableStateOf(false) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var showMap by rememberSaveable { mutableStateOf(true) }
    var center by remember { mutableStateOf(MapCenter(37.5665, 126.9780)) }
    var locationSearchCenter by remember { mutableStateOf<MapCenter?>(null) }
    var crowds by remember { mutableStateOf<Map<String, CrowdStatus>>(emptyMap()) }
    var account by remember { mutableStateOf<Customer?>(null) }
    var accountLoading by remember { mutableStateOf(true) }
    var accountBusy by remember { mutableStateOf(false) }
    var accountError by remember { mutableStateOf<String?>(null) }
    var preferences by remember { mutableStateOf(CustomerPreferences()) }
    var preferencesBusy by remember { mutableStateOf(false) }
    var preferencesError by remember { mutableStateOf<String?>(null) }
    var reservations by remember { mutableStateOf<List<PickupReservation>>(emptyList()) }
    var reservationsLoading by remember { mutableStateOf(false) }
    var reservationError by remember { mutableStateOf<String?>(null) }
    var reservationBusy by remember { mutableStateOf(false) }
    var cart by remember { mutableStateOf<Map<String, CartEntry>>(emptyMap()) }
    var favoriteIds by remember {
        mutableStateOf(localPreferences.getStringSet("favorite_place_ids", emptySet()).orEmpty().toSet())
    }
    var locationRequest by remember { mutableStateOf<LocationRequest?>(null) }
    var crowdActionMessage by remember { mutableStateOf<String?>(null) }

    suspend fun loadCatalog() {
        catalogLoading = true
        catalogError = null
        try {
            catalog = repository.loadCatalog()
        } catch (error: Exception) {
            catalogError = error.message ?: "공개 정보를 불러오지 못했어요."
        } finally {
            catalogLoading = false
        }
    }

    suspend fun searchPlaces() {
        searchLoading = true
        searchError = null
        try {
            val places = repository.searchPlaces(
                searchQuery.ifBlank { "카페" },
                locationSearchCenter?.latitude,
                locationSearchCenter?.longitude,
            )
            searchResults = places
            if (locationSearchCenter == null) {
                places.firstOrNull { it.latitude != null && it.longitude != null }?.let { firstPlace ->
                    center = MapCenter(firstPlace.latitude!!, firstPlace.longitude!!)
                }
            }
            crowds = crowds + repository.loadCrowds(places.map(CafePlace::placeId))
        } catch (error: Exception) {
            searchError = error.message ?: "카페 검색을 완료하지 못했어요."
            searchResults = catalog.cafes.filter { cafe ->
                searchQuery.isBlank() || listOf(cafe.name, cafe.address, cafe.roadAddress, cafe.category).any { it.contains(searchQuery, ignoreCase = true) }
            }
            runCatching { crowds = crowds + repository.loadCrowds(searchResults.map(CafePlace::placeId)) }
        } finally {
            searchLoading = false
        }
    }

    suspend fun loadMyReservations() {
        if (account?.role != "customer") {
            reservations = emptyList()
            reservationsLoading = false
            reservationError = null
            return
        }
        reservationsLoading = true
        reservationError = null
        try {
            reservations = repository.loadReservations()
        } catch (error: Exception) {
            reservationError = error.message ?: "예약 정보를 불러오지 못했어요."
        } finally {
            reservationsLoading = false
        }
    }

    fun openCafe(cafe: CafePlace) {
        selectedBean = null
        selectedCafe = cafe
        crowdActionMessage = null
        scope.launch { runCatching { crowds = crowds + repository.loadCrowds(listOf(cafe.placeId)) } }
    }

    fun toggleFavorite(cafe: CafePlace) {
        favoriteIds = if (cafe.placeId in favoriteIds) favoriteIds - cafe.placeId else favoriteIds + cafe.placeId
        localPreferences.edit().putStringSet("favorite_place_ids", favoriteIds).apply()
    }

    fun addToCart(product: BeanProduct) {
        val current = cart[product.id]?.quantity ?: 0
        if (current >= 20) {
            scope.launch { snackbar.showSnackbar("상품별 장바구니 수량은 20개까지 담을 수 있어요.") }
            return
        }
        cart = cart + (product.id to CartEntry(product, current + 1))
        scope.launch { snackbar.showSnackbar("${product.name}을(를) 장바구니에 담았어요.") }
    }

    fun changeCartQuantity(id: String, delta: Int) {
        val entry = cart[id] ?: return
        val next = entry.quantity + delta
        cart = if (next <= 0) cart - id else cart + (id to entry.copy(quantity = next.coerceAtMost(20)))
    }

    val locationPermissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val pending = locationRequest
        locationRequest = null
        if (grants.values.any { it } && pending != null) {
            scope.launch {
                val fix = currentDeviceFix(context)
                if (fix == null) {
                    snackbar.showSnackbar("현재 위치를 확인하지 못했어요. 위치 서비스를 켜고 다시 시도해 주세요.")
                } else when (pending) {
                    LocationRequest.SearchNearby -> {
                        val nearbyCenter = MapCenter(fix.latitude, fix.longitude)
                        center = nearbyCenter
                        locationSearchCenter = nearbyCenter
                        searchPlaces()
                    }
                    is LocationRequest.Report -> {
                        val cafe = pending.cafe
                        val latitude = cafe.latitude
                        val longitude = cafe.longitude
                        when {
                            fix.accuracy > 50f -> {
                                crowdActionMessage = "정확한 위치를 확인하지 못했어요. 정확도 50m 이내에서 다시 시도해 주세요."
                                snackbar.showSnackbar(crowdActionMessage!!)
                            }
                            latitude == null || longitude == null -> {
                                crowdActionMessage = "카페 위치 정보가 없어 현장 확인을 할 수 없어요."
                                snackbar.showSnackbar(crowdActionMessage!!)
                            }
                            distanceMeters(fix, latitude, longitude) > 100f -> {
                                crowdActionMessage = "카페에서 100m 안에 있을 때만 혼잡도를 제보할 수 있어요."
                                snackbar.showSnackbar(crowdActionMessage!!)
                            }
                            else -> try {
                                repository.reportCrowd(cafe, pending.level, fix.latitude, fix.longitude, fix.accuracy)
                                crowds = crowds + repository.loadCrowds(listOf(cafe.placeId))
                                crowdActionMessage = "제보를 반영했어요. 10분 뒤 다시 제보할 수 있어요."
                                snackbar.showSnackbar(crowdActionMessage!!)
                            } catch (error: Exception) {
                                crowdActionMessage = error.message ?: "혼잡도 제보를 저장하지 못했어요."
                                snackbar.showSnackbar(crowdActionMessage!!)
                            }
                        }
                    }
                }
            }
        } else {
            scope.launch { snackbar.showSnackbar("위치 권한을 허용하면 주변 카페를 찾거나 현장 혼잡도를 제보할 수 있어요.") }
        }
    }

    fun requestLocation(request: LocationRequest) {
        locationRequest = request
        locationPermissions.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
    }

    LaunchedEffect(Unit) {
        loadCatalog()
        accountLoading = true
        account = runCatching { repository.currentCustomer() }.getOrNull()
        accountLoading = false
        searchPlaces()
    }

    LaunchedEffect(account?.id, account?.role) {
        if (account?.role == "customer") {
            preferencesError = null
            try {
                preferences = repository.loadPreferences()
            } catch (error: Exception) {
                preferencesError = error.message ?: "취향 정보를 불러오지 못했어요."
            }
        } else {
            preferences = CustomerPreferences()
        }
    }

    LaunchedEffect(tab, account?.id) {
        if (tab == AppTab.RESERVATIONS) loadMyReservations()
    }

    val favoriteCafes = (catalog.cafes + searchResults).distinctBy(CafePlace::placeId).filter { it.placeId in favoriteIds }
    val detailOpen = selectedCafe != null || selectedBean != null
    BackHandler(enabled = detailOpen) {
        selectedCafe = null
        selectedBean = null
    }

    @Composable
    fun screen() {
        when {
            selectedCafe != null -> CafeDetailScreen(
                cafe = selectedCafe!!,
                crowd = crowds[selectedCafe!!.placeId],
                isFavorite = selectedCafe!!.placeId in favoriteIds,
                account = account,
                message = crowdActionMessage,
                onFavorite = { toggleFavorite(selectedCafe!!) },
                onReport = { level ->
                    if (account?.role == "customer") requestLocation(LocationRequest.Report(selectedCafe!!, level))
                    else { tab = AppTab.MY; scope.launch { snackbar.showSnackbar("로그인한 일반 회원만 혼잡도를 제보할 수 있어요.") } }
                },
                onOpenBean = { selectedBean = it; selectedCafe = null },
                onLogin = { tab = AppTab.MY; selectedCafe = null },
            )
            selectedBean != null -> BeanDetailScreen(
                product = selectedBean!!,
                inCart = cart[selectedBean!!.id]?.quantity ?: 0,
                onAdd = { addToCart(selectedBean!!) },
                onCafe = { openCafe(it) },
            )
            else -> when (tab) {
                AppTab.HOME -> HomeScreen(
                    cafes = catalog.cafes,
                    beans = catalog.beans,
                    banners = catalog.banners,
                    loading = catalogLoading,
                    error = catalogError,
                    onSearch = { tab = AppTab.EXPLORE },
                    onOpenMarket = { tab = AppTab.MARKET },
                    onOpenCafe = ::openCafe,
                    onOpenBean = { selectedBean = it },
                    onReload = { scope.launch { loadCatalog() } },
                )
                AppTab.EXPLORE -> CafeSearchScreen(
                    query = searchQuery,
                    onQueryChange = { searchQuery = it },
                    places = searchResults,
                    crowds = crowds,
                    center = center,
                    loading = searchLoading,
                    error = searchError,
                    showMap = showMap,
                    favorites = favoriteIds,
                    onSearch = { scope.launch { searchPlaces() } },
                    onMapToggle = { showMap = it },
                    onMyLocation = { requestLocation(LocationRequest.SearchNearby) },
                    onMapError = { error -> scope.launch { snackbar.showSnackbar(error) } },
                    onOpenCafe = ::openCafe,
                    onFavorite = ::toggleFavorite,
                    onRetry = { scope.launch { searchPlaces() } },
                )
                AppTab.MARKET -> BeanMarketScreen(
                    beans = catalog.beans,
                    cart = cart.mapValues { it.value.quantity },
                    onAdd = ::addToCart,
                    onOpen = { selectedBean = it },
                )
                AppTab.RESERVATIONS -> ReservationsScreen(
                    account = account,
                    reservations = reservations,
                    reservationsLoading = reservationsLoading,
                    reservationError = reservationError,
                    cart = cart.values.sortedBy { it.product.name },
                    favoriteCafes = favoriteCafes,
                    reservationBusy = reservationBusy,
                    onOpenBeans = { tab = AppTab.MARKET },
                    onGoMy = { tab = AppTab.MY },
                    onRefresh = { scope.launch { loadMyReservations() } },
                    onCancel = { id ->
                        scope.launch {
                            try {
                                repository.cancelReservation(id)
                                loadMyReservations()
                            } catch (error: Exception) {
                                reservationError = error.message ?: "예약을 취소하지 못했어요."
                            }
                        }
                    },
                    onRemoveCart = { cart = cart - it },
                    onOpenCafe = ::openCafe,
                    onQuantity = ::changeCartQuantity,
                    onCreateReservation = { cafeId, pickupAt, note, items ->
                        scope.launch {
                            reservationBusy = true
                            reservationError = null
                            try {
                                repository.createReservation(cafeId, pickupAt, note, items)
                                cart = cart.filterKeys { id -> items.none { it.first == id } }
                                loadMyReservations()
                                snackbar.showSnackbar("카페에 예약 요청을 보냈어요. 카페가 확인하면 상태가 바뀝니다.")
                            } catch (error: Exception) {
                                reservationError = error.message ?: "예약 요청을 보내지 못했어요."
                            } finally {
                                reservationBusy = false
                            }
                        }
                    },
                )
                AppTab.MY -> MyPage(
                    account = account,
                    accountLoading = accountLoading,
                    accountBusy = accountBusy,
                    accountError = accountError,
                    preferences = preferences,
                    preferencesBusy = preferencesBusy,
                    preferencesError = preferencesError,
                    favorites = favoriteCafes,
                    onAccountSubmit = { name, email, password, register ->
                        scope.launch {
                            accountBusy = true
                            accountError = null
                            try {
                                val signedIn = if (register) repository.register(name.trim(), email.trim(), password)
                                else repository.login(email.trim(), password)
                                if (signedIn?.role != "customer") {
                                    runCatching { repository.logout() }
                                    throw ApiException("BEANMAP 고객 계정으로 로그인해 주세요.")
                                }
                                account = signedIn
                            } catch (error: Exception) {
                                accountError = error.message ?: "로그인하지 못했어요."
                            } finally {
                                accountBusy = false
                            }
                        }
                    },
                    onLogout = {
                        scope.launch {
                            try {
                                repository.logout()
                                account = null
                                preferences = CustomerPreferences()
                            } catch (error: Exception) {
                                accountError = error.message ?: "로그아웃하지 못했어요."
                            }
                        }
                    },
                    onSavePreferences = { next ->
                        scope.launch {
                            preferencesBusy = true
                            preferencesError = null
                            try {
                                preferences = repository.savePreferences(next)
                                snackbar.showSnackbar("커피 취향을 저장했어요.")
                            } catch (error: Exception) {
                                preferencesError = error.message ?: "취향을 저장하지 못했어요."
                            } finally {
                                preferencesBusy = false
                            }
                        }
                    },
                    onOpenCafe = ::openCafe,
                )
            }
        }
    }

    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize()) {
        val expanded = maxWidth >= 600.dp
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        if (detailOpen) Text(selectedCafe?.name ?: selectedBean?.name.orEmpty(), maxLines = 1)
                        else Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(painterResource(R.drawable.beanmap_mark), contentDescription = null, modifier = Modifier.size(28.dp))
                            Text("BEANMAP", modifier = Modifier.padding(start = 8.dp), style = MaterialTheme.typography.titleLarge, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                        }
                    },
                    navigationIcon = if (detailOpen) {
                        {
                            IconButton(onClick = { selectedCafe = null; selectedBean = null }) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "뒤로")
                            }
                        }
                    } else ({ }),
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
                )
            },
            bottomBar = {
                if (!expanded && !detailOpen) NavigationBar {
                    AppTab.entries.forEach { destination ->
                        NavigationBarItem(
                            selected = tab == destination,
                            onClick = { tab = destination },
                            icon = { Icon(destination.icon, contentDescription = destination.label) },
                            label = { Text(destination.label, maxLines = 1) },
                        )
                    }
                }
            },
            snackbarHost = { SnackbarHost(snackbar) },
            containerColor = MaterialTheme.colorScheme.background,
        ) { contentPadding ->
            Row(Modifier.fillMaxSize().padding(contentPadding)) {
                if (expanded && !detailOpen) NavigationRail {
                    AppTab.entries.forEach { destination ->
                        NavigationRailItem(
                            selected = tab == destination,
                            onClick = { tab = destination },
                            icon = { Icon(destination.icon, contentDescription = destination.label) },
                            label = { Text(destination.label) },
                        )
                    }
                }
                Box(Modifier.weight(1f).fillMaxHeight()) { screen() }
            }
        }
    }
}
