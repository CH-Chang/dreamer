import org.gradle.api.Project
import org.gradle.api.artifacts.VersionCatalogsExtension
import org.gradle.kotlin.dsl.getByType

internal const val MIN_SDK = 26

internal val Project.libs
    get() = extensions.getByType<VersionCatalogsExtension>().named("libs")

internal fun Project.lib(name: String) = libs.findLibrary(name).get()

internal fun Project.bundle(name: String) = libs.findBundle(name).get()
