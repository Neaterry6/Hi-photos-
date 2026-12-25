package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.model.CommunityMessageDoc
import com.example.model.CommunityPinDoc
import com.example.ui.components.EmptyStateView
import com.example.ui.util.formatCompactCount

private val LOUNGE_FILTER_ROOMS = listOf("all", "general", "photography", "travel", "style")

@Composable
fun AdminDashboardScreen(
    adminEmail: String,
    communityPins: List<CommunityPinDoc>,
    loungeMessages: List<CommunityMessageDoc>,
    webPinsCount: Int,
    savedPinsCount: Int,
    boardsCount: Int,
    onBack: () -> Unit,
    onViewPin: (String) -> Unit,
    onTogglePinVisibility: (CommunityPinDoc) -> Unit,
    onDeletePin: (CommunityPinDoc) -> Unit,
    onDeleteLoungeMessage: (CommunityMessageDoc) -> Unit,
    onOpenCreatePin: () -> Unit,
    onRefreshWebFeed: () -> Unit,
    onOpenAiStudio: () -> Unit,
    onOpenSettings: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var pinSearchQuery by remember { mutableStateOf("") }
    var pinVisibilityFilter by remember { mutableStateOf("all") }
    var selectedRoomFilter by remember { mutableStateOf("all") }
    var pendingDeletePin by remember { mutableStateOf<CommunityPinDoc?>(null) }
    var pendingDeleteMessage by remember { mutableStateOf<CommunityMessageDoc?>(null) }

    val hiddenPinsCount = remember(communityPins) { communityPins.count { !it.publicVisible } }
    val totalLikes = remember(communityPins) { communityPins.sumOf { it.likesCount.coerceAtLeast(0L) } }

    val filteredPins = remember(communityPins, pinSearchQuery, pinVisibilityFilter) {
        val q = pinSearchQuery.trim().lowercase()
        communityPins.filter { pin ->
            val matchesVis = when (pinVisibilityFilter) {
                "visible" -> pin.publicVisible
                "hidden" -> !pin.publicVisible
                else -> true
            }
            val matchesQuery = q.isEmpty() ||
                pin.title.lowercase().contains(q) ||
                pin.authorName.lowercase().contains(q) ||
                pin.category.lowercase().contains(q)
            matchesVis && matchesQuery
        }
    }

    val filteredMessages = remember(loungeMessages, selectedRoomFilter) {
        if (selectedRoomFilter == "all") loungeMessages
        else loungeMessages.filter { it.roomId == selectedRoomFilter }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        // Header
        Surface(
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 1.dp,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier.testTag("admin_back_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                    Spacer(modifier = Modifier.width(4.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Admin Dashboard",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.AdminPanelSettings,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = adminEmail.ifBlank { "Verified Admin" },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.primary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Text(
                            text = "Verified",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }

                TabRow(
                    selectedTabIndex = selectedTab,
                    containerColor = MaterialTheme.colorScheme.surface
                ) {
                    Tab(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        text = { Text("Overview") },
                        modifier = Modifier.testTag("admin_tab_overview")
                    )
                    Tab(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        text = { Text("Pins (${communityPins.size})") },
                        modifier = Modifier.testTag("admin_tab_pins")
                    )
                    Tab(
                        selected = selectedTab == 2,
                        onClick = { selectedTab = 2 },
                        text = { Text("Lounge (${loungeMessages.size})") },
                        modifier = Modifier.testTag("admin_tab_lounge")
                    )
                }
            }
        }

        when (selectedTab) {
            0 -> AdminOverviewTab(
                communityPinsCount = communityPins.size,
                hiddenPinsCount = hiddenPinsCount,
                totalLikes = totalLikes,
                webPinsCount = webPinsCount,
                loungeCount = loungeMessages.size,
                savedPinsCount = savedPinsCount,
                boardsCount = boardsCount,
                onOpenCreatePin = onOpenCreatePin,
                onRefreshWebFeed = onRefreshWebFeed,
                onOpenAiStudio = onOpenAiStudio,
                onOpenSettings = onOpenSettings
            )

            1 -> AdminPinsTab(
                pins = filteredPins,
                searchQuery = pinSearchQuery,
                visibilityFilter = pinVisibilityFilter,
                onSearchChange = { pinSearchQuery = it },
                onVisibilityFilterChange = { pinVisibilityFilter = it },
                onViewPin = onViewPin,
                onTogglePinVisibility = onTogglePinVisibility,
                onRequestDelete = { pendingDeletePin = it }
            )

            else -> AdminLoungeTab(
                messages = filteredMessages,
                selectedRoom = selectedRoomFilter,
                onSelectRoom = { selectedRoomFilter = it },
                onRequestDelete = { pendingDeleteMessage = it }
            )
        }
    }

    pendingDeletePin?.let { pin ->
        AlertDialog(
            onDismissRequest = { pendingDeletePin = null },
            title = { Text("Delete community pin?") },
            text = {
                Text("Remove \"${pin.title}\" permanently for all community members.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        onDeletePin(pin)
                        pendingDeletePin = null
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError
                    ),
                    modifier = Modifier.testTag("admin_confirm_delete_pin")
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeletePin = null }) { Text("Cancel") }
            }
        )
    }

    pendingDeleteMessage?.let { msg ->
        AlertDialog(
            onDismissRequest = { pendingDeleteMessage = null },
            title = { Text("Delete lounge message?") },
            text = {
                Text("Remove this message by ${msg.senderName} from #${msg.roomId}?")
            },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteLoungeMessage(msg)
                        pendingDeleteMessage = null
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError
                    ),
                    modifier = Modifier.testTag("admin_confirm_delete_message")
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteMessage = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun AdminOverviewTab(
    communityPinsCount: Int,
    hiddenPinsCount: Int,
    totalLikes: Long,
    webPinsCount: Int,
    loungeCount: Int,
    savedPinsCount: Int,
    boardsCount: Int,
    onOpenCreatePin: () -> Unit,
    onRefreshWebFeed: () -> Unit,
    onOpenAiStudio: () -> Unit,
    onOpenSettings: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                text = "Platform Metrics",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AdminKpiCard("Community Pins", communityPinsCount.toString(), Modifier.weight(1f))
                AdminKpiCard("Hidden Pins", hiddenPinsCount.toString(), Modifier.weight(1f))
            }
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AdminKpiCard("Live Web Feed", webPinsCount.toString(), Modifier.weight(1f))
                AdminKpiCard("Lounge Msgs", loungeCount.toString(), Modifier.weight(1f))
            }
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AdminKpiCard("Pin Likes", formatCompactCount(totalLikes.toInt()), Modifier.weight(1f))
                AdminKpiCard("Saved / Boards", "$savedPinsCount / $boardsCount", Modifier.weight(1f))
            }
        }

        item {
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Quick Actions",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AdminActionCard(
                    icon = Icons.Outlined.AddPhotoAlternate,
                    label = "Publish Pin",
                    onClick = onOpenCreatePin,
                    modifier = Modifier.weight(1f),
                    tag = "admin_action_publish"
                )
                AdminActionCard(
                    icon = Icons.Outlined.Refresh,
                    label = "Refresh Web",
                    onClick = onRefreshWebFeed,
                    modifier = Modifier.weight(1f),
                    tag = "admin_action_refresh_web"
                )
            }
        }
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AdminActionCard(
                    icon = Icons.Outlined.AutoAwesome,
                    label = "AI Studio",
                    onClick = onOpenAiStudio,
                    modifier = Modifier.weight(1f),
                    tag = "admin_action_ai_studio"
                )
                AdminActionCard(
                    icon = Icons.Outlined.Settings,
                    label = "Theme Settings",
                    onClick = onOpenSettings,
                    modifier = Modifier.weight(1f),
                    tag = "admin_action_settings"
                )
            }
        }

        item {
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "System Health",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }
        item {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    SystemStatusRow(
                        title = "Authentication",
                        detail = "Google Sign-In with verified email check"
                    )
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                    SystemStatusRow(
                        title = "Cloud Moderation Rules",
                        detail = "Server-enforced admin access & private user profiles"
                    )
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                    SystemStatusRow(
                        title = "Live Web Discovery",
                        detail = "Openverse, Wikimedia Commons, Art Institute of Chicago"
                    )
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                    SystemStatusRow(
                        title = "AI Studio & Visual Search",
                        detail = "Cloud AI & Google Lens handoff configured"
                    )
                }
            }
        }
    }
}

