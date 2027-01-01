package app.dreamer.ui

import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.BoundsTransform
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.SharedTransitionScope.ResizeMode
import androidx.compose.animation.core.VisibilityThreshold
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.ContentScale
import app.dreamer.engraving.LocalCalm

@OptIn(ExperimentalSharedTransitionApi::class)
val LocalSharedScope = compositionLocalOf<SharedTransitionScope?> { null }
val LocalPlaceScope = compositionLocalOf<AnimatedVisibilityScope?> { null }

@OptIn(ExperimentalSharedTransitionApi::class)
private val travel = BoundsTransform { _, _ -> spring(0.8f, 380f, Rect.VisibilityThreshold) }

@Composable
@OptIn(ExperimentalSharedTransitionApi::class)
fun Modifier.dreamPicture(id: String): Modifier {
    val place = LocalPlaceScope.current ?: return this
    val shared = LocalSharedScope.current ?: return this
    if (LocalCalm.current) return this
    return with(shared) {
        sharedBounds(
            sharedContentState = rememberSharedContentState("dream $id"),
            animatedVisibilityScope = place,
            enter = fadeIn(tween(300)),
            exit = fadeOut(tween(300)),
            boundsTransform = travel,
            resizeMode = ResizeMode.scaleToBounds(ContentScale.Crop),
        )
    }
}
