plugins {
    id("dreamer.feature")
}

dependencies {
    implementation(project(":core:social"))
    implementation(libs.core)
    implementation(libs.media3.ui.compose)
}
