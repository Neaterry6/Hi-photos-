package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R

val CaveatFontFamily = FontFamily(Font(R.font.caveat, FontWeight.Normal))
val FredokaFontFamily = FontFamily(
    Font(R.font.fredoka, FontWeight.Normal),
    Font(R.font.fredoka, FontWeight.Medium),
    Font(R.font.fredoka, FontWeight.SemiBold),
    Font(R.font.fredoka, FontWeight.Bold)
)
val NunitoFontFamily = FontFamily(
    Font(R.font.nunito, FontWeight.Normal),
    Font(R.font.nunito, FontWeight.Medium),
    Font(R.font.nunito, FontWeight.SemiBold),
    Font(R.font.nunito, FontWeight.Bold)
)
val SpaceGroteskFontFamily = FontFamily(
    Font(R.font.space_grotesk, FontWeight.Normal),
    Font(R.font.space_grotesk, FontWeight.Medium),
    Font(R.font.space_grotesk, FontWeight.Bold)
)

enum class AppThemePreset(
    val key: String,
    val label: String,
    val swatch: Color,
    val isDark: Boolean
) {
    PAPER("paper", "Warm Paper", Color(0xFFD32F27), false),
    DARK("dark", "Studio Dark", Color(0xFF182238), true),
    MIDNIGHT("midnight", "Midnight Ink", Color(0xFFAD91FF), true),
    WARM("warm", "Terracotta", Color(0xFFB77845), false),
    OCEAN("ocean", "Ocean Glass", Color(0xFF368FB2), false),
    FOREST("forest", "Botanical", Color(0xFF43866C), false),
    SUNSET("sunset", "Sunset Rose", Color(0xFFD54F70), false),
    CANDY("candy", "Peony Pop", Color(0xFFCE4E98), false),
    ROYAL("royal", "Royal Iris", Color(0xFF7653BD), false);

    companion object {
        fun fromKey(key: String?): AppThemePreset =
            entries.firstOrNull { it.key == key } ?: PAPER
    }
}

private fun paperLightScheme(accent: Color, accentContainer: Color, bg: Color, surfaceVar: Color) = lightColorScheme(
    primary = accent,
    onPrimary = Color.White,
    primaryContainer = accentContainer,
    onPrimaryContainer = Color(0xFF122040),
    secondary = Color(0xFF122040),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFEAE5D9),
    onSecondaryContainer = Color(0xFF122040),
    tertiary = Color(0xFF1F7A4D),
    onTertiary = Color.White,
    background = bg,
    onBackground = Color(0xFF122040),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF122040),
    surfaceVariant = surfaceVar,
    onSurfaceVariant = Color(0xFF4A5876),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = bg,
    surfaceContainer = surfaceVar,
    surfaceContainerHigh = Color(0xFFEAE4D7),
    outline = Color(0xFFD3CAB6),
    outlineVariant = Color(0xFFE3DDCF),
    error = Color(0xFFB3261F),
    onError = Color.White
)

