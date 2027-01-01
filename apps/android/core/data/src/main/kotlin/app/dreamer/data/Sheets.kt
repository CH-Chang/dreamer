package app.dreamer.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

internal typealias Entity = Map<String, JsonElement>

internal typealias ReadCell = (String) -> String

internal fun textOf(value: JsonElement?) = (value as? JsonPrimitive)?.contentOrNull.orEmpty()

internal fun Entity.text(field: String) = textOf(get(field))

internal fun Entity.texts(field: String) = (get(field) as? JsonArray).orEmpty().map(::textOf)

internal val Entity.id get() = text("id")

internal class Codec(
    val encode: (JsonElement?) -> String = ::textOf,
    val decode: (cell: String, read: ReadCell) -> JsonElement = { cell, _ -> JsonPrimitive(cell) },
)

private fun parsed(cell: String): JsonElement? {
    var value: JsonElement = JsonPrimitive(cell)
    while (value is JsonPrimitive && value.isString) {
        val text = value.content
        value = runCatching { Json.parseToJsonElement(text) }.getOrNull() ?: return null
    }
    return value
}

private val text = Codec()
private val nullable = Codec { cell, _ -> if (cell.isEmpty()) JsonNull else JsonPrimitive(cell) }
private val number = Codec { cell, _ ->
    val value = cell.toDoubleOrNull()?.takeIf(Double::isFinite) ?: 0.0
    if (value % 1 == 0.0) JsonPrimitive(value.toLong()) else JsonPrimitive(value)
}
private val flag = Codec({ if (textOf(it) == "true") "TRUE" else "FALSE" }) { cell, _ ->
    JsonPrimitive(cell.equals("TRUE", ignoreCase = true))
}
private val dreamVisibility = Codec { cell, _ -> JsonPrimitive(if (cell.isEmpty() || cell == "public") "public" else "private") }
private val dashed = Regex("^(\\d{4})[/-](\\d{1,2})[/-](\\d{1,2})$")
private val day = Codec { cell, _ ->
    val parts = dashed.find(cell)?.groupValues?.drop(1)
    JsonPrimitive(parts?.joinToString("-") { it.padStart(2, '0') } ?: cell)
}
private val list = Codec({ (it as? JsonArray ?: JsonArray(emptyList())).toString() }) { cell, _ ->
    parsed(cell) as? JsonArray ?: JsonArray(emptyList())
}
private val changes = Codec({ (it as? JsonObject ?: JsonObject(emptyMap())).toString() }) { cell, _ ->
    parsed(cell) as? JsonObject ?: JsonObject(emptyMap())
}
private val options = Codec({ (it as? JsonObject)?.ifEmpty { null }?.toString().orEmpty() }, changes.decode)
private val userId = Codec { cell, read -> JsonPrimitive(cell.ifEmpty { read("email") }) }

private fun known(usual: String, vararg others: String) =
    Codec { cell, _ -> JsonPrimitive(if (cell in others) cell else usual) }

private fun marked(value: String, usual: String) =
    Codec({ textOf(it).takeIf { text -> text == value }.orEmpty() }, known(usual, value).decode)

private fun orElse(usual: String) = Codec { cell, _ -> JsonPrimitive(cell.ifEmpty { usual }) }

internal class Column(val header: String, val codec: Codec = text, val field: String = header)

private fun columns(vararg headers: String) = headers.map { Column(it) }

private val owner = Column("email", field = "user_id")

private fun artworkColumns(url: String) = columns("id", "dream_id") + owner + listOf(
    Column("status", known("generating", "done", "failed", "lost")),
    Column(url, field = "url"),
    Column("with_character", flag),
) + columns("created_at", "updated_at") + listOf(
    Column("mode", marked("custom", "system")),
    Column("operation"),
    Column("model"),
    Column("options", options),
)

internal enum class Table { Users, Categories, Dreams, EditLogs, Artworks, RateLimits, Comments, Identities, Settings }

