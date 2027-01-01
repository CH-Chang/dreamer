package app.dreamer.data

import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject

internal sealed interface Write {
    val table: Table
    val key: String
}

internal class Save(override val table: Table, val entity: Entity) : Write {
    override val key = entity.id
}

internal class Remove(override val table: Table, override val key: String) : Write

internal fun conflict(message: String, reason: String? = null) = noticeOf(message, 409, reason)

private fun changedMeanwhile() = conflict("剛剛有其他變動，請再試一次", "changed")

private class Snapshot(val tables: Map<Table, Map<String, Entity>> = emptyMap()) {
    fun with(writes: List<Write>): Snapshot {
        val changed = writes.groupBy(Write::table).mapValues { (table, own) ->
            LinkedHashMap(tables[table].orEmpty()).apply {
                for (write in own) when (write) {
                    is Save -> put(write.key, write.entity)
                    is Remove -> remove(write.key)
                }
            }
        }
        return Snapshot(tables + changed)
    }
}

private fun Tab.holds(write: Write) =
    table == write.table && (write is Remove || constants.all { (field, value) -> (write as Save).entity[field] == value })

private fun Tab.isStored(values: Cells, entity: Entity): Boolean {
    val stored = readRows(this, values).findLast { it.key == entity.id }?.entity ?: return false
    return columns.all { it.encode(stored) == it.encode(entity) }
}

internal fun requestsFor(
    tab: Tab,
    place: TabPlace,
    values: Cells,
    writes: List<Write>,
    known: Map<String, Entity> = emptyMap(),
): List<JsonObject> {
    val rows = readRows(tab, values).groupBy(SheetRow::key)
    val headers = headersOf(values)
    val width = values.maxOfOrNull { it.size } ?: 0
    val added = if (values.isEmpty()) tab.columns.mapTo(mutableListOf<String>(), Column::header) else mutableListOf()
    fun positionOf(header: String): Int {
        val position = headers.indexOf(header)
        if (position != -1) return position
        if (header !in added) added += header
        return width + added.indexOf(header)
    }

    val updates = mutableListOf<JsonObject>()
    val appended = mutableListOf<List<String>>()
    for (write in writes) {
        val existing = rows[write.key].orEmpty()
        if (write !is Save) {
            existing.mapTo(updates) { clearRow(place.sheetId, it.index) }
            continue
        }
        val stored = existing.lastOrNull()
        if (stored == null) {
            val cells = tab.columns.map { it to it.encode(write.entity) }.filter { it.second.isNotEmpty() }
                .associate { (column, cell) -> positionOf(column.header) to cell }
            appended += List(cells.keys.maxOrNull()?.plus(1) ?: 0) { cells[it].orEmpty() }
            continue
        }
        val before = known[write.key]
        for (column in tab.columns) {
            val cell = column.encode(write.entity)
            val isNew = cell != column.encode(stored.entity) && (before == null || cell != column.encode(before))
            val lacksId = column.header == "id" && stored.read("id").isEmpty()
            if (isNew || lacksId) updates += updateCells(place.sheetId, stored.index, positionOf(column.header), listOf(cell))
        }
    }

    return buildList {
        if (added.isNotEmpty()) {
            val missing = width + added.size - place.columnCount
            if (missing > 0) add(appendColumns(place.sheetId, missing))
            add(updateCells(place.sheetId, 0, width, added))
        }
        addAll(updates)
        if (appended.isNotEmpty()) add(appendRows(place.sheetId, appended))
    }
}

private class Unique(val table: Table, val fields: List<String>, val message: String, val reason: String)

private val uniques = listOf(
    Unique(Table.Users, listOf("handle"), "這個 ID 已有人使用", "handle_taken"),
    Unique(Table.Identities, listOf("provider", "subject"), "這個登入方式已連結其他帳號", "identity_taken"),
)

private fun requireUnique(writes: List<Write>, read: Map<Tab, Cells>) {
    for (rule in uniques) {
        val own = writes.filter { it.table == rule.table }
        if (own.none { it is Save }) continue
        val rows = read.filterKeys { it.table == rule.table }.flatMap { (tab, values) -> readRows(tab, values) }
            .associateTo(mutableMapOf<String, Entity>()) { it.entity.id to it.entity }
        for (write in own) if (write is Save) rows[write.key] = write.entity else rows -= write.key
        for (write in own.filterIsInstance<Save>()) {
            val isTaken = rows.any { (id, row) -> id != write.key && rule.fields.all { row[it] == write.entity[it] } }
            if (isTaken) throw conflict(rule.message, rule.reason)
        }
    }
}

private val freshFor = 30.seconds

internal class SheetStore(private val sheet: Spreadsheet, private val clock: TimeSource = TimeSource.Monotonic) {
    private val reading = Mutex()
    private val writing = Mutex()
    private var snapshot: Snapshot? = null
    private var expiry: TimeMark? = null
    private var places: Map<Tab, TabPlace>? = null

    suspend fun all(table: Table): Collection<Entity> = current().tables[table].orEmpty().values

    suspend fun get(table: Table, key: String): Entity? = current().tables[table]?.get(key)

    suspend fun prepare() = writing.withLock { places = sheet.prepare() }

    suspend fun commit(writes: List<Write>) {
        if (writes.isNotEmpty() && !write(writes, emptyList())) throw changedMeanwhile()
    }

    suspend fun replace(before: List<Save>, after: List<Write>) = write(after, before)

    private suspend fun current(): Snapshot = reading.withLock {
        val kept = snapshot
        if (kept != null && expiry?.hasNotPassedNow() == true) return@withLock kept
        snapshot = null
        load().also {
            snapshot = it
            expiry = clock.markNow() + freshFor
        }
    }

    private suspend fun load(): Snapshot {
        val rows = Tab.entries.zip(sheet.read(Tab.entries)).flatMap { (tab, values) ->
            readRows(tab, values).map { Save(tab.table, it.entity) }
        }
        val loaded = Snapshot().with(rows)
        val users = loaded.tables[Table.Users].orEmpty().values
        val identities = loaded.tables[Table.Identities].orEmpty().values
        return loaded.with(pendingIdentities(users, identities).map { Save(Table.Identities, it) })
    }

    private suspend fun write(all: List<Write>, expected: List<Save>): Boolean = withContext(NonCancellable) {
        val writes = all.associateBy { it.table to it.key }.values.toList()
        writing.withLock {
            try {
                val isWritten = put(writes, expected)
                reading.withLock { snapshot = if (isWritten) snapshot?.with(writes) else null }
                isWritten
            } catch (error: Exception) {
                reading.withLock { snapshot = null }
                places = null
                throw error
            }
        }
    }

    private suspend fun put(writes: List<Write>, expected: List<Save>): Boolean {
        val tabs = Tab.entries.filter { tab -> writes.any(tab::holds) }
        val prepared = places ?: sheet.prepare().also { places = it }
        val read = tabs.zip(sheet.read(tabs)).toMap()
        val isUnchanged = expected.all { save ->
            read.any { (tab, values) -> tab.holds(save) && tab.isStored(values, save.entity) }
        }
        if (!isUnchanged) return false
        requireUnique(writes, read)
        val known = reading.withLock { snapshot }?.tables.orEmpty()
        val requests = read.flatMap { (tab, values) ->
            requestsFor(tab, prepared.getValue(tab), values, writes.filter(tab::holds), known[tab.table].orEmpty())
        }
        if (requests.isNotEmpty()) sheet.update(requests)
        return true
    }
}
