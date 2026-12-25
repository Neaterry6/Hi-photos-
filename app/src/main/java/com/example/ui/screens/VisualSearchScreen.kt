package com.example.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.ImageSearch
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SuggestionChip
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.example.data.CuratedContent
import com.example.data.GeminiAiRepository
import com.example.data.WebImageRepository
import com.example.model.DisplayPin
import com.example.model.VisualSearchAnalysis
import com.example.ui.components.ErrorBanner
import com.example.ui.components.PinCardItem
import com.example.ui.util.openGoogleLensForImageUri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VisualSearchScreen(
    allPins: List<DisplayPin>,
    savedPinIds: Set<String>,
    likedPinIds: Set<String>,
    aiRepository: GeminiAiRepository,
    webImageRepository: WebImageRepository,
    initialQuery: String = "",
    onWebPinsLoaded: (List<DisplayPin>) -> Unit,
    onPinClick: (DisplayPin) -> Unit,
    onSaveClick: (DisplayPin) -> Unit,
    onLikeClick: (DisplayPin) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var query by remember { mutableStateOf(initialQuery) }
    var sourceFilter by remember { mutableStateOf("All Web") }
    var webResults by remember { mutableStateOf<List<DisplayPin>>(emptyList()) }
    var webLoading by remember { mutableStateOf(false) }
    var webError by remember { mutableStateOf<String?>(null) }

    var pickedUri by remember { mutableStateOf<Uri?>(null) }
    var pickedBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var analysis by remember { mutableStateOf<VisualSearchAnalysis?>(null) }
    var analysisLoading by remember { mutableStateOf(false) }
    var analysisError by remember { mutableStateOf<String?>(null) }

    fun runWebSearch(searchQuery: String, source: String = sourceFilter) {
        val clean = searchQuery.trim()
        if (source == "Hi Photos" || clean.isEmpty()) {
            webResults = emptyList()
            webError = null
            return
        }
        scope.launch {
            webLoading = true
            webError = null
            webImageRepository.searchWebImages(query = clean, sourceFilter = source, page = 1)
                .onSuccess { fetched ->
                    webResults = fetched
                    onWebPinsLoaded(fetched)
                }
                .onFailure { err ->
                    webError = err.localizedMessage ?: "No web images found."
                }
            webLoading = false
        }
    }

    LaunchedEffect(initialQuery) {
        if (initialQuery.isNotBlank()) {
            query = initialQuery
            runWebSearch(initialQuery, sourceFilter)
        }
    }

    val picker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            pickedUri = uri
            scope.launch {
                analysisError = null
                analysis = null
                val bmp = withContext(Dispatchers.IO) {
                    runCatching {
                        context.contentResolver.openInputStream(uri)?.use { stream ->
                            BitmapFactory.decodeStream(stream)?.let { src ->
                                val maxSide = maxOf(src.width, src.height)
                                if (maxSide > 1024) {
                                    val scale = 1024f / maxSide
                                    Bitmap.createScaledBitmap(
                                        src,
                                        (src.width * scale).toInt().coerceAtLeast(1),
                                        (src.height * scale).toInt().coerceAtLeast(1),
                                        true
                                    )
                                } else src
                            }
                        }
                    }.getOrNull()
                }
                if (bmp != null) {
                    pickedBitmap = bmp
                    analysisLoading = true
                    val res = aiRepository.analyzeImageStructured(bmp)
                    analysisLoading = false
                    res.onSuccess { parsed ->
                        analysis = parsed
                        query = parsed.query
                        runWebSearch(parsed.query, sourceFilter)
                    }.onFailure { err ->
                        analysisError = err.localizedMessage ?: "Visual analysis failed."
                    }
                } else {
                    analysisError = "Could not load selected image."
                }
            }
        }
    }

    val localMatches = remember(allPins, query) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) allPins.take(12)
        else allPins.filter { pin ->
            pin.title.lowercase().contains(q) ||
                pin.category.lowercase().contains(q) ||
                pin.description.lowercase().contains(q) ||
                pin.effectiveSourceDomain.lowercase().contains(q) ||
                pin.tags.any { q.contains(it.lowercase()) || it.lowercase().contains(q) }
        }
    }

    val combinedResults = remember(sourceFilter, webResults, localMatches) {
        when (sourceFilter) {
            "Hi Photos" -> localMatches.filter { !it.isWebResult }
            else -> (webResults + localMatches).distinctBy { it.imageUrl }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column {
                Text("Web & Visual Search", style = MaterialTheme.typography.headlineLarge)
                Text(
                    "Pull live photos from Openverse, Wikimedia & museums, match by photo with AI, or jump straight to Google Lens.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        item {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search web & apps (e.g. \"kyoto neon\", \"minimal room\")") },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                trailingIcon = {
                    IconButton(
                        onClick = { runWebSearch(query, sourceFilter) },
                        modifier = Modifier.testTag("visual_search_submit")
                    ) {
                        Icon(Icons.Outlined.Public, contentDescription = "Search web images", tint = MaterialTheme.colorScheme.primary)
                    }
                },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { runWebSearch(query, sourceFilter) }),
                singleLine = true,
                shape = CircleShape,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("visual_search_input")
            )
        }

        // Source chips (Pexels omitted as paused)
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(webImageRepository.sourceFilters, key = { it }) { src ->
                    FilterChip(
                        selected = src == sourceFilter,
                        onClick = {
                            sourceFilter = src
                            if (query.isNotBlank()) runWebSearch(query, src)
                        },
                        label = { Text(src) },
                        shape = CircleShape,
                        modifier = Modifier.testTag("source_chip_${src.lowercase().replace(" ", "_")}")
                    )
                }
            }
        }

        // Dual Visual Search + Google Lens actions
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = {
                        picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    },
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(52.dp)
                        .testTag("visual_search_pick_photo")
                ) {
                    Icon(Icons.Outlined.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Match Photo", maxLines = 1)
                }
                OutlinedButton(
                    onClick = { openGoogleLensForImageUri(context, pickedUri) },
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(52.dp)
                        .testTag("visual_search_google_lens")
                ) {
                    Icon(Icons.Outlined.ImageSearch, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Google Lens", maxLines = 1)
                }
            }
        }

        if (pickedBitmap != null) {
            item {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(
                                bitmap = pickedBitmap!!.asImageBitmap(),
                                contentDescription = analysis?.altText?.ifBlank { "Selected visual search photo" } ?: "Selected photo",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(72.dp)
                                    .clip(RoundedCornerShape(14.dp))
                            )
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        Icons.Outlined.AutoAwesome,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("AI Image-to-Image Match", style = MaterialTheme.typography.titleMedium)
                                }
                                if (analysisLoading) {
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("Extracting query, alt text & matching web...", style = MaterialTheme.typography.bodySmall)
                                    }
                                } else if (analysis != null) {
                                    Text(
                                        "Matched: \"${analysis!!.query}\" · ${analysis!!.geoHint}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            OutlinedButton(
                                onClick = {
                                    pickedBitmap = null
                                    pickedUri = null
                                    analysis = null
                                    analysisError = null
                                }
                            ) {
                                Text("Clear")
                            }
                        }

                        analysis?.let { a ->
                            if (a.aeoSummary.isNotBlank()) {
                                Text(
                                    text = "AEO Summary: ${a.aeoSummary}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            if (a.altText.isNotBlank()) {
                                Text(
                                    text = "Alt text: ${a.altText}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (a.keywords.isNotEmpty()) {
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    a.keywords.forEach { kw ->
                                        SuggestionChip(
                                            onClick = {
                                                query = kw
                                                runWebSearch(kw, sourceFilter)
                                            },
                                            label = { Text("#$kw", style = MaterialTheme.typography.labelSmall) }
                                        )
                                    }
                                }
                            }
                            OutlinedButton(
                                onClick = { openGoogleLensForImageUri(context, pickedUri) },
                                shape = CircleShape,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Outlined.ImageSearch, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Open this exact photo in Google Lens")
                            }
                        }

                        if (analysisError != null) {
                            ErrorBanner(message = analysisError!!)
                        }
                    }
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Trending Web Searches", style = MaterialTheme.typography.titleMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CuratedContent.RANDOM_SEARCH_QUERIES.take(8).forEach { tag ->
                        SuggestionChip(
                            onClick = {
                                query = tag
                                runWebSearch(tag, sourceFilter)
                            },
                            label = { Text(tag, style = MaterialTheme.typography.labelMedium) }
                        )
                    }
                }
            }
        }

        if (webError != null) {
            item {
                ErrorBanner(message = webError!!, onDismiss = { webError = null })
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (query.isBlank()) "Explore Visually" else "Web & App Matches for \"$query\"",
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.weight(1f)
                )
                if (webLoading) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                }
            }
        }

        items(combinedResults.chunked(2), key = { row -> row.joinToString { it.id } }) { pair ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                pair.forEach { pin ->
                    PinCardItem(
                        pin = pin,
                        isSaved = savedPinIds.contains(pin.id),
                        isLiked = likedPinIds.contains(pin.id),
                        onPinClick = { onPinClick(pin) },
                        onSaveClick = { onSaveClick(pin) },
                        onLikeClick = { onLikeClick(pin) },
                        modifier = Modifier.weight(1f)
                    )
                }
                if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
            }
        }
        item { Spacer(modifier = Modifier.height(72.dp)) }
    }
}
