plugins {
    id("dreamer.feature")
}

dependencies {
    api(libs.media3.exoplayer)
    implementation(libs.media3.okhttp)
    implementation(libs.media3.ui.compose)
    implementation(libs.okhttp)
}
