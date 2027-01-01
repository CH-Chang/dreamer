package app.dreamer.data

import androidx.datastore.core.DataStore
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.Serializable
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

enum class ConnectionMode { Server, Drive }

enum class DriveProblem { Access, Missing }

@Serializable
data class Connection(val mode: ConnectionMode? = null, val server: String? = null, val aiOffered: Boolean = false) {
    val isDrive get() = mode == ConnectionMode.Drive
    val offersAi get() = isDrive && !aiOffered
    val capabilities get() = if (isDrive) Capabilities.Drive else Capabilities.Server
}

class Capabilities private constructor(isShared: Boolean) {
    val isServer = isShared
    val community = isShared
    val social = isShared
    val comments = isShared
    val sharing = isShared
    val handles = isShared
    val visibility = isShared
    val quotas = isShared
    val admin = isShared
    val systemAi = isShared

    companion object {
        val Server = Capabilities(true)
        val Drive = Capabilities(false)
    }
}

@Singleton
class ConnectionStore @Inject internal constructor(private val saved: DataStore<Connection>, private val builtIn: HttpUrl) {
    private val memory by lazy { MutableStateFlow(runBlocking { saved.data.first() }) }
    private val trouble = MutableStateFlow<DriveProblem?>(null)

    val connection: Flow<Connection> = flow { emitAll(memory) }.flowOn(Dispatchers.IO)
    val problem = trouble.asStateFlow()

    val isDrive get() = memory.value.isDrive

    internal val server get() = memory.value.server?.toHttpUrlOrNull() ?: builtIn

    val address get() = server.origin

    suspend fun connectServer(address: String) = change { it.copy(mode = ConnectionMode.Server, server = address) }

    suspend fun connectDrive() = change { it.copy(mode = ConnectionMode.Drive) }

    suspend fun finishAiOffer() = change { it.copy(aiOffered = true) }

    suspend fun disconnect() = leave { it.copy(mode = null, aiOffered = false) }

    internal suspend fun closeDrive() = leave { it.copy(aiOffered = false) }

    internal fun report(problem: DriveProblem?) {
        trouble.value = problem
    }

    private suspend fun leave(change: (Connection) -> Connection) {
        report(null)
        change(change)
    }

    private suspend fun change(change: (Connection) -> Connection) {
        memory.value = saved.updateData(change)
    }
}
