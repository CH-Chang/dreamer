package app.dreamer.data

import android.content.Context
import androidx.datastore.core.CorruptionException
import androidx.datastore.core.DataStore
import androidx.datastore.core.DataStoreFactory
import androidx.datastore.core.Serializer
import androidx.datastore.core.handlers.ReplaceFileCorruptionHandler
import androidx.datastore.dataStoreFile
import java.io.InputStream
import java.io.OutputStream
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.serializer

private val format = Json { ignoreUnknownKeys = true }

internal class JsonSerializer<T>(private val shape: KSerializer<T>, override val defaultValue: T) : Serializer<T> {
    override suspend fun readFrom(input: InputStream): T = try {
        format.decodeFromString(shape, input.readBytes().decodeToString())
    } catch (error: SerializationException) {
        throw CorruptionException("Unreadable store", error)
    }

    override suspend fun writeTo(t: T, output: OutputStream) =
        output.write(format.encodeToString(shape, t).toByteArray())
}

internal inline fun <reified T> Context.store(name: String, default: T): DataStore<T> = DataStoreFactory.create(
    serializer = JsonSerializer(serializer(), default),
    corruptionHandler = ReplaceFileCorruptionHandler { default },
    produceFile = { dataStoreFile("$name.json") },
)
