package com.example.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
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
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.R
import com.example.data.CuratedContent
import com.example.data.FirestoreRepository
import com.example.data.GeminiAiRepository
import com.example.model.AiChatMessageDoc
import com.example.model.GeneratedImageItem
import com.example.ui.components.ErrorBanner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AiStudioScreen(
    geminiRepo: GeminiAiRepository,
    firestoreRepo: FirestoreRepository,
    initialTab: Int = 0,
    onBack: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(initialTab.coerceIn(0, 2)) }
    val bannerPreview = if (LocalInspectionMode.current) {
        painterResource(R.drawable.img_ai_banner_1798193162375)
    } else null

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background
                ),
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier.testTag("ai_studio_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Text("AI Creative Studio", style = MaterialTheme.typography.titleLarge)
                }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(104.dp)
                    .padding(horizontal = 16.dp)
                    .clip(RoundedCornerShape(18.dp))
            ) {
                AsyncImage(
                    model = R.drawable.img_ai_banner_1798193162375,
                    contentDescription = "AI Creative Studio glass prism banner",
                    placeholder = bannerPreview,
                    error = bannerPreview,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.horizontalGradient(
                                listOf(Color(0xAA122040), Color(0x44122040))
                            )
                        )
                )
                Column(
                    modifier = Modifier
                        .align(Alignment.CenterStart)
                        .padding(horizontal = 16.dp)
                ) {
                    Text(
                        "Companion · Image Gen · Editor",
                        style = MaterialTheme.typography.titleMedium,
                        color = Color.White
                    )
                    Text(
                        "Powered by Firebase AI Logic & Gemini",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.85f)
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            TabRow(
                selectedTabIndex = selectedTab,
                containerColor = MaterialTheme.colorScheme.background
            ) {
                Tab(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    text = { Text("Companion") },
                    modifier = Modifier.testTag("ai_tab_companion")
                )
                Tab(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    text = { Text("Create Art") },
                    modifier = Modifier.testTag("ai_tab_generator")
                )
                Tab(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    text = { Text("Editor") },
                    modifier = Modifier.testTag("ai_tab_editor")
                )
            }

            when (selectedTab) {
                0 -> AiCompanionTab(geminiRepo = geminiRepo, firestoreRepo = firestoreRepo)
                1 -> AiImageGeneratorTab(geminiRepo = geminiRepo)
                else -> AiImageEditorTab(geminiRepo = geminiRepo)
            }
        }
    }
}

