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
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.staggeredgrid.LazyVerticalStaggeredGrid
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridCells
import androidx.compose.foundation.lazy.staggeredgrid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.CollectionsBookmark
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.model.BoardDoc
import com.example.model.DisplayPin
import com.example.ui.components.EmptyStateView
import com.example.ui.components.PinCardItem

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BoardsScreen(
    boards: List<BoardDoc>,
    allPins: List<DisplayPin>,
    savedPinIds: Set<String>,
    likedPinIds: Set<String>,
    onBack: () -> Unit,
    onPinClick: (DisplayPin) -> Unit,
    onSaveClick: (DisplayPin) -> Unit,
    onLikeClick: (DisplayPin) -> Unit,
    onCreateBoard: (name: String, description: String) -> Unit,
    onDeleteBoard: (boardId: String) -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var selectedBoardId by remember { mutableStateOf<String?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }
    var pendingDeleteBoard by remember { mutableStateOf<BoardDoc?>(null) }

    val selectedBoard = boards.firstOrNull { it.id == selectedBoardId }
    val savedPins = remember(allPins, savedPinIds) {
        allPins.filter { savedPinIds.contains(it.id) }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background
                ),
                navigationIcon = {
                    IconButton(
                        onClick = {
                            if (selectedBoard != null) selectedBoardId = null else onBack()
                        },
                        modifier = Modifier.testTag("boards_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                title = {
                    Column {
                        Text(
                            text = selectedBoard?.name ?: "Boards & Library",
                            style = MaterialTheme.typography.titleLarge,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (selectedBoard != null) {
                            Text(
                                text = "${selectedBoard.pinIds.size} pins",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                },
                actions = {
                    if (selectedBoard != null) {
                        IconButton(
                            onClick = { pendingDeleteBoard = selectedBoard },
                            modifier = Modifier.testTag("delete_board_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.DeleteOutline,
                                contentDescription = "Delete board",
                                tint = MaterialTheme.colorScheme.error
                            )
                        }
                    }
                }
            )
        },
        floatingActionButton = {
            if (selectedBoard == null) {
                FloatingActionButton(
                    onClick = { showCreateDialog = true },
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    modifier = Modifier.testTag("create_board_fab")
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Create board")
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            if (selectedBoard != null) {
                if (selectedBoard.description.isNotBlank()) {
                    Text(
                        text = selectedBoard.description,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)
                    )
                }
                val boardPins = remember(selectedBoard, allPins) {
                    selectedBoard.pinIds.mapNotNull { id -> allPins.firstOrNull { it.id == id } }
                }
                if (boardPins.isEmpty()) {
                    EmptyStateView(
                        icon = Icons.Outlined.Folder,
                        title = "Board is empty",
                        subtitle = "Tap the bookmark icon on any pin to organize it into ${selectedBoard.name}."
                    )
                } else {
                    LazyVerticalStaggeredGrid(
                        columns = StaggeredGridCells.Adaptive(minSize = 165.dp),
                        contentPadding = PaddingValues(16.dp),
                        verticalItemSpacing = 12.dp,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxSize()
                    ) {
                        items(boardPins, key = { it.id }) { pin ->
                            PinCardItem(
                                pin = pin,
                                isSaved = savedPinIds.contains(pin.id),
                                isLiked = likedPinIds.contains(pin.id),
                                onPinClick = { onPinClick(pin) },
                                onSaveClick = { onSaveClick(pin) },
                                onLikeClick = { onLikeClick(pin) }
                            )
                        }
                    }
                }
            } else {
                TabRow(
                    selectedTabIndex = selectedTab,
                    containerColor = MaterialTheme.colorScheme.background
                ) {
                    Tab(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        text = { Text("Boards (${boards.size})") },
                        modifier = Modifier.testTag("boards_tab_boards")
                    )
                    Tab(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        text = { Text("Saved Pins (${savedPins.size})") },
                        modifier = Modifier.testTag("boards_tab_saved")
                    )
                }

                if (selectedTab == 0) {
                    if (boards.isEmpty()) {
                        EmptyStateView(
                            icon = Icons.Outlined.CollectionsBookmark,
                            title = "No moodboards yet",
                            subtitle = "Create themed boards for interiors, outfits, travel notes, or design references.",
                            actionLabel = "Create Board",
                            onAction = { showCreateDialog = true }
                        )
                    } else {
                        LazyVerticalGrid(
                            columns = GridCells.Adaptive(minSize = 165.dp),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.fillMaxSize()
                        ) {
                            items(boards, key = { it.id }) { board ->
                                val previewUrls = remember(board.pinIds, allPins) {
                                    board.pinIds.mapNotNull { id ->
                                        allPins.firstOrNull { it.id == id }?.imageUrl
                                    }.take(4)
                                }
                                BoardGridCard(
                                    board = board,
                                    previewUrls = previewUrls,
                                    onClick = { selectedBoardId = board.id }
                                )
                            }
                        }
                    }
                } else {
                    if (savedPins.isEmpty()) {
                        EmptyStateView(
                            icon = Icons.Outlined.CollectionsBookmark,
                            title = "No saved pins yet",
                            subtitle = "Bookmark inspiration from Explore, Search, or Reels to keep it synced here."
                        )
                    } else {
                        LazyVerticalStaggeredGrid(
                            columns = StaggeredGridCells.Adaptive(minSize = 165.dp),
                            contentPadding = PaddingValues(16.dp),
                            verticalItemSpacing = 12.dp,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.fillMaxSize()
                        ) {
                            items(savedPins, key = { it.id }) { pin ->
                                PinCardItem(
                                    pin = pin,
                                    isSaved = true,
                                    isLiked = likedPinIds.contains(pin.id),
                                    onPinClick = { onPinClick(pin) },
                                    onSaveClick = { onSaveClick(pin) },
                                    onLikeClick = { onLikeClick(pin) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateBoardDialog(
            onDismiss = { showCreateDialog = false },
            onCreate = { name, desc ->
                onCreateBoard(name, desc)
                showCreateDialog = false
            }
        )
    }

    pendingDeleteBoard?.let { board ->
        AlertDialog(
            onDismissRequest = { pendingDeleteBoard = null },
            title = { Text("Delete \"${board.name}\"?") },
            text = { Text("This removes the board organization. Your saved pins remain in your library.") },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteBoard(board.id)
                        pendingDeleteBoard = null
                        selectedBoardId = null
                    },
                    modifier = Modifier.testTag("confirm_delete_board_button")
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteBoard = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun BoardGridCard(
    board: BoardDoc,
    previewUrls: List<String>,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
            .testTag("board_card_${board.id}"),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1.15f)
                    .background(MaterialTheme.colorScheme.surfaceVariant)
            ) {
                if (previewUrls.isEmpty()) {
                    Box(
                        modifier = Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Folder,
                            contentDescription = board.name,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(34.dp)
                        )
                    }
                } else if (previewUrls.size == 1) {
                    AsyncImage(
                        model = previewUrls[0],
                        contentDescription = board.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            AsyncImage(
                                model = previewUrls[0],
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxSize()
                            )
                            AsyncImage(
                                model = previewUrls[1],
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxSize()
                            )
                        }
                        if (previewUrls.size >= 3) {
                            Row(
                                modifier = Modifier.weight(1f),
                                horizontalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                AsyncImage(
                                    model = previewUrls[2],
                                    contentDescription = null,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .weight(1f)
                                        .fillMaxSize()
                                )
                                if (previewUrls.size >= 4) {
                                    AsyncImage(
                                        model = previewUrls[3],
                                        contentDescription = null,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxSize()
                                    )
                                } else {
                                    Spacer(
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxSize()
                                            .background(MaterialTheme.colorScheme.surfaceVariant)
                                    )
                                }
                            }
                        }
                    }
                }
            }
            Column(modifier = Modifier.padding(12.dp)) {
                Text(
                    text = board.name,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = "${board.pinIds.size} pins",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun CreateBoardDialog(
    onDismiss: () -> Unit,
    onCreate: (name: String, description: String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create new board") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it.take(60) },
                    label = { Text("Board name") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("create_board_name_input")
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it.take(240) },
                    label = { Text("Description (optional)") },
                    maxLines = 3,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("create_board_desc_input")
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onCreate(name.trim(), description.trim()) },
                enabled = name.isNotBlank(),
                modifier = Modifier.testTag("confirm_create_board_button")
            ) {
                Text("Create")
            }
        },
        dismissButton = {
            OutlinedButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}
