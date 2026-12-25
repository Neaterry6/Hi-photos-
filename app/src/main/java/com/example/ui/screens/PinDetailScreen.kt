package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.ImageSearch
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.data.GeminiAiRepository
import com.example.data.WebImageRepository
import com.example.model.DisplayPin
import com.example.model.PinCommentDoc
import com.example.model.PinSeoAeoMetadata
import com.example.ui.components.ColorPaletteRow
import com.example.ui.components.PinCardItem
import com.example.ui.components.PinMetadataInspectorCard
import com.example.ui.util.buildOgSeoJsonLd
import com.example.ui.util.copyTextToClipboard
import com.example.ui.util.formatCompactCount
import com.example.ui.util.openGoogleLensForUrl
import com.example.ui.util.openUrlInBrowser
import com.example.ui.util.sharePinWithOg
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PinDetailScreen(
    pin: DisplayPin,
    similarPins: List<DisplayPin>,
    comments: List<PinCommentDoc>,
    currentUserId: String,
    isSaved: Boolean,
    isLiked: Boolean,
    geminiRepo: GeminiAiRepository,
    webImageRepo: WebImageRepository,
    onWebPinsLoaded: (List<DisplayPin>) -> Unit,
    onBack: () -> Unit,
    onSaveClick: (DisplayPin) -> Unit,
    onLikeClick: (DisplayPin) -> Unit,
    onSimilarPinClick: (DisplayPin) -> Unit,
    onVisualSearchKeyword: (String) -> Unit,
    onAddComment: (String) -> Unit,
    onDeleteCommunityPin: (() -> Unit)? = null
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var showMoreSheet by remember { mutableStateOf(false) }
    var showCommentsSheet by remember { mutableStateOf(false) }
    var commentText by remember { mutableStateOf("") }

    var aiMeta by remember(pin.id) { mutableStateOf<PinSeoAeoMetadata?>(null) }
    var aiMetaLoading by remember(pin.id) { mutableStateOf(false) }
    var aiMetaError by remember(pin.id) { mutableStateOf<String?>(null) }

    var webSimilarPins by remember(pin.id) { mutableStateOf<List<DisplayPin>>(emptyList()) }
    var loadingWebSimilar by remember(pin.id) { mutableStateOf(false) }

    LaunchedEffect(pin.id) {
        loadingWebSimilar = true
        val query = pin.tags.take(2).joinToString(" ").ifBlank {
            pin.title.split(" ").take(3).joinToString(" ")
        }
        webImageRepo.searchWebImages(query = query, sourceFilter = "All Web", page = 1)
            .onSuccess { fetched ->
                val filtered = fetched.filter { it.id != pin.id && it.imageUrl != pin.imageUrl }.take(8)
                webSimilarPins = filtered
                onWebPinsLoaded(filtered)
            }
        loadingWebSimilar = false
    }

    val combinedMore = remember(webSimilarPins, similarPins, pin.id) {
        (webSimilarPins + similarPins)
            .filter { it.id != pin.id }
            .distinctBy { it.imageUrl }
            .take(12)
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = innerPadding.calculateBottomPadding()),
            contentPadding = PaddingValues(bottom = 32.dp)
        ) {
            // 1. Pinterest-style full-width rounded hero image with floating Back + Google Lens buttons
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                        .clip(RoundedCornerShape(28.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                ) {
                    AsyncImage(
                        model = pin.imageUrl,
                        contentDescription = aiMeta?.altText?.ifBlank { null } ?: pin.effectiveAltText,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(pin.aspectRatio.coerceIn(0.68f, 1.25f))
                            .semantics { contentDescription = pin.effectiveAltText }
                    )

                    // Top-left floating back button
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                        shadowElevation = 2.dp,
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(12.dp)
                    ) {
                        IconButton(
                            onClick = onBack,
                            modifier = Modifier.testTag("pin_detail_back")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                contentDescription = "Back",
                                tint = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }

                    // Bottom-right floating Google Lens / Visual Search button
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                        shadowElevation = 2.dp,
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .padding(12.dp)
                    ) {
                        IconButton(
                            onClick = { openGoogleLensForUrl(context, pin.imageUrl) },
                            modifier = Modifier.testTag("pin_detail_lens_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.ImageSearch,
                                contentDescription = "Search similar image with Google Lens",
                                tint = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }

            // 2. Pinterest single horizontal action bar: ♡ count  💬 count  ↗  ⋯      [Save]
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = { onLikeClick(pin) },
                        modifier = Modifier.testTag("detail_like_button")
                    ) {
                        Icon(
                            imageVector = if (isLiked) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                            contentDescription = if (isLiked) "Unlike pin" else "Like pin",
                            tint = if (isLiked) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onBackground
                        )
                    }
                    Text(
                        text = formatCompactCount(pin.likesCount + if (isLiked) 1 else 0),
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onBackground
                    )

                    Spacer(modifier = Modifier.width(4.dp))

                    IconButton(
                        onClick = { showCommentsSheet = true },
                        modifier = Modifier.testTag("detail_comments_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ChatBubbleOutline,
                            contentDescription = "View comments",
                            tint = MaterialTheme.colorScheme.onBackground
                        )
                    }
                    Text(
                        text = formatCompactCount(comments.size),
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onBackground
                    )

                    IconButton(
                        onClick = { sharePinWithOg(context, pin) },
                        modifier = Modifier.testTag("pin_detail_share")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Share,
                            contentDescription = "Share pin with link and metadata",
                            tint = MaterialTheme.colorScheme.onBackground
                        )
                    }

                    IconButton(
                        onClick = { showMoreSheet = true },
                        modifier = Modifier.testTag("pin_detail_more_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.MoreHoriz,
                            contentDescription = "More pin options",
                            tint = MaterialTheme.colorScheme.onBackground
                        )
                    }

                    Spacer(modifier = Modifier.weight(1f))

                    Button(
                        onClick = { onSaveClick(pin) },
                        shape = RoundedCornerShape(18.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isSaved) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.primary,
                            contentColor = Color.White
                        ),
                        contentPadding = PaddingValues(horizontal = 22.dp, vertical = 12.dp),
                        modifier = Modifier.testTag("detail_save_button")
                    ) {
                        Text(
                            text = if (isSaved) "Saved" else "Save",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            // 3. Creator row, title, description, comment preview, Visit site pill button
            item {
                Column(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    // Author row
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.size(28.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    text = pin.authorName.take(1).uppercase(),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                        Text(
                            text = pin.authorName,
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onBackground,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Text(
                                text = pin.effectiveSourceDomain,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    }

                    // Title
                    Text(
                        text = pin.title,
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )

                    // Description
                    if (pin.description.isNotBlank()) {
                        Text(
                            text = pin.description,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    // Inline comment preview matching Pinterest screenshot
                    val previewComment = comments.lastOrNull()
                    Text(
                        text = buildAnnotatedString {
                            if (previewComment != null) {
                                append("\"${previewComment.text.take(65)}\"  ")
                                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onBackground)) {
                                    append("View all comments")
                                }
                            } else {
                                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onBackground)) {
                                    append("Add a comment")
                                }
                                append(" · Be the first to leave a note")
                            }
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { showCommentsSheet = true }
                            .padding(vertical = 4.dp)
                            .testTag("view_all_comments_button")
                    )

                    // Full-width pill "Visit site" button (Pinterest signature)
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .clickable { openUrlInBrowser(context, pin.effectiveSourceUrl) }
                            .testTag("visit_site_button")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 14.dp, horizontal = 16.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.OpenInBrowser,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Visit site",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }

                    // Palette swatches
                    if (pin.palette.isNotEmpty()) {
                        ColorPaletteRow(palette = pin.palette.take(5))
                    }

                    // Expandable Accessibility, OG, SEO, GEO & AEO Inspector
                    PinMetadataInspectorCard(
                        pin = pin,
                        aiMeta = aiMeta,
                        isGenerating = aiMetaLoading,
                        errorMessage = aiMetaError,
                        onGenerateAiMeta = {
                            if (!aiMetaLoading) {
                                aiMetaLoading = true
                                aiMetaError = null
                                scope.launch {
                                    geminiRepo.generatePinSeoAeo(pin)
                                        .onSuccess { aiMeta = it }
                                        .onFailure { aiMetaError = it.localizedMessage ?: "Failed to generate metadata." }
                                    aiMetaLoading = false
                                }
                            }
                        },
                        onSearchKeyword = onVisualSearchKeyword
                    )
                }
            }

            // 4. "More to explore" section (live web-pulled + in-app similar pins)
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "More to explore",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    if (loadingWebSimilar) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                "Pulling from web...",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            items(combinedMore.chunked(2), key = { row -> row.joinToString { it.id } }) { pair ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    pair.forEach { sim ->
                        PinCardItem(
                            pin = sim,
                            isSaved = false,
                            isLiked = false,
                            onPinClick = { onSimilarPinClick(sim) },
                            onSaveClick = { onSaveClick(sim) },
                            onLikeClick = { onLikeClick(sim) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
                }
            }
        }
    }

    // Comments Bottom Sheet
    if (showCommentsSheet) {
        ModalBottomSheet(
            onDismissRequest = { showCommentsSheet = false },
            containerColor = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("Comments (${comments.size})", style = MaterialTheme.typography.titleLarge)
                if (comments.isEmpty()) {
                    Text(
                        "No comments yet — share your first impression.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    comments.takeLast(20).forEach { c ->
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(c.authorName, style = MaterialTheme.typography.labelLarge)
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    c.text,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = commentText,
                        onValueChange = { commentText = it.take(500) },
                        placeholder = { Text("Add a comment...") },
                        singleLine = true,
                        shape = CircleShape,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("comment_input")
                    )
                    IconButton(
                        onClick = {
                            if (commentText.isNotBlank()) {
                                onAddComment(commentText.trim())
                                commentText = ""
                            }
                        },
                        enabled = commentText.isNotBlank(),
                        modifier = Modifier.testTag("comment_send_button")
                    ) {
                        Icon(
                            Icons.AutoMirrored.Outlined.Send,
                            contentDescription = "Post comment",
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }
    }

    // More Options (...) Bottom Sheet
    if (showMoreSheet) {
        ModalBottomSheet(
            onDismissRequest = { showMoreSheet = false },
            containerColor = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Pin Options", style = MaterialTheme.typography.titleLarge)
                Spacer(modifier = Modifier.height(4.dp))
                SheetActionRow(Icons.Outlined.ImageSearch, "Search with Google Lens") {
                    showMoreSheet = false
                    openGoogleLensForUrl(context, pin.imageUrl)
                }
                SheetActionRow(Icons.Outlined.Language, "Open source site (${pin.effectiveSourceDomain})") {
                    showMoreSheet = false
                    openUrlInBrowser(context, pin.effectiveSourceUrl)
                }
                SheetActionRow(Icons.Outlined.ContentCopy, "Copy image URL") {
                    showMoreSheet = false
                    copyTextToClipboard(context, "Image URL", pin.imageUrl)
                }
                SheetActionRow(Icons.Outlined.ContentCopy, "Copy OG / SEO / AEO JSON-LD") {
                    showMoreSheet = false
                    copyTextToClipboard(context, "JSON-LD", buildOgSeoJsonLd(pin))
                }
                SheetActionRow(Icons.Outlined.Share, "Share pin with OG details") {
                    showMoreSheet = false
                    sharePinWithOg(context, pin)
                }
                if (onDeleteCommunityPin != null && pin.ownerId == currentUserId && pin.isCommunity) {
                    SheetActionRow(
                        icon = Icons.Outlined.DeleteOutline,
                        label = "Delete community pin",
                        tint = MaterialTheme.colorScheme.error
                    ) {
                        showMoreSheet = false
                        onDeleteCommunityPin()
                    }
                }
            }
        }
    }
}

@Composable
private fun SheetActionRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    tint: Color = MaterialTheme.colorScheme.onSurface,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color.Transparent,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(imageVector = icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
            Text(label, style = MaterialTheme.typography.labelLarge, color = tint)
        }
    }
}