internal enum class Tab(val title: String, val table: Table, val columns: List<Column>, val constants: Entity = emptyMap()) {
    Users(
        "users", Table.Users,
        columns("email", "name", "avatar_url") + listOf(
            Column("role", known("user", "admin")),
            Column("created_at"),
            Column("language", orElse("zh-TW")),
            Column("ai_mode", marked("custom", "system")),
            Column("custom_gcp_project_id"),
            Column("id", userId),
        ) + columns("handle", "handle_changed_at", "bio") + listOf(
            Column("default_visibility", marked("private", "public")),
            Column("consented_at"),
        ),
    ),
    Categories(
        "categories", Table.Categories,
        columns("id", "name", "color", "icon") + owner + listOf(Column("sort_order", number), Column("created_at")),
    ),
    Dreams(
        "dreams", Table.Dreams,
        listOf(
            Column("id"),
            owner,
            Column("date", day),
            Column("description"),
            Column("title"),
            Column("tags", list),
            Column("visibility", dreamVisibility),
            Column("title_candidates", list),
            Column("created_at"),
            Column("updated_at"),
            Column("kind", marked("nap", "night")),
        ),
    ),
    EditLogs(
        "edit_logs", Table.EditLogs,
        columns("id", "dream_id") + listOf(
            Column("edited_at", field = "created_at"),
            Column("changes", changes),
            Column("created_at"),
        ),
    ),
    Videos("videos", Table.Artworks, artworkColumns("video_url"), mapOf("kind" to JsonPrimitive("video"))),
    Comics("comics", Table.Artworks, artworkColumns("image_url"), mapOf("kind" to JsonPrimitive("comic"))),
    RateLimits(
        "rate_limits", Table.RateLimits,
        columns("id", "type", "scope", "daily_limit", "monthly_limit", "created_at", "updated_at"),
    ),
    Comments(
        "comments", Table.Comments,
        columns("id", "dream_id") + Column("target_type", orElse("dream")) + Column("target_id") + owner + listOf(
            Column("content"),
            Column("parent_id", nullable),
            Column("mentions", list),
            Column("created_at"),
            Column("updated_at"),
        ),
    ),
    Identities(
        "identities", Table.Identities,
        columns("id", "user_id", "provider", "subject", "email", "created_at"),
    ),
    Settings(
        "settings", Table.Settings,
        listOf(Column("id"), Column("model"), Column("options", options), Column("updated_at")),
    ),
}

internal class SheetRow(val index: Int, val key: String, val entity: Entity, val read: ReadCell)

internal typealias Cells = List<List<String>>

internal fun headersOf(values: Cells) = values.firstOrNull().orEmpty().map(String::trim)

internal fun readRows(tab: Tab, values: Cells): List<SheetRow> {
    if (values.isEmpty()) return emptyList()
    val positions = headersOf(values).withIndex().associate { it.value to it.index }
    val keys = if (tab == Tab.Users) listOf("id", "email") else listOf("id")
    check(keys.any(positions::containsKey)) { "Sheet ${tab.title} has no id column" }
    return values.withIndex().drop(1).mapNotNull { (index, row) ->
        val read = { header: String -> positions[header]?.let { row.getOrNull(it) }?.trim().orEmpty() }
        val key = keys.map(read).firstOrNull(String::isNotEmpty) ?: return@mapNotNull null
        val entity = tab.constants.toMutableMap()
        for (column in tab.columns) {
            val cell = read(column.header)
            if (cell.isNotEmpty() || column.field !in entity) entity[column.field] = column.codec.decode(cell, read)
        }
        SheetRow(index, key, entity, read)
    }
}

private const val LARGEST_CELL = 50_000

internal fun Column.encode(entity: Entity): String {
    val cell = codec.encode(entity[field])
    if (cell.length > LARGEST_CELL) throw noticeOf("欄位 $header 超過 50,000 字元上限", 400)
    return cell
}

internal fun pendingSubject(email: String) = "pending:${email.lowercase()}"

internal fun pendingIdentities(users: Collection<Entity>, identities: Collection<Entity>): List<Entity> {
    val linked = identities.mapTo(HashSet()) { it.text("user_id") }
    return users.filter { it.text("email").isNotEmpty() && it.id !in linked }.map { user ->
        mapOf(
            "id" to JsonPrimitive("google:${user.id}"),
            "user_id" to JsonPrimitive(user.id),
            "provider" to JsonPrimitive("google"),
            "subject" to JsonPrimitive(pendingSubject(user.text("email"))),
            "email" to JsonPrimitive(user.text("email")),
            "created_at" to JsonPrimitive(user.text("created_at")),
        )
    }
}