@Composable
private fun AdminPinsTab(
    pins: List<CommunityPinDoc>,
    searchQuery: String,
    visibilityFilter: String,
    onSearchChange: (String) -> Unit,
    onVisibilityFilterChange: (String) -> Unit,
    onViewPin: (String) -> Unit,
    onTogglePinVisibility: (CommunityPinDoc) -> Unit,
    onRequestDelete: (CommunityPinDoc) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchChange,
                placeholder = { Text("Search pins by title, author, category") },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("admin_pin_search_input")
            )
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("all" to "All", "visible" to "Visible", "hidden" to "Hidden").forEach { (key, label) ->
                    FilterChip(
                        selected = visibilityFilter == key,
                        onClick = { onVisibilityFilterChange(key) },
                        label = { Text(label) },
                        modifier = Modifier.testTag("admin_pin_filter_$key")
                    )
                }
            }
        }

        if (pins.isEmpty()) {
            item {
                EmptyStateView(
                    icon = Icons.Outlined.Public,
                    title = "No matching community pins",
                    subtitle = "Try clearing filters or publish a new community pin."
                )
            }
        } else {
            items(pins, key = { it.id }) { pin ->
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("admin_pin_card_${pin.id}"),
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            AsyncImage(
                                model = pin.imageUrl,
                                contentDescription = pin.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(64.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = pin.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "by ${pin.authorName.ifBlank { "Creator" }} · ${pin.category}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Surface(
                                        shape = CircleShape,
                                        color = if (pin.publicVisible) {
                                            MaterialTheme.colorScheme.primaryContainer
                                        } else {
                                            MaterialTheme.colorScheme.errorContainer
                                        }
                                    ) {
                                        Text(
                                            text = if (pin.publicVisible) "Visible" else "Hidden",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (pin.publicVisible) {
                                                MaterialTheme.colorScheme.onPrimaryContainer
                                            } else {
                                                MaterialTheme.colorScheme.onErrorContainer
                                            },
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                    }
                                    Text(
                                        text = "${formatCompactCount(pin.likesCount.toInt())} likes",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { onViewPin(pin.id) },
                                contentPadding = PaddingValues(horizontal = 10.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("admin_view_pin_${pin.id}")
                            ) {
                                Icon(Icons.Outlined.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("View")
                            }
                            OutlinedButton(
                                onClick = { onTogglePinVisibility(pin) },
                                contentPadding = PaddingValues(horizontal = 10.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("admin_toggle_pin_${pin.id}")
                            ) {
                                Icon(
                                    imageVector = if (pin.publicVisible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(if (pin.publicVisible) "Hide" else "Restore")
                            }
                            IconButton(
                                onClick = { onRequestDelete(pin) },
                                modifier = Modifier.testTag("admin_delete_pin_${pin.id}")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.DeleteOutline,
                                    contentDescription = "Delete pin",
                                    tint = MaterialTheme.colorScheme.error
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminLoungeTab(
    messages: List<CommunityMessageDoc>,
    selectedRoom: String,
    onSelectRoom: (String) -> Unit,
    onRequestDelete: (CommunityMessageDoc) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(LOUNGE_FILTER_ROOMS) { room ->
                    val label = if (room == "all") "All Rooms" else "#$room"
                    FilterChip(
                        selected = selectedRoom == room,
                        onClick = { onSelectRoom(room) },
                        label = { Text(label) },
                        modifier = Modifier.testTag("admin_room_filter_$room")
                    )
                }
            }
        }

        if (messages.isEmpty()) {
            item {
                EmptyStateView(
                    icon = Icons.Outlined.Forum,
                    title = "No lounge messages found",
                    subtitle = "Messages posted in the community lounge will appear here for moderation."
                )
            }
        } else {
            items(messages, key = { it.id }) { msg ->
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("admin_message_card_${msg.id}"),
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.primaryContainer),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = msg.senderName.firstOrNull()?.uppercase() ?: "?",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = msg.senderName.ifBlank { "Creator" },
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surfaceVariant
                                ) {
                                    Text(
                                        text = "#${msg.roomId}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = msg.text,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        IconButton(
                            onClick = { onRequestDelete(msg) },
                            modifier = Modifier.testTag("admin_delete_message_${msg.id}")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.DeleteOutline,
                                contentDescription = "Delete message",
                                tint = MaterialTheme.colorScheme.error
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminKpiCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(
                text = value,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.primary
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun AdminActionCard(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tag: String
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = modifier
            .height(56.dp)
            .testTag(tag)
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(20.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun SystemStatusRow(
    title: String,
    detail: String
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Icon(
            imageVector = Icons.Outlined.CheckCircle,
            contentDescription = "Active",
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier.size(20.dp)
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium
            )
            Text(
                text = detail,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
