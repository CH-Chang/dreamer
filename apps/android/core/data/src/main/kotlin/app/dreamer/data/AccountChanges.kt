package app.dreamer.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

fun AccountRepository.onChange(scope: CoroutineScope, work: suspend () -> Unit) {
    scope.launch { user.map { it?.id }.distinctUntilChanged().drop(1).collect { work() } }
}
