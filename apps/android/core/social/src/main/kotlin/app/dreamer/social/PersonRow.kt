package app.dreamer.social

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dreamer.data.Person
import app.dreamer.ui.Avatar
import app.dreamer.ui.Dim
import app.dreamer.ui.RowFrame
import app.dreamer.ui.Text

fun hasPage(handle: String) = !handle.startsWith("~")

@Composable
fun PersonRow(person: Person, onClick: (() -> Unit)?, end: @Composable () -> Unit = {}) = RowFrame(onClick) {
    Avatar(person.avatarUrl, person.handle, 44.dp)
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Identity(person)
        end()
    }
}

@Composable
private fun RowScope.Identity(person: Person) = Column(Modifier.weight(1f)) {
    Text(person.name)
    Dim(if (hasPage(person.handle)) "@${person.handle}" else "匿名聊天")
}
