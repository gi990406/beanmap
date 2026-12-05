package com.beanmap.android.ui

import android.annotation.SuppressLint
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

data class DeviceFix(val latitude: Double, val longitude: Double, val accuracy: Float)

@SuppressLint("MissingPermission", "DeprecatedCallableAddReplaceWith")
suspend fun currentDeviceFix(context: Context): DeviceFix? = withContext(Dispatchers.Main.immediate) {
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val fineLocationGranted = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val providers = manager.getProviders(true)
    val provider = if (fineLocationGranted) {
        providers.firstOrNull { it == LocationManager.GPS_PROVIDER }
            ?: providers.firstOrNull { it == LocationManager.NETWORK_PROVIDER }
    } else {
        providers.firstOrNull { it == LocationManager.NETWORK_PROVIDER }
    }
        ?: return@withContext null
    val cached = runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
    if (cached != null && System.currentTimeMillis() - cached.time < TimeUnit.SECONDS.toMillis(20)) {
        return@withContext cached
    }

    suspendCancellableCoroutine<Location?> { continuation ->
        val handler = Handler(Looper.getMainLooper())
        lateinit var listener: LocationListener
        val timeout = Runnable {
            if (continuation.isActive) {
                runCatching { manager.removeUpdates(listener) }
                continuation.resume(null)
            }
        }
        fun finish(location: Location?) {
            if (!continuation.isActive) return
            runCatching { manager.removeUpdates(listener) }
            handler.removeCallbacks(timeout)
            continuation.resume(location)
        }
        listener = object : LocationListener {
            override fun onLocationChanged(location: Location) = finish(location)
            @Deprecated("Deprecated by Android")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
            override fun onProviderEnabled(provider: String) = Unit
            override fun onProviderDisabled(provider: String) = finish(null)
        }
        continuation.invokeOnCancellation {
            handler.removeCallbacks(timeout)
            runCatching { manager.removeUpdates(listener) }
        }
        try {
            manager.requestSingleUpdate(provider, listener, Looper.getMainLooper())
            handler.postDelayed(timeout, TimeUnit.SECONDS.toMillis(15))
        } catch (_: SecurityException) {
            finish(null)
        } catch (_: IllegalArgumentException) {
            finish(null)
        }
    }
}.let { it?.toDeviceFix() }

private fun Location.toDeviceFix() = DeviceFix(latitude, longitude, accuracy)

fun distanceMeters(first: DeviceFix, latitude: Double, longitude: Double): Float {
    val results = FloatArray(1)
    Location.distanceBetween(first.latitude, first.longitude, latitude, longitude, results)
    return results[0]
}
