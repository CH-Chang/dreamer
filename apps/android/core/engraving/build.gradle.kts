plugins {
    id("dreamer.library")
    id("org.jetbrains.kotlin.plugin.compose")
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.core)
    implementation(libs.coroutines)
    implementation(libs.lifecycle.compose)

    testImplementation(libs.junit)
}
