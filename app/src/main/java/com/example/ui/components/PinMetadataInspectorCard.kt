package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccessibilityNew
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.TravelExplore
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.model.DisplayPin
import com.example.model.PinSeoAeoMetadata
import com.example.ui.util.buildOgSeoJsonLd
import com.example.ui.util.copyTextToClipboard

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PinMetadataInspectorCard(
    pin: DisplayPin,
    aiMeta: PinSeoAeoMetadata?,
    isGenerating: Boolean,
    errorMessage: String?,
    onGenerateAiMeta: () -> Unit,
    onSearchKeyword: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var expanded by remember { mutableStateOf(false) }

    val ogTitle = aiMeta?.ogTitle?.ifBlank { null } ?: pin.effectiveOgTitle
    val ogDesc = aiMeta?.ogDescription?.ifBlank { null } ?: pin.effectiveOgDescription
    val altText = aiMeta?.altText?.ifBlank { null } ?: pin.effectiveAltText
    val geo = aiMeta?.geoLocation?.ifBlank { null } ?: pin.geoLocation.ifBlank { "Global" }
    val aeo = aiMeta?.aeoSummary?.ifBlank { null } ?: pin.aeoSummary.ifBlank {
        "Visual ${pin.category.lowercase()} reference by ${pin.authorName} hosted on ${pin.effectiveSourceDomain}."
    }
    val keywords = (aiMeta?.seoKeywords ?: pin.tags).distinct().take(8)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { expanded = !expanded }
                    .padding(horizontal = 14.dp, vertical = 14.dp)
                    .testTag("pin_metadata_toggle"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.TravelExplore,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Column {
                        Text(
                            text = "Details, Accessibility & SEO / GEO / AEO",
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = "Open Graph · Alt Text · Schema JSON-LD · ${pin.effectiveSourceDomain}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1
                        )
                    }
                }
                Icon(
                    imageVector = if (expanded) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                    contentDescription = if (expanded) "Collapse details" else "Expand details",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            AnimatedVisibility(visible = expanded) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 14.dp, end = 14.dp, bottom = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                    MetadataRow(
                        label = "OG Title",
                        value = ogTitle
                    )
                    MetadataRow(
                        label = "OG Description",
                        value = ogDesc
                    )
                    MetadataRow(
                        label = "Accessibility Alt Text (WCAG)",
                        value = altText,
                        icon = Icons.Outlined.AccessibilityNew
                    )
                    MetadataRow(
                        label = "GEO Context",
                        value = geo,
                        icon = Icons.Outlined.Public
                    )
                    MetadataRow(
                        label = "AEO Answer Summary",
                        value = aeo,
                        icon = Icons.Outlined.AutoAwesome
                    )
                    if (pin.license.isNotBlank()) {
                        MetadataRow(label = "License", value = pin.license)
                    }

                    if (keywords.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = "SEO Keywords",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                keywords.forEach { kw ->
                                    Surface(
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.clickable { onSearchKeyword(kw) }
                                    ) {
                                        Text(
                                            text = "#$kw",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }

                    if (errorMessage != null) {
                        ErrorBanner(message = errorMessage)
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = onGenerateAiMeta,
                            enabled = !isGenerating,
                            shape = CircleShape,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("generate_seo_aeo_button")
                        ) {
                            if (isGenerating) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    strokeWidth = 2.dp
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Refining...")
                            } else {
                                Icon(
                                    imageVector = Icons.Outlined.AutoAwesome,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Refine with AI")
                            }
                        }
                        OutlinedButton(
                            onClick = {
                                val enriched = pin.copy(
                                    ogTitle = ogTitle,
                                    ogDescription = ogDesc,
                                    altText = altText,
                                    geoLocation = geo,
                                    aeoSummary = aeo,
                                    tags = keywords
                                )
                                copyTextToClipboard(
                                    context,
                                    "Schema JSON-LD",
                                    buildOgSeoJsonLd(enriched)
                                )
                            },
                            shape = CircleShape,
                            modifier = Modifier.testTag("copy_json_ld_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.ContentCopy,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("JSON-LD")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MetadataRow(
    label: String,
    value: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector? = null
) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(14.dp)
                )
                Spacer(modifier = Modifier.width(4.dp))
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}
