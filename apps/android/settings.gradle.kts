pluginManagement {
    includeBuild("build-logic")
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.PREFER_SETTINGS
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "dreamer"

include(":app")
include(":core:data", ":core:engraving", ":core:social", ":core:ui")
include(":feature:account", ":feature:diary", ":feature:dream", ":feature:explore", ":feature:messages", ":feature:people")

include(":web")
project(":web").projectDir = file("../mobile/android/app")

val plugins = mapOf(
    "capacitor-android" to "@capacitor/android/capacitor",
    "capacitor-app" to "@capacitor/app/android",
    "capacitor-filesystem" to "@capacitor/filesystem/android",
    "capacitor-haptics" to "@capacitor/haptics/android",
    "capacitor-share" to "@capacitor/share/android",
    "capgo-capacitor-social-login" to "@capgo/capacitor-social-login/android",
)
for ((name, path) in plugins) {
    include(":$name")
    project(":$name").projectDir = file("../../node_modules/$path")
}