@Composable
private fun AiCompanionTab(
    geminiRepo: GeminiAiRepository,
    firestoreRepo: FirestoreRepository
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var personaId by remember { mutableStateOf(CuratedContent.AI_PERSONAS.first().id) }
    val persona = CuratedContent.AI_PERSONAS.first { it.id == personaId }
    var customInstruction by remember { mutableStateOf(CuratedContent.AI_PERSONAS.last().systemInstruction) }

    var messages by remember { mutableStateOf<List<AiChatMessageDoc>>(emptyList()) }
    var streamingText by remember { mutableStateOf<String?>(null) }
    var isSending by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var draft by remember { mutableStateOf("") }
    var attachedBitmap by remember { mutableStateOf<Bitmap?>(null) }
    val listState = rememberLazyListState()

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) {
            scope.launch {
                val bmp = withContext(Dispatchers.IO) {
                    runCatching {
                        context.contentResolver.openInputStream(uri)?.use { stream ->
                            BitmapFactory.decodeStream(stream)?.let { decodeScaled(it, 1024) }
                        }
                    }.getOrNull()
                }
                if (bmp != null) attachedBitmap = bmp
                else errorMessage = "Could not load selected image."
            }
        }
    }

    LaunchedEffect(personaId) {
        errorMessage = null
        streamingText = null
        firestoreRepo.observeAiChat(personaId).collect { list ->
            messages = list
        }
    }

    LaunchedEffect(messages.size, streamingText) {
        val count = messages.size + (if (streamingText != null) 1 else 0)
        if (count > 0) listState.animateScrollToItem(count)
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            LazyRow(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                items(CuratedContent.AI_PERSONAS, key = { it.id }) { p ->
                    FilterChip(
                        selected = p.id == personaId,
                        onClick = { personaId = p.id },
                        label = { Text(p.name) },
                        shape = CircleShape,
                        modifier = Modifier.testTag("ai_persona_${p.id}")
                    )
                }
            }
            if (messages.isNotEmpty()) {
                IconButton(
                    onClick = {
                        scope.launch {
                            firestoreRepo.clearAiChat(messages)
                        }
                    },
                    modifier = Modifier.testTag("ai_clear_chat_button")
                ) {
                    Icon(
                        Icons.Outlined.DeleteSweep,
                        contentDescription = "Clear conversation",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        if (personaId == "custom_trained") {
            OutlinedTextField(
                value = customInstruction,
                onValueChange = { customInstruction = it.take(500) },
                label = { Text("Custom persona prompt") },
                maxLines = 2,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp)
                    .testTag("ai_custom_prompt_input")
            )
        }

        if (errorMessage != null) {
            ErrorBanner(
                message = errorMessage!!,
                onDismiss = { errorMessage = null },
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)
            )
        }

        LazyColumn(
            state = listState,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                AiChatBubble(role = "assistant", content = persona.greeting, label = persona.name)
            }
            items(messages, key = { it.id.ifBlank { "${it.role}_${it.content.hashCode()}" } }) { msg ->
                AiChatBubble(
                    role = msg.role,
                    content = msg.content,
                    label = if (msg.role == "assistant") persona.name else "You"
                )
            }
            if (streamingText != null) {
                item {
                    AiChatBubble(
                        role = "assistant",
                        content = streamingText!!.ifBlank { "Thinking..." },
                        label = persona.name
                    )
                }
            }
        }

        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
        ) {
            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                attachedBitmap?.let { bmp ->
                    Row(
                        modifier = Modifier.padding(bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Image(
                            bitmap = bmp.asImageBitmap(),
                            contentDescription = "Attached photo preview",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(52.dp)
                                .clip(RoundedCornerShape(10.dp))
                        )
                        Text("Photo attached", style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
                        IconButton(onClick = { attachedBitmap = null }) {
                            Icon(Icons.Outlined.Close, contentDescription = "Remove photo", modifier = Modifier.size(18.dp))
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    IconButton(
                        onClick = {
                            picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        enabled = !isSending,
                        modifier = Modifier.testTag("ai_attach_photo_button")
                    ) {
                        Icon(Icons.Outlined.AddPhotoAlternate, contentDescription = "Attach photo")
                    }
                    OutlinedTextField(
                        value = draft,
                        onValueChange = { draft = it.take(1500) },
                        placeholder = { Text("Ask ${persona.name}...") },
                        maxLines = 3,
                        shape = RoundedCornerShape(22.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("ai_chat_input")
                    )
                    IconButton(
                        onClick = {
                            val prompt = draft.trim()
                            val photo = attachedBitmap
                            if ((prompt.isNotEmpty() || photo != null) && !isSending) {
                                draft = ""
                                attachedBitmap = null
                                errorMessage = null
                                isSending = true
                                streamingText = ""
                                val activePrompt = if (personaId == "custom_trained") customInstruction else persona.systemInstruction
                                val displayUser = if (photo != null) "[Photo attached] ${prompt.ifBlank { "Analyze this image." }}" else prompt
                                scope.launch {
                                    firestoreRepo.saveAiChatMessage(personaId, "user", displayUser)
                                    val result = geminiRepo.streamChatReply(
                                        systemPrompt = activePrompt,
                                        history = messages,
                                        userMessage = prompt,
                                        attachedImage = photo,
                                        onChunk = { streamingText = it }
                                    )
                                    result.onSuccess { reply ->
                                        firestoreRepo.saveAiChatMessage(personaId, "assistant", reply)
                                    }.onFailure { err ->
                                        errorMessage = err.localizedMessage ?: "Failed to reach Gemini AI."
                                    }
                                    streamingText = null
                                    isSending = false
                                }
                            }
                        },
                        enabled = !isSending && (draft.isNotBlank() || attachedBitmap != null),
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primary)
                            .testTag("ai_chat_send_button")
                    ) {
                        if (isSending) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                color = MaterialTheme.colorScheme.onPrimary,
                                strokeWidth = 2.dp
                            )
                        } else {
                            Icon(
                                Icons.AutoMirrored.Filled.Send,
                                contentDescription = "Send prompt",
                                tint = MaterialTheme.colorScheme.onPrimary
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AiChatBubble(role: String, content: String, label: String) {
    val isUser = role == "user"
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = if (isUser) Alignment.End else Alignment.Start
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
        )
        Surface(
            shape = RoundedCornerShape(
                topStart = 18.dp,
                topEnd = 18.dp,
                bottomStart = if (isUser) 18.dp else 4.dp,
                bottomEnd = if (isUser) 4.dp else 18.dp
            ),
            color = if (isUser) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.surface,
            border = if (isUser) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.widthIn(max = 320.dp)
        ) {
            Text(
                text = content,
                style = MaterialTheme.typography.bodyMedium,
                color = if (isUser) MaterialTheme.colorScheme.onSecondary else MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
            )
        }
    }
}

@Composable
private fun AiImageGeneratorTab(geminiRepo: GeminiAiRepository) {
    val scope = rememberCoroutineScope()
    var prompt by remember { mutableStateOf("") }
    var selectedStyle by remember { mutableStateOf(CuratedContent.IMAGE_STYLES.first()) }
    var selectedAspect by remember { mutableStateOf("Square") }
    var isGenerating by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    val gallery = remember { mutableStateListOf<GeneratedImageItem>() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (errorMessage != null) {
            ErrorBanner(message = errorMessage!!, onDismiss = { errorMessage = null })
        }

        OutlinedTextField(
            value = prompt,
            onValueChange = { prompt = it.take(500) },
            label = { Text("Describe the image you want to create") },
            placeholder = { Text("Minimalist sunroom with linen sofa and golden hour shadows...") },
            minLines = 3,
            maxLines = 4,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("ai_gen_prompt_input")
        )

        Text("Quick templates", style = MaterialTheme.typography.labelLarge)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(CuratedContent.IMAGE_TEMPLATES, key = { it.title }) { template ->
                FilterChip(
                    selected = false,
                    onClick = { prompt = template.prompt },
                    label = { Text(template.title) },
                    shape = CircleShape,
                    modifier = Modifier.testTag("ai_template_${template.title.lowercase().replace(" ", "_")}")
                )
            }
        }

        Text("Style", style = MaterialTheme.typography.labelLarge)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(CuratedContent.IMAGE_STYLES, key = { it }) { style ->
                FilterChip(
                    selected = selectedStyle == style,
                    onClick = { selectedStyle = style },
                    label = { Text(style) },
                    shape = CircleShape,
                    modifier = Modifier.testTag("ai_style_${style.lowercase().replace(" ", "_")}")
                )
            }
        }

        Text("Aspect Ratio", style = MaterialTheme.typography.labelLarge)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Square", "Landscape", "Portrait").forEach { aspect ->
                FilterChip(
                    selected = selectedAspect == aspect,
                    onClick = { selectedAspect = aspect },
                    label = { Text(aspect) },
                    shape = CircleShape,
                    modifier = Modifier.testTag("ai_aspect_${aspect.lowercase()}")
                )
            }
        }

        Button(
            onClick = {
                if (prompt.isNotBlank() && !isGenerating) {
                    isGenerating = true
                    errorMessage = null
                    scope.launch {
                        val res = geminiRepo.generateImage(prompt.trim(), selectedStyle, selectedAspect)
                        res.onSuccess { bmp ->
                            gallery.add(
                                0,
                                GeneratedImageItem(
                                    id = UUID.randomUUID().toString(),
                                    prompt = prompt.trim(),
                                    style = selectedStyle,
                                    aspectLabel = selectedAspect,
                                    bitmap = bmp
                                )
                            )
                        }.onFailure { err ->
                            errorMessage = err.localizedMessage
                                ?: "Image generation requires Firebase Blaze billing enabled on this project."
                        }
                        isGenerating = false
                    }
                }
            },
            enabled = prompt.isNotBlank() && !isGenerating,
            shape = CircleShape,
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .testTag("ai_generate_image_button")
        ) {
            if (isGenerating) {
                CircularProgressIndicator(
                    color = MaterialTheme.colorScheme.onPrimary,
                    strokeWidth = 2.dp,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text("Generating with Gemini...")
            } else {
                Icon(Icons.Outlined.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text("Generate Artwork")
            }
        }

        gallery.forEach { item ->
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Image(
                        bitmap = item.bitmap.asImageBitmap(),
                        contentDescription = item.prompt,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(
                                when (item.aspectLabel) {
                                    "Landscape" -> 16f / 9f
                                    "Portrait" -> 9f / 16f
                                    else -> 1f
                                }
                            )
                            .clip(RoundedCornerShape(12.dp))
                    )
                    Text(
                        "${item.style} · ${item.aspectLabel}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Text(item.prompt, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun AiImageEditorTab(geminiRepo: GeminiAiRepository) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var sourceBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var resultBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var selectedEditType by remember { mutableStateOf(CuratedContent.EDIT_TYPES.first()) }
    var instruction by remember { mutableStateOf("") }
    var isEditing by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) {
            scope.launch {
                val bmp = withContext(Dispatchers.IO) {
                    runCatching {
                        context.contentResolver.openInputStream(uri)?.use { stream ->
                            BitmapFactory.decodeStream(stream)?.let { decodeScaled(it, 1024) }
                        }
                    }.getOrNull()
                }
                if (bmp != null) {
                    sourceBitmap = bmp
                    resultBitmap = null
                    errorMessage = null
                } else {
                    errorMessage = "Unable to decode selected image."
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (errorMessage != null) {
            ErrorBanner(message = errorMessage!!, onDismiss = { errorMessage = null })
        }

        OutlinedButton(
            onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            shape = CircleShape,
            modifier = Modifier
                .fillMaxWidth()
                .testTag("ai_editor_pick_image_button")
        ) {
            Icon(Icons.Outlined.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text(if (sourceBitmap == null) "Choose Photo to Edit" else "Choose Different Photo")
        }

        sourceBitmap?.let { bmp ->
            Text("Original", style = MaterialTheme.typography.labelLarge)
            Image(
                bitmap = bmp.asImageBitmap(),
                contentDescription = "Original photo",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1.1f)
                    .clip(RoundedCornerShape(16.dp))
            )
        }

        Text("Edit mode", style = MaterialTheme.typography.labelLarge)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(CuratedContent.EDIT_TYPES, key = { it.first }) { pair ->
                FilterChip(
                    selected = selectedEditType.first == pair.first,
                    onClick = { selectedEditType = pair },
                    label = { Text(pair.second) },
                    shape = CircleShape,
                    modifier = Modifier.testTag("ai_edit_mode_${pair.first}")
                )
            }
        }

        Text("Style presets", style = MaterialTheme.typography.labelLarge)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(CuratedContent.EDIT_STYLE_PRESETS, key = { it }) { preset ->
                FilterChip(
                    selected = false,
                    onClick = { instruction = preset },
                    label = { Text(preset) },
                    shape = CircleShape
                )
            }
        }

        OutlinedTextField(
            value = instruction,
            onValueChange = { instruction = it.take(400) },
            label = { Text("Edit instruction") },
            placeholder = { Text("Warm film grain, soft sunlit highlights...") },
            minLines = 2,
            maxLines = 4,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("ai_editor_instruction_input")
        )

        Button(
            onClick = {
                val input = sourceBitmap ?: return@Button
                if (!isEditing) {
                    isEditing = true
                    errorMessage = null
                    scope.launch {
                        val res = geminiRepo.editImage(
                            inputBitmap = input,
                            editTypeLabel = selectedEditType.second,
                            instruction = instruction.ifBlank { "Enhance clarity, lighting, and balanced color harmony." }
                        )
                        res.onSuccess { edited -> resultBitmap = edited }
                            .onFailure { err ->
                                errorMessage = err.localizedMessage
                                    ?: "Image editing requires Firebase Blaze billing enabled on this project."
                            }
                        isEditing = false
                    }
                }
            },
            enabled = sourceBitmap != null && !isEditing,
            shape = CircleShape,
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .testTag("ai_editor_apply_button")
        ) {
            if (isEditing) {
                CircularProgressIndicator(
                    color = MaterialTheme.colorScheme.onPrimary,
                    strokeWidth = 2.dp,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text("Applying edit...")
            } else {
                Icon(Icons.Outlined.Edit, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text("Apply AI Edit")
            }
        }

        resultBitmap?.let { out ->
            Text("Edited Result", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
            Image(
                bitmap = out.asImageBitmap(),
                contentDescription = "Edited photo result",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1.1f)
                    .clip(RoundedCornerShape(16.dp))
            )
        }
        Spacer(modifier = Modifier.height(16.dp))
    }
}

private fun decodeScaled(src: Bitmap, maxDim: Int): Bitmap {
    val maxSide = maxOf(src.width, src.height)
    if (maxSide <= maxDim) return src
    val scale = maxDim.toFloat() / maxSide
    return Bitmap.createScaledBitmap(
        src,
        (src.width * scale).toInt().coerceAtLeast(1),
        (src.height * scale).toInt().coerceAtLeast(1),
        true
    )
}
