package com.example.ui

import android.annotation.SuppressLint
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.VideoLibrary
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import com.example.data.CuratedContent
import com.example.data.FirestoreRepository
import com.example.data.GeminiAiRepository
import com.example.data.LocalPrefs
import com.example.data.PreferencesRepository
import com.example.data.WebImageRepository
import com.example.model.BoardDoc
import com.example.model.CommunityMessageDoc
import com.example.model.CommunityPinDoc
import com.example.model.DisplayPin
import com.example.model.PinCommentDoc
import com.example.model.SavedPinDoc
import com.example.model.UserProfileDoc
import com.example.firebase.AdminAccess
import com.example.ui.components.EmptyStateView
import com.example.ui.components.SaveToBoardSheet
import com.example.ui.screens.AdminDashboardScreen
import com.example.ui.screens.AiStudioScreen
import com.example.ui.screens.BoardsScreen
import com.example.ui.screens.CommunityChatScreen
import com.example.ui.screens.CreatePinScreen
import com.example.ui.screens.ExploreScreen
import com.example.ui.screens.NovelsScreen
import com.example.ui.screens.PinDetailScreen
import com.example.ui.screens.ProfileScreen
import com.example.ui.screens.ReelsScreen
import com.example.ui.screens.SettingsScreen
import com.example.ui.screens.VisualSearchScreen
import com.example.ui.screens.performSignOut
import com.example.ui.theme.AppThemePreset
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

@Serializable data object RouteExplore
@Serializable data object RouteSearch
@Serializable data object RouteReels
@Serializable data object RouteLounge
@Serializable data object RouteProfile
@Serializable data class RoutePinDetail(val pinId: String)
@Serializable data object RouteCreatePin
@Serializable data object RouteBoards
@Serializable data class RouteAiStudio(val initialTab: Int = 0)
@Serializable data object RouteNovels
@Serializable data object RouteSettings
@Serializable data object RouteAdminDashboard

private data class TopLevelTab(
    val route: Any,
    val label: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val tag: String
)

private val TOP_LEVEL_TABS = listOf(
    TopLevelTab(RouteExplore, "Explore", Icons.Filled.Explore, Icons.Outlined.Explore, "nav_explore"),
    TopLevelTab(RouteSearch, "Search", Icons.Filled.Search, Icons.Outlined.Search, "nav_search"),
    TopLevelTab(RouteReels, "Reels", Icons.Filled.VideoLibrary, Icons.Outlined.VideoLibrary, "nav_reels"),
    TopLevelTab(RouteLounge, "Lounge", Icons.Filled.Forum, Icons.Outlined.Forum, "nav_lounge"),
    TopLevelTab(RouteProfile, "Profile", Icons.Filled.Person, Icons.Outlined.Person, "nav_profile")
)

