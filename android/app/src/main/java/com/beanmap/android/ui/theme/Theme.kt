package com.beanmap.android.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Espresso = Color(0xFF35271F)
private val Roast = Color(0xFF8D674C)
private val Cream = Color(0xFFF4EFE6)
private val Forest = Color(0xFF6B8061)
private val Paper = Color(0xFFFFFEFA)
private val Page = Color(0xFFF8F6F2)
private val Muted = Color(0xFF74685F)
private val Line = Color(0xFFE6DFD5)

private val LightColors = lightColorScheme(
    primary = Espresso,
    onPrimary = Color.White,
    primaryContainer = Cream,
    onPrimaryContainer = Espresso,
    secondary = Forest,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE4EADF),
    onSecondaryContainer = Color(0xFF263A23),
    tertiary = Roast,
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFF1E4D8),
    onTertiaryContainer = Espresso,
    background = Page,
    onBackground = Espresso,
    surface = Paper,
    onSurface = Espresso,
    surfaceVariant = Cream,
    onSurfaceVariant = Muted,
    outline = Line,
    outlineVariant = Color(0xFFEEE9E1),
    error = Color(0xFFBA1A1A),
    onError = Color.White,
)

private val DarkColors = darkColorScheme(
    primary = Cream,
    onPrimary = Espresso,
    primaryContainer = Color(0xFF594638),
    onPrimaryContainer = Cream,
    secondary = Color(0xFFA8BC9E),
    onSecondary = Color(0xFF253A22),
    secondaryContainer = Color(0xFF3B5136),
    onSecondaryContainer = Color(0xFFD1E7C8),
    tertiary = Color(0xFFD4B397),
    onTertiary = Color(0xFF3A2719),
    tertiaryContainer = Color(0xFF5B412D),
    onTertiaryContainer = Color(0xFFF4DCC5),
    background = Color(0xFF181511),
    onBackground = Color(0xFFEEE7DE),
    surface = Color(0xFF221D18),
    onSurface = Color(0xFFEEE7DE),
    surfaceVariant = Color(0xFF342C25),
    onSurfaceVariant = Color(0xFFC5B9AC),
    outline = Color(0xFF8A7E72),
    outlineVariant = Color(0xFF4B4037),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
)

@Composable
fun BeanmapTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (isSystemInDarkTheme()) DarkColors else LightColors,
        content = content,
    )
}
