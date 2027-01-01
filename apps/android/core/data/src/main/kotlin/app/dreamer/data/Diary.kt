package app.dreamer.data

import java.time.Instant
import java.util.UUID
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

private const val MAX_WORKS = 30
private const val SETTLING_MS = 10 * 60_000L
private const val LOSING_ATTEMPTS = 3

private infix fun String.set(value: String) = this to JsonPrimitive(value)

private fun Entity.isGiven(field: String) = (get(field) as? JsonPrimitive)?.booleanOrNull == true

private fun Entity.number(field: String) = (get(field) as? JsonPrimitive)?.doubleOrNull ?: 0.0

private fun array(items: List<JsonElement>) = JsonArray(items)

private val byTime = compareBy<Entity>({ it.text("date") }, { it.text("created_at") })
private val byCreation = compareBy<Entity>({ it.text("created_at") }, { it.id })
private val byOrder = compareBy<Entity>({ it.number("sort_order") }, { it.id })

private fun unsigned() = noticeOf("請先登入", 401)

private fun ended() = conflict("此作品已結束生成")

internal class Diary(
    private val store: SheetStore,
    private val owner: String,
    private val now: () -> Instant = Instant::now,
    private val createId: () -> String = { "${UUID.randomUUID()}" },
    private val hasFile: suspend (String) -> Boolean,
) {
    suspend fun call(procedure: String, arguments: List<JsonElement>): JsonElement {
        val first = textOf(arguments.getOrNull(0))
        val second = textOf(arguments.getOrNull(1))
        val fields = arguments.lastOrNull() as? JsonObject ?: JsonObject(emptyMap())
        return when (procedure) {
            "users/profile" -> store.get(Table.Users, owner)?.let(::JsonObject) ?: JsonNull
            "users/update" -> updateUser(fields)
            "users/listIdentities" -> identities()
            "users/exportData" -> export()
            "dreams/listMonth" -> month("${first.padStart(4, '0')}-${second.padStart(2, '0')}")
            "dreams/listAll" -> array(own(Table.Dreams).sortedWith(byTime.reversed()).map(::viewOf))
            "dreams/get" -> dream(first)
            "dreams/create" -> createDream(fields)
            "dreams/update" -> updateDream(first, fields)
            "dreams/delete" -> deleteDream(first)
            "dreams/history" -> history(first)
            "categories/list" -> array(own(Table.Categories).sortedWith(byOrder).map(::categoryOf))
            "categories/create" -> createCategory(fields)
            "categories/update" -> updateCategory(first, fields)
            "categories/delete" -> deleteCategory(first)
            "artworks/list" -> {
                requireDream(first)
                works { it.text("dream_id") == first }
            }
            "artworks/listMine" -> works { it.text("user_id") == owner }
            "artworks/begin" -> begin(fields)
            "artworks/finish" -> finish(first, second)
            "artworks/fail" -> end(first, mapOf("status" set "failed"))
            "artworks/setOperation" -> setOperation(first, arguments.getOrNull(1))
            "artworks/restore" -> restore(first)
            "artworks/delete" -> deleteWork(first)
            "models/list" -> models()
            "models/save" -> saveModel(first, fields)
            else -> throw noticeOf("這種連線方式沒有這項功能", 404)
        }
    }

    suspend fun markLost(source: String) {
        val settledBefore = now().toEpochMilli() - SETTLING_MS
        val works = store.all(Table.Artworks).filter { it.text("url") == source && it.text("status") == "done" }
        for (work in works) {
            val updated = runCatching { Instant.parse(work.text("updated_at")).toEpochMilli() }.getOrDefault(0L)
            if (updated > settledBefore) continue
            for (attempt in 1..LOSING_ATTEMPTS) if (lose(work.id, source)) break
        }
    }

    private fun time() = isoOf(now())

    private suspend fun own(table: Table) = store.all(table).filter { it.text("user_id") == owner }

    private suspend fun user() = store.get(Table.Users, owner) ?: throw unsigned()

    private fun viewOf(entity: Entity) =
        JsonObject(entity - "user_id" + ("is_mine" to JsonPrimitive(entity.text("user_id") == owner)))

    private fun workOf(entity: Entity): JsonObject {
        val view = viewOf(entity.settled(now()))
        return if (view.isGiven("is_mine")) view else JsonObject(view + ("operation" set ""))
    }

    private fun categoryOf(entity: Entity) = JsonObject(entity - "user_id")

    private suspend fun updateUser(patch: Entity): JsonElement {
        val updated = user().patched(patch, userRules)
        store.commit(listOf(Save(Table.Users, updated)))
        return JsonObject(updated)
    }

    private suspend fun identities() = array(
        own(Table.Identities).sortedWith(byCreation)
            .map { entity -> JsonObject(entity.filterKeys { it in setOf("id", "provider", "email", "created_at") }) },
    )

    private suspend fun month(prefix: String) =
        array(own(Table.Dreams).filter { it.text("date").startsWith(prefix) }.sortedWith(byTime).map(::viewOf))

    private suspend fun requireDream(id: String, label: String = "夢境"): Entity {
        val dream = store.get(Table.Dreams, id) ?: throw notFound(label)
        if (dream.text("visibility") != "public" && dream.text("user_id") != owner) throw notFound(label)
        return dream
    }

    private suspend fun requireOwnDream(id: String): Entity {
        val dream = requireDream(id)
        if (dream.text("user_id") != owner) throw forbidden()
        return dream
    }

    private suspend fun dream(id: String): JsonElement {
        val dream = requireDream(id)
        val author = store.get(Table.Users, dream.text("user_id"))?.let { user ->
            val name = user.text("name")
            val email = user.text("email")
            val isHidden = name.isBlank() || email.isNotEmpty() && name.contains(email, ignoreCase = true)
            JsonObject(
                mapOf(
                    "handle" set user.text("handle"),
                    "name" set if (isHidden) user.text("handle") else name,
                    "avatar_url" set user.text("avatar_url"),
                    "bio" set user.text("bio"),
                ),
            )
        }
        return JsonObject(viewOf(dream) + ("author" to (author ?: JsonNull)))
    }

    private suspend fun createDream(input: Entity): JsonElement {
        val user = user()
        val time = time()
        val none = JsonArray(emptyList())
        val blank = mapOf(
            "id" set createId(),
            "user_id" set owner,
            "date" set requirePastDay(input["date"], now()),
            "kind" set "night",
            "title" set "",
            "title_candidates" to none,
            "description" set requireText(input["description"], "夢境內容"),
            "tags" to none,
            "visibility" set user.text("default_visibility"),
            "created_at" set time,
            "updated_at" set time,
        )
        val written = blank.patched(input, dreamRules)
        val title = written.text("title").ifEmpty { written.texts("title_candidates").firstOrNull().orEmpty() }
        val dream = written + ("title" set title)
        store.commit(listOf(Save(Table.Dreams, dream)))
        return viewOf(dream)
    }

    private suspend fun updateDream(id: String, patch: Entity): JsonElement {
        val current = requireOwnDream(id)
        val time = time()
        val dream = current.patched(patch, dreamRules) + ("updated_at" set time)
        val changes = changesBetween(current, dream)
        if (changes.isEmpty()) return viewOf(current)
        store.commit(listOf(Save(Table.Dreams, dream), logOf(id, fitChanges(changes), time)))
        return viewOf(dream)
    }

    private fun logOf(dreamId: String, changes: JsonObject, time: String) = Save(
        Table.EditLogs,
        mapOf("id" set createId(), "dream_id" set dreamId, "changes" to changes, "created_at" set time),
    )

    private suspend fun deleteDream(id: String): JsonElement {
        requireOwnDream(id)
        val attached = listOf(Table.Artworks, Table.Comments, Table.EditLogs).flatMap { table ->
            store.all(table).filter { it.text("dream_id") == id }.map { Remove(table, it.id) }
        }
        store.commit(attached + Remove(Table.Dreams, id))
        return JsonNull
    }

    private suspend fun history(id: String): JsonElement {
        if (requireDream(id).text("user_id") != owner) throw notFound("夢境")
        return array(store.all(Table.EditLogs).filter { it.text("dream_id") == id }.sortedWith(byCreation).map(::JsonObject))
    }

    private suspend fun requireCategory(id: String): Entity {
        val category = store.get(Table.Categories, id) ?: throw notFound("類別")
        if (category.text("user_id") != owner) throw forbidden()
        return category
    }

    private suspend fun createCategory(input: Entity): JsonElement {
        user()
        val last = own(Table.Categories).maxOfOrNull { it.number("sort_order") } ?: 0.0
        val blank = mapOf(
            "id" set createId(),
            "user_id" set owner,
            "name" set requireText(input["name"], "類別名稱"),
            "color" set "",
            "icon" set "",
            "sort_order" to if (last % 1 == 0.0) JsonPrimitive(last.toLong() + 1) else JsonPrimitive(last + 1),
            "created_at" set time(),
        )
        return saveCategory(blank.patched(input, categoryRules))
    }

    private suspend fun updateCategory(id: String, patch: Entity) = saveCategory(requireCategory(id).patched(patch, categoryRules))

    private suspend fun saveCategory(category: Entity): JsonElement {
        store.commit(listOf(Save(Table.Categories, category)))
        return categoryOf(category)
    }

    private suspend fun deleteCategory(id: String): JsonElement {
        requireCategory(id)
        val dreams = own(Table.Dreams).filter { id in it.texts("tags") }.map { dream ->
            val kept = dream.texts("tags").filter { it != id }.map(::JsonPrimitive)
            Save(Table.Dreams, dream + ("tags" to JsonArray(kept)))
        }
        store.commit(dreams + Remove(Table.Categories, id))
        return JsonNull
    }

    private fun isVisible(work: Entity) =
        work.text("dream_id").isNotEmpty() && (work.text("status") != "lost" || work.text("user_id") == owner)

    private suspend fun works(isWanted: (Entity) -> Boolean) = array(
        store.all(Table.Artworks).filter { isWanted(it) && isVisible(it) }.sortedWith(byCreation.reversed()).map(::workOf),
    )

    private suspend fun requireWork(id: String): Entity {
        val work = store.get(Table.Artworks, id)?.takeIf(::isVisible) ?: throw notFound("作品")
        if (work.text("user_id") != owner) {
            requireDream(work.text("dream_id"), "作品")
            throw forbidden()
        }
        return work
    }

    private suspend fun change(work: Entity, fields: Entity): JsonElement {
        val updated = work + fields + ("updated_at" set time())
        if (!store.replace(listOf(Save(Table.Artworks, work)), listOf(Save(Table.Artworks, updated)))) {
            throw conflict("此作品的狀態剛剛改變，請重新整理")
        }
        return workOf(updated)
    }

    private suspend fun end(id: String, fields: Entity): JsonElement {
        val work = requireWork(id)
        if (work.text("status") != "generating") throw ended()
        return change(work, fields)
    }

    private suspend fun begin(input: Entity): JsonElement {
        val user = user()
        val kind = requireValid(input["kind"], "作品類型") { it == "comic" || it == "video" }
        val mode = requireValid(input["mode"], "AI 模式") { it == "system" || it == "custom" }
        val dream = requireOwnDream(input.text("dreamId"))
        val withKey = mode == "custom" && input.isGiven("withKey")
        if (!withKey && !isProject(user.text("custom_gcp_project_id"))) throw invalid("自訂模式需要先設定 GCP 專案或金鑰")
        val kept = store.all(Table.Artworks)
            .count { it.text("dream_id") == dream.id && it.text("status") in setOf("done", "generating") }
        if (kept >= MAX_WORKS) throw invalid("一個夢最多 $MAX_WORKS 個作品")
        val choice = choiceOf(ModelKind.entries.first { it.key == kind }, withKey)
        val time = time()
        val work = mapOf(
            "id" set createId(),
            "dream_id" set dream.id,
            "user_id" set owner,
            "kind" set kind,
            "status" set "generating",
            "url" set "",
            "mode" set mode,
            "operation" set "",
            "with_character" to JsonPrimitive(input.isGiven("withCharacter")),
            "model" set choice.model,
            "options" to optionsOf(choice),
            "created_at" set time,
            "updated_at" set time,
        )
        store.commit(listOf(Save(Table.Artworks, work)))
        return workOf(work)
    }

    private suspend fun finish(id: String, source: String): JsonElement {
        if (!isDriveFile(source)) throw invalid("檔案位置不正確")
        val isTaken = store.all(Table.Artworks).any { it.text("url") == source && it.text("user_id") != owner } ||
            store.all(Table.Users).any { it.text("avatar_url") == source && it.id != owner }
        if (isTaken) throw noticeOf("這個檔案已被其他人使用", 403)
        return end(id, mapOf("status" set "done", "url" set source))
    }

    private suspend fun setOperation(id: String, operation: JsonElement?): JsonElement {
        val work = requireWork(id).settled(now())
        if (work.text("mode") != "custom") throw invalid("此作品的 AI 模式不支援此操作")
        if (work.text("status") != "generating") throw ended()
        if (work.text("operation").isNotEmpty()) throw conflict("此作品已開始生成")
        return change(work, mapOf("operation" set requireText(operation, "生成進度")))
    }

    private suspend fun requireLost(id: String): Entity {
        val work = requireWork(id)
        if (work.text("status") != "lost") throw conflict("此作品沒有遺失，請重新整理")
        return work
    }

    private suspend fun restore(id: String): JsonElement {
        val work = requireLost(id)
        if (!hasFile(work.text("url"))) throw conflict("雲端硬碟裡還是找不到這個檔案")
        return change(work, mapOf("status" set "done"))
    }

    private suspend fun deleteWork(id: String): JsonElement {
        val dreamId = requireLost(id).text("dream_id")
        val comments = store.all(Table.Comments).filter { it.text("dream_id") == dreamId && it.text("target_id") == id }
        store.commit(comments.map { Remove(Table.Comments, it.id) } + Remove(Table.Artworks, id))
        return JsonNull
    }

    private suspend fun lose(id: String, source: String): Boolean {
        val work = store.get(Table.Artworks, id) ?: return true
        if (work.text("status") != "done" || work.text("url") != source) return true
        val dream = store.get(Table.Dreams, work.text("dream_id")) ?: return true
        val time = time()
        val before = mutableListOf(Save(Table.Artworks, work))
        val after = mutableListOf(Save(Table.Artworks, work + ("status" set "lost") + ("updated_at" set time)))
        val changes = mutableMapOf<String, JsonElement>("lost" to changeOf(work.text("kind"), ""))
        val remaining = store.all(Table.Artworks)
            .find { it.id != id && it.text("dream_id") == dream.id && it.text("status") == "done" }
        if (remaining != null) before += Save(Table.Artworks, remaining)
        else if (dream.text("visibility") == "public") {
            before += Save(Table.Dreams, dream)
            after += Save(Table.Dreams, dream + ("visibility" set "private") + ("updated_at" set time))
            changes["visibility"] = changeOf("public", "private")
        }
        return store.replace(before, after + logOf(dream.id, JsonObject(changes), time))
    }

    private suspend fun choiceOf(kind: ModelKind, withKey: Boolean = false): ModelChoice {
        val saved = store.get(Table.Settings, kind.key)?.let { setting ->
            ModelChoice(setting.text("model"), (setting["options"] as? JsonObject).orEmpty().mapValues { textOf(it.value) })
        }
        return fitChoice(kind, saved, withKey)
    }

    private suspend fun models() =
        JsonObject(ModelKind.entries.associate { kind -> kind.key to choiceJson(choiceOf(kind)) })

    private suspend fun saveModel(kind: String, input: JsonObject): JsonElement {
        user()
        val use = ModelKind.entries.find { it.key == kind } ?: throw invalid("模型用途不正確")
        val choice = Json.decodeFromJsonElement(ModelChoice.serializer(), input)
        if (fitChoice(use, choice) != choice) throw invalid("不支援此模型或選項")
        val setting = choiceJson(choice) + ("id" set kind) + ("updated_at" set time())
        store.commit(listOf(Save(Table.Settings, setting)))
        return choiceJson(choice)
    }

    private suspend fun export(): JsonElement {
        val user = user()
        val dreams = own(Table.Dreams)
        val ids = dreams.mapTo(HashSet()) { it.id }
        val author = (dreams.firstOrNull()?.let { dream(it.id) } as? JsonObject)?.get("author")
        return buildJsonObject {
            put("user", JsonObject(user))
            put("dreams", array(dreams.map(::viewOf)))
            put("categories", array(own(Table.Categories).map(::categoryOf)))
            put("artworks", array(own(Table.Artworks).filter { it.text("dream_id").isNotEmpty() }.map(::workOf)))
            put("comments", array(own(Table.Comments).map { JsonObject(viewOf(it) + ("author" to (author ?: JsonNull))) }))
            put("editLogs", array(store.all(Table.EditLogs).filter { it.text("dream_id") in ids }.map(::JsonObject)))
            for (empty in listOf("following", "blocked", "conversations")) putJsonArray(empty) {}
            putJsonObject("matching") {
                put("profile", JsonNull)
                putJsonArray("blocked") {}
                putJsonArray("chats") {}
            }
            putJsonObject("security") {
                put("two_step", false)
                putJsonArray("passkeys") {}
            }
        }
    }
}

