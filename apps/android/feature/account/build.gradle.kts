plugins {
    id("dreamer.feature")
}

dependencies {
    implementation(project(":core:social"))
    implementation(libs.core)
    implementation(libs.credentials)
    implementation(libs.credentials.play)
    implementation(libs.google.id)
    implementation(libs.play.auth)
}
