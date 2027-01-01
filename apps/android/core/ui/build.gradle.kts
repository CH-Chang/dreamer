plugins {
    id("org.jetbrains.kotlin.plugin.serialization")
    id("dreamer.library")
    id("org.jetbrains.kotlin.plugin.compose")
}

dependencies {
    api(project(":core:data"))
    api(project(":core:engraving"))
    api(platform(libs.compose.bom))
    api(libs.bundles.coil)
    api(libs.compose.foundation)
    api(libs.navigation.runtime)
    api(libs.paging.compose)
    implementation(libs.activity.compose)
    implementation(libs.serialization)
    implementation(libs.core)
    implementation(libs.lifecycle.compose)

    testImplementation(libs.junit)
}
