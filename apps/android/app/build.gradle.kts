import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
    id("com.google.devtools.ksp")
    id("com.google.dagger.hilt.android")
}

val server = providers.gradleProperty("dreamer.server")
val keystore = providers.environmentVariable("ANDROID_KEYSTORE_PATH").orNull

android {
    namespace = "app.dreamer.journal"
    compileSdk { version = release(37) { minorApiLevel = 1 } }

    defaultConfig {
        applicationId = "app.dreamer.journal"
        minSdk = 26
        targetSdk = 37
        versionCode = providers.environmentVariable("VERSION_CODE").orNull?.toInt() ?: 1
        versionName = providers.environmentVariable("VERSION_NAME").getOrElse("1.0")
        buildConfigField("String", "SERVER", "\"${server.get()}\"")
        manifestPlaceholders["siteHost"] = URI(server.get()).host
        resValue("string", "asset_statements", """[{\"include\":\"${server.get()}/.well-known/assetlinks.json\"}]""")
        testInstrumentationRunner = "app.dreamer.journal.HiltRunner"
    }

    signingConfigs {
        if (keystore != null) create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "dreamer"
            keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: storePassword
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.findByName("release")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }

    buildFeatures {
        buildConfig = true
        resValues = true
    }
}

kotlin.jvmToolchain(21)

dependencies {
    implementation(project(":core:data"))
    implementation(project(":core:ui"))
    implementation(project(":feature:account"))
    implementation(project(":feature:diary"))
    implementation(project(":feature:dream"))
    implementation(project(":feature:explore"))
    implementation(project(":feature:messages"))
    implementation(project(":feature:people"))
    implementation(project(":web"))

    implementation(platform(libs.compose.bom))
    implementation(libs.bundles.feature)
    implementation(libs.bundles.navigation)
    implementation(libs.bundles.coil)
    implementation(libs.activity.compose)
    implementation(libs.hilt.android)
    implementation(libs.okhttp)
    implementation(libs.serialization)
    implementation(libs.splash)
    ksp(libs.hilt.compiler)

    testImplementation(libs.junit)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.compose.ui.test)
    androidTestImplementation(libs.hilt.testing)
    kspAndroidTest(libs.hilt.compiler)
    debugImplementation(libs.compose.ui.test.manifest)
}
