package app.dreamer.journal

import android.content.Context
import app.dreamer.data.Picture
import app.dreamer.data.ServerAddress
import coil3.ImageLoader
import coil3.map.Mapper
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.toUri
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient

@Module
@InstallIn(SingletonComponent::class)
internal object AppModule {
    @Provides
    @Singleton
    fun server(): HttpUrl = BuildConfig.SERVER.toHttpUrl()

    @Provides
    @Singleton
    fun images(@ApplicationContext context: Context, client: OkHttpClient, address: ServerAddress) =
        ImageLoader.Builder(context)
            .components {
                add(Mapper<Picture, coil3.Uri> { picture, _ -> address.picture(picture).toUri() })
                add(OkHttpNetworkFetcherFactory(callFactory = { client }))
            }
            .build()
}
