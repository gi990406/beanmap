plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

val beanmapApiBaseUrl = providers.gradleProperty("beanmapApiBaseUrl")
    .orElse(providers.environmentVariable("BEANMAP_API_BASE_URL"))
    .orElse("http://10.0.2.2:8787/api")
    .get()
val kakaoNativeAppKey = providers.gradleProperty("kakaoNativeAppKey")
    .orElse(providers.environmentVariable("KAKAO_NATIVE_APP_KEY"))
    .orElse("")
    .get()
fun buildConfigString(value: String) = "\"${value.replace("\\", "\\\\").replace("\"", "\\\"")}\""

android {
    namespace = "com.beanmap.android"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.beanmap.android"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "API_BASE_URL", buildConfigString(beanmapApiBaseUrl))
        buildConfigField("String", "KAKAO_NATIVE_APP_KEY", buildConfigString(kakaoNativeAppKey))
        manifestPlaceholders["apiCleartextTraffic"] = beanmapApiBaseUrl.startsWith("http://").toString()
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.11.01")
    implementation(composeBom)
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-ktx:1.18.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.10.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("com.kakao.maps.open:android:2.15.2")

    debugImplementation("androidx.compose.ui:ui-tooling")
}
