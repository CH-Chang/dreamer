package app.dreamer.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

internal fun interface GoogleRequest {
    suspend fun send(url: HttpUrl, body: JsonObject?): String
}

private const val SPREADSHEETS = "https://sheets.googleapis.com/v4/spreadsheets"
private const val FIRST_ID = 1000
private const val NEW_ROWS = 1000
private const val NEW_COLUMNS = 26
private const val VALUE = "userEnteredValue"

private val format = Json { ignoreUnknownKeys = true }

@Serializable
internal data class FoundSpreadsheet(val id: String, val trashed: Boolean = false)

@Serializable
private data class FoundPage(val files: List<FoundSpreadsheet> = emptyList(), val nextPageToken: String? = null)

@Serializable
private data class Created(val id: String)

@Serializable
private data class ValueRange(val values: List<List<String>> = emptyList())

@Serializable
private data class ValueRanges(val valueRanges: List<ValueRange> = emptyList())

@Serializable
private data class Grid(val columnCount: Int = 0)

@Serializable
private data class TabProperties(val title: String, val sheetId: Int = 0, val gridProperties: Grid = Grid())

@Serializable
private data class TabEntry(val properties: TabProperties)

@Serializable
private data class TabList(val sheets: List<TabEntry> = emptyList())

internal data class TabPlace(val sheetId: Int, val columnCount: Int)

private fun address(path: String, vararg query: Pair<String, String?>) = path.toHttpUrl().newBuilder()
    .apply { for ((name, value) in query) if (value != null) addQueryParameter(name, value) }
    .build()

internal suspend fun GoogleRequest.findSpreadsheet(): FoundSpreadsheet? {
    var inTrash: FoundSpreadsheet? = null
    var token: String? = null
    while (true) {
        val url = address(
            DRIVE_FILES,
            "q" to "appProperties has { key='dreamer' and value='diary' }",
            "fields" to "nextPageToken,files(id,trashed)",
            "orderBy" to "createdTime",
            "pageSize" to "100",
            "pageToken" to token,
        )
        val page = format.decodeFromString<FoundPage>(send(url, null))
        page.files.find { !it.trashed }?.let { return it }
        inTrash = inTrash ?: page.files.firstOrNull()
        token = page.nextPageToken ?: return inTrash
    }
}

internal suspend fun GoogleRequest.createSpreadsheet(): String {
    val fields = buildJsonObject {
        put("name", "夢貘日記")
        put("mimeType", "application/vnd.google-apps.spreadsheet")
        putJsonObject("appProperties") { put("dreamer", "diary") }
    }
    val created = format.decodeFromString<Created>(send(address(DRIVE_FILES, "fields" to "id"), fields)).id
    return findSpreadsheet()?.takeUnless(FoundSpreadsheet::trashed)?.id ?: created
}

private fun cellOf(text: String) = buildJsonObject {
    if (text.isNotEmpty()) putJsonObject(VALUE) { put("stringValue", text) }
}

private fun JsonObjectBuilder.putRows(rows: List<List<String>>) {
    putJsonArray("rows") {
        for (row in rows) addJsonObject { putJsonArray("values") { for (cell in row) add(cellOf(cell)) } }
    }
    put("fields", VALUE)
}

internal fun updateCells(sheetId: Int, row: Int, column: Int, values: List<String>) = buildJsonObject {
    putJsonObject("updateCells") {
        putJsonObject("start") {
            put("sheetId", sheetId)
            put("rowIndex", row)
            put("columnIndex", column)
        }
        putRows(listOf(values))
    }
}

internal fun clearRow(sheetId: Int, row: Int) = buildJsonObject {
    putJsonObject("updateCells") {
        putJsonObject("range") {
            put("sheetId", sheetId)
            put("startRowIndex", row)
            put("endRowIndex", row + 1)
        }
        put("fields", VALUE)
    }
}

internal fun appendColumns(sheetId: Int, amount: Int) = buildJsonObject {
    putJsonObject("appendDimension") {
        put("sheetId", sheetId)
        put("dimension", "COLUMNS")
        put("length", amount)
    }
}

internal fun appendRows(sheetId: Int, rows: List<List<String>>) = buildJsonObject {
    putJsonObject("appendCells") {
        put("sheetId", sheetId)
        putRows(rows)
    }
}

private fun addSheet(sheetId: Int, title: String) = buildJsonObject {
    putJsonObject("addSheet") {
        putJsonObject("properties") {
            put("sheetId", sheetId)
            put("title", title)
            putJsonObject("gridProperties") {
                put("rowCount", NEW_ROWS)
                put("columnCount", NEW_COLUMNS)
                put("frozenRowCount", 1)
            }
        }
    }
}

internal class Spreadsheet(private val google: GoogleRequest, private val id: String) {
    suspend fun read(tabs: List<Tab>): List<Cells> {
        val ranges = tabs.map { "ranges" to "'${it.title}'" }.toTypedArray()
        val answer = google.send(address("$SPREADSHEETS/$id/values:batchGet", *ranges), null)
        return format.decodeFromString<ValueRanges>(answer).valueRanges.map(ValueRange::values)
    }

    suspend fun update(requests: List<JsonObject>) {
        google.send(address("$SPREADSHEETS/$id:batchUpdate"), JsonObject(mapOf("requests" to JsonArray(requests))))
    }

    suspend fun prepare(): Map<Tab, TabPlace> {
        val fields = "sheets.properties(title,sheetId,gridProperties.columnCount)"
        val found = format.decodeFromString<TabList>(google.send(address("$SPREADSHEETS/$id", "fields" to fields), null))
            .sheets.associate { (tab) -> tab.title to TabPlace(tab.sheetId, tab.gridProperties.columnCount) }
        val used = found.values.mapTo(HashSet(), TabPlace::sheetId)
        val requests = mutableListOf<JsonObject>()
        val places = Tab.entries.associateWith { tab ->
            found[tab.title] ?: run {
                val sheetId = generateSequence(FIRST_ID) { it + 1 }.first(used::add)
                requests += addSheet(sheetId, tab.title)
                requests += updateCells(sheetId, 0, 0, tab.columns.map(Column::header))
                TabPlace(sheetId, NEW_COLUMNS)
            }
        }
        if (requests.isNotEmpty()) update(requests)
        return places
    }
}
