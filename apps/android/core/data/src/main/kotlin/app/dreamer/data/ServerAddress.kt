package app.dreamer.data

import javax.inject.Inject

private const val DRIVE = "drive://"

class ServerAddress @Inject internal constructor(private val connections: ConnectionStore) {
    fun page(vararg path: String) =
        connections.server.newBuilder().apply { path.forEach(::addPathSegment) }.build().toString()

    fun picture(picture: Picture): String {
        if (!picture.source.startsWith(DRIVE)) return picture.source
        val id = picture.source.removePrefix(DRIVE)
        if (connections.isDrive) return mediaAddress(id, picture.isThumbnail)
        return connections.server.newBuilder()
            .addPathSegments("api/media")
            .addPathSegment(id)
            .apply { if (picture.isThumbnail) addQueryParameter("size", "thumb") }
            .build()
            .toString()
    }
}
