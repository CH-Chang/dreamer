package app.dreamer.journal

import app.dreamer.data.AppInterface
import app.dreamer.data.webEntry
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "Interface")
class InterfacePlugin : Plugin() {
    @PluginMethod
    fun openNative(call: PluginCall) {
        call.resolve()
        activity.runOnUiThread { context.webEntry().interfaces().switchTo(AppInterface.Native, activity) }
    }
}
