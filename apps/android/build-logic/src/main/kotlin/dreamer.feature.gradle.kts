plugins {
    id("dreamer.library")
    id("org.jetbrains.kotlin.plugin.compose")
}

dependencies {
    add("implementation", project(":core:ui"))
    add("implementation", platform(lib("compose-bom")))
    add("implementation", bundle("feature"))
    add("testImplementation", lib("junit"))
}