private fun schemeFor(preset: AppThemePreset): ColorScheme = when (preset) {
    AppThemePreset.PAPER -> paperLightScheme(
        accent = Color(0xFFD32F27),
        accentContainer = Color(0xFFFDECEA),
        bg = Color(0xFFFAF8F3),
        surfaceVar = Color(0xFFF3F0E7)
    )
    AppThemePreset.WARM -> paperLightScheme(
        accent = Color(0xFFB77845),
        accentContainer = Color(0xFFF5E6D6),
        bg = Color(0xFFFBF7F1),
        surfaceVar = Color(0xFFF2E9DC)
    )
    AppThemePreset.OCEAN -> paperLightScheme(
        accent = Color(0xFF287FA0),
        accentContainer = Color(0xFFDDF1F8),
        bg = Color(0xFFF2F9FC),
        surfaceVar = Color(0xFFE5F1F6)
    )
    AppThemePreset.FOREST -> paperLightScheme(
        accent = Color(0xFF39765E),
        accentContainer = Color(0xFFDFEFE8),
        bg = Color(0xFFF3F9F4),
        surfaceVar = Color(0xFFE6F0E8)
    )
    AppThemePreset.SUNSET -> paperLightScheme(
        accent = Color(0xFFC94466),
        accentContainer = Color(0xFFFCE4EA),
        bg = Color(0xFFFFF5F4),
        surfaceVar = Color(0xFFF7E9EA)
    )
    AppThemePreset.CANDY -> paperLightScheme(
        accent = Color(0xFFC2428E),
        accentContainer = Color(0xFFF9E1F0),
        bg = Color(0xFFFFF4FB),
        surfaceVar = Color(0xFFF6E8F3)
    )
    AppThemePreset.ROYAL -> paperLightScheme(
        accent = Color(0xFF6B48B3),
        accentContainer = Color(0xFFEDE6FB),
        bg = Color(0xFFF7F4FF),
        surfaceVar = Color(0xFFECE6F7)
    )
    AppThemePreset.DARK -> darkColorScheme(
        primary = Color(0xFFFF6B63),
        onPrimary = Color(0xFF1A0807),
        primaryContainer = Color(0xFF471C1B),
        onPrimaryContainer = Color(0xFFFFDAD7),
        secondary = Color(0xFFC9D2E4),
        onSecondary = Color(0xFF122040),
        secondaryContainer = Color(0xFF24324E),
        onSecondaryContainer = Color(0xFFE8EDF6),
        background = Color(0xFF0F1626),
        onBackground = Color(0xFFF2EFE6),
        surface = Color(0xFF182238),
        onSurface = Color(0xFFF2EFE6),
        surfaceVariant = Color(0xFF1F2B44),
        onSurfaceVariant = Color(0xFFA6B2CC),
        surfaceContainerLowest = Color(0xFF0B111E),
        surfaceContainerLow = Color(0xFF141D30),
        surfaceContainer = Color(0xFF1A253C),
        surfaceContainerHigh = Color(0xFF23304C),
        outline = Color(0xFF33405C),
        outlineVariant = Color(0xFF26314A)
    )
    AppThemePreset.MIDNIGHT -> darkColorScheme(
        primary = Color(0xFFAD91FF),
        onPrimary = Color(0xFF1F1147),
        primaryContainer = Color(0xFF33265A),
        onPrimaryContainer = Color(0xFFEBDDFF),
        secondary = Color(0xFFF58EA6),
        onSecondary = Color(0xFF2C0E18),
        secondaryContainer = Color(0xFF3D2234),
        onSecondaryContainer = Color(0xFFFFD9E3),
        background = Color(0xFF141220),
        onBackground = Color(0xFFF4F1FF),
        surface = Color(0xFF1E1B2E),
        onSurface = Color(0xFFF4F1FF),
        surfaceVariant = Color(0xFF28243D),
        onSurfaceVariant = Color(0xFFB3ACC8),
        surfaceContainerLowest = Color(0xFF0F0D19),
        surfaceContainerLow = Color(0xFF191627),
        surfaceContainer = Color(0xFF211E32),
        surfaceContainerHigh = Color(0xFF2B2741),
        outline = Color(0xFF3F395C),
        outlineVariant = Color(0xFF2E2946)
    )
}

val HiPhotosTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = FredokaFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 36.sp,
        lineHeight = 42.sp
    ),
    headlineLarge = TextStyle(
        fontFamily = FredokaFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        lineHeight = 32.sp
    ),
    headlineMedium = TextStyle(
        fontFamily = FredokaFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 28.sp
    ),
    titleLarge = TextStyle(
        fontFamily = FredokaFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp
    ),
    titleMedium = TextStyle(
        fontFamily = SpaceGroteskFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 15.sp,
        lineHeight = 20.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = NunitoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 15.sp,
        lineHeight = 22.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = NunitoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    bodySmall = TextStyle(
        fontFamily = NunitoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelLarge = TextStyle(
        fontFamily = NunitoFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        lineHeight = 18.sp
    ),
    labelMedium = TextStyle(
        fontFamily = SpaceGroteskFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelSmall = TextStyle(
        fontFamily = SpaceGroteskFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp
    )
)

val HiPhotosShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun HiPhotosTheme(
    preset: AppThemePreset = AppThemePreset.PAPER,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = schemeFor(preset),
        typography = HiPhotosTypography,
        shapes = HiPhotosShapes,
        content = content
    )
}
