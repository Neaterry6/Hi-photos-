package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.staggeredgrid.LazyVerticalStaggeredGrid
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridCells
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridItemSpan
import androidx.compose.foundation.lazy.staggeredgrid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ImageSearch
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Shuffle
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.CuratedContent
import com.example.model.DisplayPin
import com.example.ui.components.CategoryChipsRow
import com.example.ui.components.EmptyStateView
import com.example.ui.components.HiPhotosWordmark
import com.example.ui.components.PinCardItem

@Composable
fun ExploreScreen(
    allPins: List<DisplayPin>,
    savedPinIds: Set<String>,
    likedPinIds: Set<String>,
    gridDensity: String,
    isWideScreen: Boolean,
    onPinClick: (DisplayPin) -> Unit,
    onSaveClick: (DisplayPin) -> Unit,
    onLikeClick: (DisplayPin) -> Unit,
    onCreatePinClick: () -> Unit,
    onOpenAiStudioClick: () -> Unit,
    onOpenVisualSearchClick: (String) -> Unit,
    onPullWebImages: (String) -> Unit,
    isWebLoading: Boolean,
    onLoadMorePins: (String, Int) -> Unit,
    extraPinsCount: Int
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf("All") }
    var shuffleIdx by remember { mutableIntStateOf(0) }

    val filteredPins by remember(allPins, searchQuery, selectedCategory) {
        derivedStateOf {
            val q = searchQuery.trim().lowercase()
            allPins.filter { pin ->
                val matchesCat = selectedCategory == "All" ||
                    pin.category.equals(selectedCategory, ignoreCase = true)
                val matchesQ = q.isEmpty() ||
                    pin.title.lowercase().contains(q) ||
                    pin.description.lowercase().contains(q) ||
                    pin.authorName.lowercase().contains(q) ||
                    pin.category.lowercase().contains(q) ||
                    pin.tags.any { it.lowercase().contains(q) }
                matchesCat && matchesQ
            }
        }
    }

    val columns = when {
        isWideScreen && gridDensity == "cozy" -> 4
        isWideScreen -> 3
        gridDensity == "cozy" -> 3
        else -> 2
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        floatingActionButton = {
            FloatingActionButton(
                onClick = onCreatePinClick,
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = Color.White,
                shape = CircleShape,
                modifier = Modifier.testTag("explore_create_pin_fab")
            ) {
                Icon(Icons.Outlined.Add, contentDescription = "Create pin")
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            // Top bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                HiPhotosWordmark()
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onOpenAiStudioClick,
                        modifier = Modifier.testTag("explore_ai_studio_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.AutoAwesome,
                            contentDescription = "Open AI Studio",
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                    IconButton(
                        onClick = {
                            val randomQuery = CuratedContent.RANDOM_SEARCH_QUERIES[
                                shuffleIdx % CuratedContent.RANDOM_SEARCH_QUERIES.size
                            ]
                            shuffleIdx++
                            searchQuery = randomQuery
                            onPullWebImages(randomQuery)
                        },
                        modifier = Modifier.testTag("explore_shuffle_query_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Shuffle,
                            contentDescription = "Try a random visual query from the web",
                            tint = MaterialTheme.colorScheme.onBackground
                        )
                    }
                }
            }

            // Search Pill
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
            ) {
                TextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = {
                        Text(
                            "Search interiors, outfits, travel, art...",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    },
                    leadingIcon = {
                        Icon(
                            Icons.Outlined.Search,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    },
                    trailingIcon = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (searchQuery.isNotEmpty()) {
                                IconButton(
                                    onClick = { searchQuery = "" },
                                    modifier = Modifier.testTag("clear_search_button")
                                ) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear search")
                                }
                            }
                            IconButton(
                                onClick = { onOpenVisualSearchClick(searchQuery) },
                                modifier = Modifier.testTag("explore_lens_button")
                            ) {
                                Icon(
                                    Icons.Outlined.ImageSearch,
                                    contentDescription = "Visual search and Google Lens",
                                    tint = MaterialTheme.colorScheme.primary
                                )
                            }
                        }
                    },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { onPullWebImages(searchQuery.ifBlank { selectedCategory }) }),
                    singleLine = true,
                    colors = TextFieldDefaults.colors(
                        focusedContainerColor = Color.Transparent,
                        unfocusedContainerColor = Color.Transparent,
                        focusedIndicatorColor = Color.Transparent,
                        unfocusedIndicatorColor = Color.Transparent
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("explore_search_input")
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            CategoryChipsRow(
                categories = CuratedContent.CATEGORIES,
                selectedCategory = selectedCategory,
                onSelect = { selectedCategory = it }
            )

            Spacer(modifier = Modifier.height(10.dp))

            if (filteredPins.isEmpty()) {
                EmptyStateView(
                    title = "No matching pins yet",
                    subtitle = "Try clearing your search filter or load more curated visual inspiration.",
                    actionLabel = "Reset filters",
                    onAction = {
                        searchQuery = ""
                        selectedCategory = "All"
                    },
                    modifier = Modifier.weight(1f)
                )
            } else {
                LazyVerticalStaggeredGrid(
                    columns = StaggeredGridCells.Fixed(columns),
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(
                        start = 12.dp,
                        end = 12.dp,
                        top = 4.dp,
                        bottom = 96.dp
                    ),
                    verticalItemSpacing = 12.dp,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(filteredPins, key = { it.id }) { pin ->
                        PinCardItem(
                            pin = pin,
                            isSaved = savedPinIds.contains(pin.id),
                            isLiked = likedPinIds.contains(pin.id),
                            onPinClick = { onPinClick(pin) },
                            onSaveClick = { onSaveClick(pin) },
                            onLikeClick = { onLikeClick(pin) }
                        )
                    }
                    item(span = StaggeredGridItemSpan.FullLine) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 16.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            OutlinedButton(
                                onClick = {
                                    onPullWebImages(searchQuery.ifBlank { if (selectedCategory == "All") "aesthetic photography" else selectedCategory })
                                    onLoadMorePins(selectedCategory, extraPinsCount)
                                },
                                enabled = !isWebLoading,
                                shape = CircleShape,
                                modifier = Modifier.testTag("load_more_pins_button")
                            ) {
                                if (isWebLoading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        strokeWidth = 2.dp
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text("Pulling from web...")
                                } else {
                                    Icon(
                                        Icons.Outlined.Refresh,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text("Load more from web")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
