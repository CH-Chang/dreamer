plugins {
    id("dreamer.library")
    id("org.jetbrains.kotlin.plugin.serialization")
}

dependencies {
    api(libs.coroutines)
    api(libs.paging.runtime)
    implementation(libs.core)
    implementation(libs.datastore)
    implementation(libs.okhttp)
    implementation(libs.okhttp.coroutines)
    implementation(libs.play.auth)
    implementation(libs.serialization)

    testImplementation(libs.coroutines.test)
    testImplementation(libs.junit)
    testImplementation(libs.okhttp.mockwebserver)
    testImplementation(libs.turbine)
}
