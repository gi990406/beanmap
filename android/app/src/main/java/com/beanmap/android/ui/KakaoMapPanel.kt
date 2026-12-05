package com.beanmap.android.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.beanmap.android.BuildConfig
import com.kakao.vectormap.KakaoMap
import com.kakao.vectormap.KakaoMapReadyCallback
import com.kakao.vectormap.MapLifeCycleCallback
import com.kakao.vectormap.MapType
import com.kakao.vectormap.MapView
import com.kakao.vectormap.MapViewInfo
import com.kakao.vectormap.LatLng
import com.kakao.vectormap.camera.CameraUpdateFactory

data class MapCenter(val latitude: Double, val longitude: Double)

@Composable
fun KakaoMapPanel(
    center: MapCenter,
    modifier: Modifier = Modifier,
    onMapError: (String) -> Unit = {},
) {
    if (BuildConfig.KAKAO_NATIVE_APP_KEY.isBlank()) {
        Surface(modifier = modifier, color = MaterialTheme.colorScheme.surfaceVariant) {
            Column(
                modifier = Modifier.fillMaxSize().padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Icon(Icons.Outlined.Map, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                Text("카카오 지도 키를 설정해 주세요", style = MaterialTheme.typography.titleMedium)
                Text(
                    "카페 목록은 검색 결과에서 계속 확인할 수 있어요.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        return
    }

    NativeKakaoMap(center = center, modifier = modifier, onMapError = onMapError)
}

@Composable
private fun NativeKakaoMap(center: MapCenter, modifier: Modifier, onMapError: (String) -> Unit) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val latestError by rememberUpdatedState(onMapError)
    var map by remember { mutableStateOf<KakaoMap?>(null) }
    val mapView = remember(context) {
        MapView(context).also { view ->
            view.start(
                object : MapLifeCycleCallback() {
                    override fun onMapDestroy() = Unit
                    override fun onMapError(error: Exception) {
                        latestError(error.message ?: "카카오 지도를 불러오지 못했어요.")
                    }
                },
                object : KakaoMapReadyCallback() {
                    override fun onMapReady(kakaoMap: KakaoMap) {
                        map = kakaoMap
                    }

                    override fun getPosition(): LatLng = LatLng.from(center.latitude, center.longitude)
                    override fun getZoomLevel(): Int = 15
                    override fun getMapViewInfo(): MapViewInfo = MapViewInfo.from(MapType.NORMAL)
                    override fun getViewName(): String = "BeanmapCafeSearchMap"
                    override fun isVisible(): Boolean = true
                    override fun getTag(): String = "beanmap-cafe-search"
                },
            )
        }
    }

    DisposableEffect(lifecycle, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView.resume()
                Lifecycle.Event.ON_PAUSE -> mapView.pause()
                else -> Unit
            }
        }
        lifecycle.addObserver(observer)
        onDispose {
            lifecycle.removeObserver(observer)
            mapView.pause()
        }
    }

    LaunchedEffect(map, center.latitude, center.longitude) {
        map?.moveCamera(CameraUpdateFactory.newCenterPosition(LatLng.from(center.latitude, center.longitude)))
    }

    AndroidView(
        modifier = modifier,
        factory = { mapView },
        update = { },
    )
}
