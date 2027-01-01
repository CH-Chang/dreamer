package app.dreamer.data

import android.content.Context
import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaDuration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient

@Module
@InstallIn(SingletonComponent::class)
internal interface DataModule {
    @Binds
    fun signingKeys(keys: DeviceSigningKeys): SigningKeys

    @Binds
    fun backend(session: DriveSession): Backend

    @Binds
    fun vault(vault: DeviceVault): Vault

    companion object {
        @Provides
        @Singleton
        fun scope() = CoroutineScope(SupervisorJob() + Dispatchers.Default)

        @Provides
        @Singleton
        fun json() = Json {
            ignoreUnknownKeys = true
            explicitNulls = false
            encodeDefaults = true
        }

        @Provides
        @Singleton
        fun session(@ApplicationContext context: Context) = context.store("session", SavedSession())

        @Provides
        @Singleton
        fun preferences(@ApplicationContext context: Context) = context.store("preferences", Preferences())

        @Provides
        @Singleton
        fun connection(@ApplicationContext context: Context) = context.store("connection", Connection())

        @Provides
        @Singleton
        fun drafts(@ApplicationContext context: Context) = context.store("drafts", SavedDrafts())

        @Provides
        @Singleton
        fun aiKey(@ApplicationContext context: Context) = context.store("ai-key", SavedAiKey())

        @Provides
        @Singleton
        fun aiGuide(@ApplicationContext context: Context) = context.store("ai-guide", SavedAiGuide())

        @Provides
        @Singleton
        fun client(signing: SigningInterceptor, drive: DriveMedia) = OkHttpClient.Builder()
            .readTimeout(1.minutes.toJavaDuration())
            .addInterceptor(signing)
            .addInterceptor(drive)
            .build()
    }
}
