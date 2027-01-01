package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Place
import app.dreamer.ui.Text
import app.dreamer.ui.Type

internal const val PRIVACY = "privacy"
internal const val TERMS = "terms"
private val places = mapOf(PRIVACY to Place.Privacy, TERMS to Place.Terms)
private val link = Regex("""\[(.+?)]\((.+?)\)""")

internal fun marked(text: String, annotation: (String) -> LinkAnnotation): AnnotatedString = buildAnnotatedString {
    var from = 0
    for (match in link.findAll(text)) {
        append(text, from, match.range.first)
        val (label, address) = match.destructured
        withLink(annotation(address)) { append(label) }
        from = match.range.last + 1
    }
    append(text, from, text.length)
}

@Composable
internal fun Marked(text: String, modifier: Modifier = Modifier, style: TextStyle = Type.body, color: Color = Color.Unspecified) {
    val navigator = LocalNavigator.current
    val accent = LocalPalette.current.accent
    val shown = remember(text, accent, navigator) {
        val styles = TextLinkStyles(SpanStyle(accent, textDecoration = TextDecoration.Underline))
        marked(text) { address ->
            val place = places[address]
            if (place != null) LinkAnnotation.Clickable(address, styles) { navigator.go(place) }
            else LinkAnnotation.Url(address, styles)
        }
    }
    Text(shown, modifier, style, color)
}