@SuppressLint("UnusedBoxWithConstraintsScope")
@Composable
fun HiPhotosApp(
    prefs: LocalPrefs,
    prefsRepo: PreferencesRepository,
    firestoreRepo: FirestoreRepository,
    geminiRepo: GeminiAiRepository,
    onSignedOut: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }
    val credentialManager = remember(context) { CredentialManager.create(context) }

    val currentUser = Firebase.auth.currentUser
    val currentUid = currentUser?.uid.orEmpty()
    val isAdmin = remember(currentUser) { AdminAccess.isVerifiedAdmin(currentUser) }

    var profile by remember { mutableStateOf<UserProfileDoc?>(null) }
    var boards by remember { mutableStateOf<List<BoardDoc>>(emptyList()) }
    var savedPins by remember { mutableStateOf<List<SavedPinDoc>>(emptyList()) }
    var communityPins by remember { mutableStateOf<List<CommunityPinDoc>>(emptyList()) }

    var selectedRoomId by remember { mutableStateOf("general") }
    var loungeMessages by remember { mutableStateOf<List<CommunityMessageDoc>>(emptyList()) }
    var loungeError by remember { mutableStateOf<String?>(null) }

    val webImageRepo = remember { WebImageRepository() }
    val webPinsMap = remember { mutableStateMapOf<String, DisplayPin>() }
    var isWebLoading by remember { mutableStateOf(false) }
    var webPage by remember { mutableIntStateOf(1) }
    var pendingSearchQuery by remember { mutableStateOf("") }

    val extraPins = remember { mutableStateListOf<DisplayPin>() }
    var extraPinsCount by remember { mutableIntStateOf(0) }
    val likedPinIds = remember { mutableStateMapOf<String, Boolean>() }

    var sheetPin by remember { mutableStateOf<DisplayPin?>(null) }
    var isPublishing by remember { mutableStateOf(false) }
    var publishError by remember { mutableStateOf<String?>(null) }

    fun registerWebPins(items: List<DisplayPin>) {
        items.forEach { webPinsMap[it.id] = it }
    }

    fun pullWebImages(query: String, page: Int = 1) {
        if (isWebLoading) return
        val clean = query.trim().ifBlank { "minimalist interior photography" }
        scope.launch {
            isWebLoading = true
            webImageRepo.searchWebImages(query = clean, sourceFilter = "All Web", page = page)
                .onSuccess { fetched ->
                    registerWebPins(fetched)
                    webPage = page + 1
                }
                .onFailure {
                    snackbarHostState.showSnackbar("Could not fetch more web images right now.")
                }
            isWebLoading = false
        }
    }

    // Load an initial batch of live web images in the background for Explore
    LaunchedEffect(currentUid) {
        if (currentUid.isNotBlank() && webPinsMap.isEmpty()) {
            webImageRepo.searchWebImages(query = "editorial photography architecture", sourceFilter = "All Web", page = 1)
                .onSuccess { registerWebPins(it) }
        }
    }

    // Ensure profile exists and subscribe to live Firestore streams
    LaunchedEffect(currentUid) {
        if (currentUid.isNotBlank()) {
            firestoreRepo.ensureUserProfile()
        }
    }

    LaunchedEffect(currentUid) {
        if (currentUid.isNotBlank()) {
            firestoreRepo.observeUserProfile()
                .catch { /* logged by guardFirestoreFlow */ }
                .collect { doc ->
                    profile = doc
                    if (doc != null && doc.themeKey.isNotBlank() && doc.themeKey != prefs.themeKey) {
                        prefsRepo.setTheme(doc.themeKey)
                    }
                }
        }
    }

    LaunchedEffect(currentUid) {
        if (currentUid.isNotBlank()) {
            firestoreRepo.observeBoards()
                .catch { /* logged by guardFirestoreFlow */ }
                .collect { boards = it }
        }
    }

    LaunchedEffect(currentUid) {
        if (currentUid.isNotBlank()) {
            firestoreRepo.observeSavedPins()
                .catch { /* logged by guardFirestoreFlow */ }
                .collect { savedPins = it }
        }
    }

    LaunchedEffect(currentUid) {
        if (currentUid.isNotBlank()) {
            firestoreRepo.observeCommunityPins()
                .catch { /* logged by guardFirestoreFlow */ }
                .collect { communityPins = it }
        }
    }

    LaunchedEffect(currentUid, selectedRoomId) {
        if (currentUid.isNotBlank()) {
            loungeError = null
            firestoreRepo.observeLoungeMessages(selectedRoomId)
                .catch { err -> loungeError = err.localizedMessage ?: "Could not load lounge messages." }
                .collect { loungeMessages = it }
        }
    }

    val savedPinIds = remember(savedPins) { savedPins.map { it.id }.toSet() }

    val allPins = remember(communityPins, savedPins, extraPins.size, webPinsMap.size) {
        val communityDisplay = communityPins.mapIndexed { idx, doc ->
            DisplayPin(
                id = doc.id,
                title = doc.title,
                description = doc.description,
                imageUrl = doc.imageUrl,
                category = doc.category,
                tags = doc.tags,
                authorName = doc.authorName.ifBlank { "Creator" },
                authorAvatar = doc.authorAvatar,
                ownerId = doc.ownerId,
                likesCount = doc.likesCount.toInt(),
                aspectRatio = listOf(0.75f, 0.9f, 0.82f, 1.02f)[idx % 4],
                priceLabel = doc.priceLabel,
                shopUrl = doc.shopUrl,
                isCommunity = true
            )
        }
        val savedOnlyDisplay = savedPins
            .filter { sp ->
                communityDisplay.none { it.id == sp.id } &&
                    CuratedContent.INITIAL_PINS.none { it.id == sp.id } &&
                    !webPinsMap.containsKey(sp.id)
            }
            .map { sp ->
                DisplayPin(
                    id = sp.id,
                    title = sp.title,
                    description = sp.description,
                    imageUrl = sp.imageUrl,
                    category = sp.category,
                    tags = sp.tags,
                    authorName = sp.authorName.ifBlank { "Saved" },
                    authorAvatar = sp.authorAvatar,
                    palette = sp.palette.ifEmpty { listOf("#FAF8F3", "#122040", "#D32F27", "#8A97B5") }
                )
            }
        (communityDisplay + webPinsMap.values.toList() + CuratedContent.INITIAL_PINS + extraPins + savedOnlyDisplay)
            .distinctBy { it.id }
    }

    val backStackEntry by navController.currentBackStackEntryAsState()
    val destination = backStackEntry?.destination
    val isTopLevel = destination != null && TOP_LEVEL_TABS.any { tab ->
        destination.hasRoute(tab.route::class)
    }

    fun toggleLike(pin: DisplayPin) {
        val currentlyLiked = likedPinIds[pin.id] == true
        likedPinIds[pin.id] = !currentlyLiked
        if (pin.isCommunity) {
            scope.launch {
                firestoreRepo.incrementCommunityPinLikes(pin.id, if (currentlyLiked) -1L else 1L)
            }
        }
    }

    fun navigateTopLevel(route: Any) {
        navController.navigate(route) {
            popUpTo<RouteExplore> { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    val signOutAction: () -> Unit = {
        performSignOut(credentialManager, scope) {
            onSignedOut()
        }
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isWide = maxWidth >= 600.dp

        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            snackbarHost = { SnackbarHost(snackbarHostState) },
            contentWindowInsets = WindowInsets.navigationBars,
            bottomBar = {
                if (isTopLevel && !isWide) {
                    NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                        TOP_LEVEL_TABS.forEach { tab ->
                            val selected = destination?.hasRoute(tab.route::class) == true
                            NavigationBarItem(
                                selected = selected,
                                onClick = { navigateTopLevel(tab.route) },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) tab.selectedIcon else tab.unselectedIcon,
                                        contentDescription = tab.label
                                    )
                                },
                                label = { Text(tab.label, maxLines = 1) },
                                modifier = Modifier.testTag(tab.tag)
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                if (isTopLevel && isWide) {
                    NavigationRail(
                        containerColor = MaterialTheme.colorScheme.surface,
                        modifier = Modifier
                            .fillMaxHeight()
                            .statusBarsPadding()
                    ) {
                        TOP_LEVEL_TABS.forEach { tab ->
                            val selected = destination?.hasRoute(tab.route::class) == true
                            NavigationRailItem(
                                selected = selected,
                                onClick = { navigateTopLevel(tab.route) },
                                icon = {
                                    Icon(
                                        imageVector = if (selected) tab.selectedIcon else tab.unselectedIcon,
                                        contentDescription = tab.label
                                    )
                                },
                                label = { Text(tab.label) },
                                modifier = Modifier.testTag(tab.tag)
                            )
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .let { mod ->
                            if (destination?.hasRoute(RouteReels::class) == true) mod
                            else mod.statusBarsPadding()
                        }
                ) {
                    NavHost(
                        navController = navController,
                        startDestination = RouteExplore
                    ) {
                        composable<RouteExplore> {
                            ExploreScreen(
                                allPins = allPins,
                                savedPinIds = savedPinIds,
                                likedPinIds = likedPinIds.filterValues { it }.keys,
                                gridDensity = prefs.gridDensity,
                                isWideScreen = isWide,
                                onPinClick = { pin -> navController.navigate(RoutePinDetail(pin.id)) },
                                onSaveClick = { pin -> sheetPin = pin },
                                onLikeClick = { pin -> toggleLike(pin) },
                                onCreatePinClick = { navController.navigate(RouteCreatePin) },
                                onOpenAiStudioClick = { navController.navigate(RouteAiStudio(0)) },
                                onOpenVisualSearchClick = { q ->
                                    pendingSearchQuery = q
                                    navigateTopLevel(RouteSearch)
                                },
                                onPullWebImages = { q -> pullWebImages(q, webPage) },
                                isWebLoading = isWebLoading,
                                onLoadMorePins = { category, offset ->
                                    val more = CuratedContent.generateMorePins(category, offset, 8)
                                    extraPins.addAll(more)
                                    extraPinsCount += more.size
                                },
                                extraPinsCount = extraPinsCount
                            )
                        }

                        composable<RouteSearch> {
                            VisualSearchScreen(
                                allPins = allPins,
                                savedPinIds = savedPinIds,
                                likedPinIds = likedPinIds.filterValues { it }.keys,
                                aiRepository = geminiRepo,
                                webImageRepository = webImageRepo,
                                initialQuery = pendingSearchQuery,
                                onWebPinsLoaded = { registerWebPins(it) },
                                onPinClick = { pin -> navController.navigate(RoutePinDetail(pin.id)) },
                                onSaveClick = { pin -> sheetPin = pin },
                                onLikeClick = { pin -> toggleLike(pin) }
                            )
                        }

                        composable<RouteReels> {
                            ReelsScreen(
                                savedPinIds = savedPinIds,
                                onSaveReelAsPin = { pin -> sheetPin = pin }
                            )
                        }

                        composable<RouteLounge> {
                            CommunityChatScreen(
                                selectedRoomId = selectedRoomId,
                                messages = loungeMessages,
                                currentUid = currentUid,
                                errorMessage = loungeError,
                                onClearError = { loungeError = null },
                                onSelectRoom = { selectedRoomId = it },
                                onSendMessage = { text, replyAuthor, replyText ->
                                    scope.launch {
                                        firestoreRepo.sendLoungeMessage(selectedRoomId, text, replyAuthor, replyText)
                                            .onFailure { loungeError = it.localizedMessage }
                                    }
                                },
                                onDeleteMessage = { msgId ->
                                    scope.launch {
                                        firestoreRepo.deleteLoungeMessage(msgId)
                                            .onFailure { loungeError = it.localizedMessage }
                                    }
                                }
                            )
                        }

                        composable<RouteProfile> {
                            ProfileScreen(
                                profile = profile,
                                fallbackName = currentUser?.displayName.orEmpty(),
                                fallbackEmail = currentUser?.email.orEmpty(),
                                fallbackPhotoUrl = currentUser?.photoUrl?.toString().orEmpty(),
                                currentUid = currentUid,
                                boards = boards,
                                allPins = allPins,
                                savedPinIds = savedPinIds,
                                likedPinIds = likedPinIds.filterValues { it }.keys,
                                onPinClick = { pin -> navController.navigate(RoutePinDetail(pin.id)) },
                                onSaveClick = { pin -> sheetPin = pin },
                                onLikeClick = { pin -> toggleLike(pin) },
                                onUpdateProfile = { name, bio, url ->
                                    scope.launch {
                                        firestoreRepo.updateProfile(name, bio, url)
                                            .onSuccess { snackbarHostState.showSnackbar("Profile updated") }
                                            .onFailure { snackbarHostState.showSnackbar(it.localizedMessage ?: "Update failed") }
                                    }
                                },
                                onOpenBoards = { navController.navigate(RouteBoards) },
                                onOpenAiStudio = { navController.navigate(RouteAiStudio(0)) },
                                onOpenNovels = { navController.navigate(RouteNovels) },
                                onOpenSettings = { navController.navigate(RouteSettings) },
                                onOpenCreatePin = { navController.navigate(RouteCreatePin) },
                                onSignOut = signOutAction,
                                isAdmin = isAdmin,
                                onOpenAdminDashboard = { navController.navigate(RouteAdminDashboard) }
                            )
                        }

                        composable<RoutePinDetail> { entry ->
                            val args = entry.toRoute<RoutePinDetail>()
                            val pin = allPins.firstOrNull { it.id == args.pinId }
                                ?: CuratedContent.INITIAL_PINS.first()
                            var comments by remember { mutableStateOf<List<PinCommentDoc>>(emptyList()) }

                            LaunchedEffect(pin.id, currentUid) {
                                if (currentUid.isNotBlank()) {
                                    firestoreRepo.observeComments(pin.id)
                                        .catch { /* logged by guardFirestoreFlow */ }
                                        .collect { comments = it }
                                }
                            }

                            val similarPins = remember(allPins, pin) {
                                allPins.filter { it.id != pin.id && it.category == pin.category }
                                    .ifEmpty { allPins.filter { it.id != pin.id } }
                                    .take(8)
                            }

                            PinDetailScreen(
                                pin = pin,
                                similarPins = similarPins,
                                comments = comments,
                                currentUserId = currentUid,
                                isSaved = savedPinIds.contains(pin.id),
                                isLiked = likedPinIds[pin.id] == true,
                                geminiRepo = geminiRepo,
                                webImageRepo = webImageRepo,
                                onWebPinsLoaded = { registerWebPins(it) },
                                onBack = { navController.popBackStack() },
                                onSaveClick = { sheetPin = it },
                                onLikeClick = { toggleLike(it) },
                                onSimilarPinClick = { navController.navigate(RoutePinDetail(it.id)) },
                                onVisualSearchKeyword = { kw ->
                                    pendingSearchQuery = kw
                                    navigateTopLevel(RouteSearch)
                                },
                                onAddComment = { text ->
                                    scope.launch {
                                        firestoreRepo.addComment(pin.id, text)
                                            .onFailure { snackbarHostState.showSnackbar(it.localizedMessage ?: "Comment failed") }
                                    }
                                },
                                onDeleteCommunityPin = if (pin.isCommunity && (pin.ownerId == currentUid || isAdmin)) {
                                    {
                                        scope.launch {
                                            firestoreRepo.deleteCommunityPin(pin.id)
                                                .onSuccess {
                                                    navController.popBackStack()
                                                    snackbarHostState.showSnackbar("Pin deleted")
                                                }
                                                .onFailure { snackbarHostState.showSnackbar(it.localizedMessage ?: "Delete failed") }
                                        }
                                    }
                                } else null
                            )
                        }

                        composable<RouteCreatePin> {
                            CreatePinScreen(
                                isPublishing = isPublishing,
                                errorMessage = publishError,
                                onClearError = { publishError = null },
                                onBack = { navController.popBackStack() },
                                onPublish = { title, desc, url, category, tags, price, shop ->
                                    isPublishing = true
                                    publishError = null
                                    scope.launch {
                                        firestoreRepo.publishPin(title, desc, url, category, tags, price, shop)
                                            .onSuccess {
                                                isPublishing = false
                                                navController.popBackStack()
                                                snackbarHostState.showSnackbar("Pin published to community")
                                            }
                                            .onFailure {
                                                isPublishing = false
                                                publishError = it.localizedMessage ?: "Could not publish pin."
                                            }
                                    }
                                }
                            )
                        }

                        composable<RouteBoards> {
                            BoardsScreen(
                                boards = boards,
                                allPins = allPins,
                                savedPinIds = savedPinIds,
                                likedPinIds = likedPinIds.filterValues { it }.keys,
                                onBack = { navController.popBackStack() },
                                onPinClick = { pin -> navController.navigate(RoutePinDetail(pin.id)) },
                                onSaveClick = { pin -> sheetPin = pin },
                                onLikeClick = { pin -> toggleLike(pin) },
                                onCreateBoard = { name, desc ->
                                    scope.launch {
                                        firestoreRepo.createBoard(name, desc)
                                            .onSuccess { snackbarHostState.showSnackbar("Board \"$name\" created") }
                                            .onFailure { snackbarHostState.showSnackbar(it.localizedMessage ?: "Could not create board") }
                                    }
                                },
                                onDeleteBoard = { id ->
                                    scope.launch {
                                        firestoreRepo.deleteBoard(id)
                                            .onSuccess { snackbarHostState.showSnackbar("Board deleted") }
                                            .onFailure { snackbarHostState.showSnackbar(it.localizedMessage ?: "Delete failed") }
                                    }
                                }
                            )
                        }

                        composable<RouteAiStudio> { entry ->
                            val args = entry.toRoute<RouteAiStudio>()
                            AiStudioScreen(
                                geminiRepo = geminiRepo,
                                firestoreRepo = firestoreRepo,
                                initialTab = args.initialTab,
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable<RouteNovels> {
                            NovelsScreen(
                                savedNovelIds = prefs.savedNovelIds,
                                onToggleSaveNovel = { id ->
                                    scope.launch { prefsRepo.toggleSavedNovel(id) }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable<RouteSettings> {
                            SettingsScreen(
                                selectedTheme = AppThemePreset.fromKey(prefs.themeKey),
                                gridDensity = prefs.gridDensity,
                                notificationsEnabled = prefs.notificationsEnabled,
                                userEmail = currentUser?.email.orEmpty(),
                                onSelectTheme = { preset ->
                                    scope.launch {
                                        prefsRepo.setTheme(preset.key)
                                        firestoreRepo.updatePreferences(preset.key, prefs.gridDensity, prefs.notificationsEnabled)
                                    }
                                },
                                onSelectGridDensity = { density ->
                                    scope.launch {
                                        prefsRepo.setGridDensity(density)
                                        firestoreRepo.updatePreferences(prefs.themeKey, density, prefs.notificationsEnabled)
                                    }
                                },
                                onToggleNotifications = { enabled ->
                                    scope.launch {
                                        prefsRepo.setNotificationsEnabled(enabled)
                                        firestoreRepo.updatePreferences(prefs.themeKey, prefs.gridDensity, enabled)
                                    }
                                },
                                onSignOut = signOutAction,
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable<RouteAdminDashboard> {
                            if (!isAdmin) {
                                EmptyStateView(
                                    title = "Admin access required",
                                    subtitle = "Sign in with the verified admin account to open moderation tools.",
                                    actionLabel = "Go back",
                                    onAction = { navController.popBackStack() }
                                )
                            } else {
                                var adminPins by remember { mutableStateOf<List<CommunityPinDoc>>(emptyList()) }
                                var adminMessages by remember { mutableStateOf<List<CommunityMessageDoc>>(emptyList()) }

                                LaunchedEffect(currentUid) {
                                    firestoreRepo.observeAllCommunityPinsForAdmin()
                                        .catch { /* logged by guardFirestoreFlow */ }
                                        .collect { adminPins = it }
                                }
                                LaunchedEffect(currentUid) {
                                    firestoreRepo.observeAllLoungeMessagesForAdmin()
                                        .catch { /* logged by guardFirestoreFlow */ }
                                        .collect { adminMessages = it }
                                }

                                AdminDashboardScreen(
                                    adminEmail = currentUser?.email.orEmpty(),
                                    communityPins = adminPins,
                                    loungeMessages = adminMessages,
                                    webPinsCount = webPinsMap.size,
                                    savedPinsCount = savedPins.size,
                                    boardsCount = boards.size,
                                    onBack = { navController.popBackStack() },
                                    onViewPin = { pinId -> navController.navigate(RoutePinDetail(pinId)) },
                                    onTogglePinVisibility = { pin ->
                                        val nextVisible = !pin.publicVisible
                                        scope.launch {
                                            firestoreRepo.setCommunityPinVisibility(pin.id, nextVisible)
                                                .onSuccess {
                                                    snackbarHostState.showSnackbar(
                                                        if (nextVisible) "Pin restored to feed" else "Pin hidden from feed"
                                                    )
                                                }
                                                .onFailure {
                                                    snackbarHostState.showSnackbar(it.localizedMessage ?: "Update failed")
                                                }
                                        }
                                    },
                                    onDeletePin = { pin ->
                                        scope.launch {
                                            firestoreRepo.deleteCommunityPin(pin.id)
                                                .onSuccess { snackbarHostState.showSnackbar("Community pin deleted") }
                                                .onFailure {
                                                    snackbarHostState.showSnackbar(it.localizedMessage ?: "Delete failed")
                                                }
                                        }
                                    },
                                    onDeleteLoungeMessage = { msg ->
                                        scope.launch {
                                            firestoreRepo.deleteLoungeMessage(msg.id)
                                                .onSuccess { snackbarHostState.showSnackbar("Lounge message deleted") }
                                                .onFailure {
                                                    snackbarHostState.showSnackbar(it.localizedMessage ?: "Delete failed")
                                                }
                                        }
                                    },
                                    onOpenCreatePin = { navController.navigate(RouteCreatePin) },
                                    onRefreshWebFeed = {
                                        pullWebImages("editorial photography architecture", 1)
                                        scope.launch {
                                            snackbarHostState.showSnackbar("Refreshing live web images...")
                                        }
                                    },
                                    onOpenAiStudio = { navController.navigate(RouteAiStudio(0)) },
                                    onOpenSettings = { navController.navigate(RouteSettings) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    sheetPin?.let { pin ->
        val isSaved = savedPinIds.contains(pin.id)
        SaveToBoardSheet(
            pin = pin,
            boards = boards,
            isSavedGlobally = isSaved,
            onToggleQuickSave = {
                scope.launch {
                    if (isSaved) {
                        firestoreRepo.unsavePin(pin.id)
                            .onSuccess { snackbarHostState.showSnackbar("Removed from library") }
                    } else {
                        firestoreRepo.savePin(pin)
                            .onSuccess { snackbarHostState.showSnackbar("Saved to library") }
                    }
                }
                sheetPin = null
            },
            onToggleBoard = { board ->
                scope.launch {
                    firestoreRepo.togglePinInBoard(board, pin)
                        .onSuccess { added ->
                            snackbarHostState.showSnackbar(
                                if (added) "Saved to ${board.name}" else "Removed from ${board.name}"
                            )
                        }
                }
            },
            onCreateBoardAndSave = { boardName ->
                scope.launch {
                    firestoreRepo.createBoard(boardName, "")
                        .onSuccess { newId ->
                            val newBoard = BoardDoc(id = newId, userId = currentUid, name = boardName)
                            firestoreRepo.togglePinInBoard(newBoard, pin)
                            snackbarHostState.showSnackbar("Created \"$boardName\" & saved pin")
                        }
                }
            },
            onDismiss = { sheetPin = null }
        )
    }
}
