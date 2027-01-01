plugins {
    id("dreamer.library") apply false
}

tasks.register("unitTests") {
    val ours = listOf(":app", ":core:", ":feature:")
    dependsOn(subprojects.filter { module -> module.buildFile.exists() && ours.any(module.path::startsWith) }.map { "${it.path}:testDebugUnitTest" })
}
