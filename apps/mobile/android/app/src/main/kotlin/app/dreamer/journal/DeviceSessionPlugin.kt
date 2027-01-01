package app.dreamer.journal

import app.dreamer.data.webEntry
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

@CapacitorPlugin(name = "DeviceSession")
class DeviceSessionPlugin : Plugin() {
    private val session by lazy { context.webEntry().session() }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @PluginMethod
    fun read(call: PluginCall) = answer(call) {
        session.read()?.let {
            put("credentials", JSObject().put("server", session.server).put("userId", it.userId).put("token", it.token).put("issuedAt", it.issuedAt))
        }
    }

    @PluginMethod
    fun save(call: PluginCall) = answer(call) {
        fun text(name: String) = call.getString(name).orEmpty()
        put("isShared", session.save(text("server"), call.getObject("user").toString(), text("token"), text("signingKey")))
    }

    @PluginMethod
    fun clear(call: PluginCall) = answer(call) { session.clear() }

    @PluginMethod
    fun sign(call: PluginCall) = answer(call) {
        put("signature", checkNotNull(session.sign(call.getString("text").orEmpty())))
    }

    override fun handleOnDestroy() = scope.cancel()

    private fun answer(call: PluginCall, block: suspend JSObject.() -> Unit) {
        scope.launch {
            runCatching { JSObject().apply { block() } }.fold(call::resolve) { call.reject(it.message) }
        }
    }
}