private val ModelKind.key get() = name.lowercase()

private fun optionsOf(choice: ModelChoice) = JsonObject(choice.options.mapValues { JsonPrimitive(it.value) })

private fun choiceJson(choice: ModelChoice) = JsonObject(mapOf("model" set choice.model, "options" to optionsOf(choice)))

internal fun needsConsent(reason: String) = conflict("請先確認年齡並同意服務條款", reason)

internal suspend fun SheetStore.signIn(
    account: DriveAccount,
    language: String,
    acceptedTerms: Boolean,
    now: () -> Instant = Instant::now,
    createId: () -> String = { "${UUID.randomUUID()}" },
): Entity {
    existingUser(account, acceptedTerms, now)?.let { return it }
    if (!acceptedTerms) throw needsConsent("needs_terms")
    val identities = all(Table.Identities)
    val deleted = "deleted:${sha256("google:${account.permissionId}".toByteArray())}"
    val former = identities.find { it.text("provider") == "google" && it.text("subject") == deleted }?.text("user_id")
    val marks = identities.filter { former != null && it.text("user_id") == former }.map { Remove(Table.Identities, it.id) }
    val time = isoOf(now())
    val handle = suggestedHandle()
    val email = account.emailAddress.orEmpty()
    val user = mapOf(
        "id" set (former ?: "google-${account.permissionId}"),
        "email" set email,
        "handle" set handle,
        "handle_changed_at" set "",
        "name" set account.displayName.trim().ifEmpty { handle },
        "avatar_url" set account.photoLink.orEmpty().takeIf(::isAvatar).orEmpty(),
        "bio" set "",
        "default_visibility" set "private",
        "role" set "user",
        "language" set language,
        "ai_mode" set "custom",
        "custom_gcp_project_id" set "",
        "consented_at" set time,
        "created_at" set time,
    )
    val identity = mapOf(
        "id" set createId(),
        "user_id" set user.id,
        "provider" set "google",
        "subject" set account.permissionId,
        "email" set email,
        "created_at" set time,
    )
    try {
        commit(listOf(Save(Table.Users, user), Save(Table.Identities, identity)) + marks)
    } catch (error: ApiException) {
        return existingUser(account, acceptedTerms, now) ?: throw error
    }
    return user
}

private suspend fun SheetStore.existingUser(account: DriveAccount, acceptedTerms: Boolean, now: () -> Instant): Entity? {
    val identities = all(Table.Identities).filter { it.text("provider") == "google" }
    val identity = identities.find { it.text("subject") == account.permissionId }
        ?: account.emailAddress?.let { email -> identities.find { it.text("subject") == pendingSubject(email) } }
        ?: return null
    val user = get(Table.Users, identity.text("user_id")) ?: return null
    val consented = user.text("consented_at")
    if (consented.isEmpty() && !acceptedTerms) throw needsConsent("needs_consent")

    val address = account.emailAddress ?: identity.text("email")
    val updated = user + mapOf(
        "email" set if (user.text("email") == identity.text("email")) address else user.text("email"),
        "handle" set user.text("handle").ifEmpty { suggestedHandle() },
        "consented_at" set consented.ifEmpty { isoOf(now()) },
        "default_visibility" set "private",
        "ai_mode" set "custom",
    )
    val linked = identity + mapOf("subject" set account.permissionId, "email" set address)
    commit(
        listOfNotNull(
            Save(Table.Users, updated).takeIf { updated != user },
            Save(Table.Identities, linked).takeIf { linked != identity },
        ),
    )
    return updated
}
