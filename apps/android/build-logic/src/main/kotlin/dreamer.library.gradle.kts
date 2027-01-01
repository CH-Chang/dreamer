plugins {
    id("com.android.library")
    id("com.google.devtools.ksp")
    id("com.google.dagger.hilt.android")
}

android {
    namespace = "app.dreamer.${project.name}"
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    defaultConfig.minSdk = MIN_SDK
}

kotlin.jvmToolchain(21)

dependencies {
    add("implementation", lib("hilt-android"))
    add("ksp", lib("hilt-compiler"))
}
