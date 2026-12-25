package com.example.data

import android.content.Context
import com.example.R
import com.example.firebase.OperationType
import com.example.firebase.handleFirestoreError
import com.example.model.AiChatMessageDoc
import com.example.model.BoardDoc
import com.example.model.CommunityMessageDoc
import com.example.model.CommunityPinDoc
import com.example.model.DisplayPin
import com.example.model.PinCommentDoc
import com.example.model.SavedPinDoc
import com.example.model.UserProfileDoc
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class FirestoreRepository(private val db: FirebaseFirestore) {

    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private val auth get() = Firebase.auth

    private fun requireUserId(): String {
        val uid = auth.currentUser?.uid
        if (uid.isNullOrBlank()) {
            throw IllegalStateException("Please sign in with Google to continue.")
        }
        return uid
    }

    private fun <T> Flow<T>.guardFirestoreFlow(
        operationType: OperationType,
        path: String,
        ownerUid: String?
    ): Flow<T> = catch { error ->
        val firestoreError = generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
        if (firestoreError == null && error is CancellationException) throw error
        val exToLog = firestoreError ?: (error as? Exception)
        if (exToLog != null && (ownerUid == null || auth.currentUser?.uid == ownerUid)) {
            handleFirestoreError(exToLog, operationType, path)
        }
        throw firestoreError ?: error
    }

    // --- USER PROFILE ---

    suspend fun ensureUserProfile(): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Not signed in"))
        val docPath = "users/${user.uid}"
        return try {
            val docRef = db.collection("users").document(user.uid)
            val snap = docRef.get().await()
            if (!snap.exists()) {
                val safeName = (user.displayName?.trim().takeUnless { it.isNullOrBlank() }
                    ?: user.email?.substringBefore("@")
                    ?: "Hi Photos Creator").take(60)
                val payload = mapOf(
                    "userId" to user.uid,
                    "displayName" to safeName,
                    "bio" to "Curating visual inspiration on Hi Photos.",
                    "email" to (user.email?.take(160)),
                    "photoUrl" to (user.photoUrl?.toString()?.take(600)),
                    "themeKey" to "paper",
                    "gridDensity" to "comfort",
                    "notificationsEnabled" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                ).filterValues { it != null }
                docRef.set(payload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    fun observeUserProfile(): Flow<UserProfileDoc?> = flow {
        val uid = requireUserId()
        val path = "users/$uid"
        emitAll(
            db.collection("users").document(uid)
                .snapshots()
                .map { it.toObject(UserProfileDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE) }
                .guardFirestoreFlow(OperationType.GET, path, uid)
        )
    }

    suspend fun updateProfile(displayName: String, bio: String, pinterestUrl: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val path = "users/$uid"
        return try {
            val cleanName = displayName.trim().take(60)
            require(cleanName.isNotEmpty()) { "Display name cannot be empty." }
            val payload = mapOf(
                "displayName" to cleanName,
                "bio" to bio.trim().take(240),
                "pinterestUrl" to pinterestUrl.trim().take(300),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            db.collection("users").document(uid).update(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun updatePreferences(themeKey: String, gridDensity: String, notificationsEnabled: Boolean): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val path = "users/$uid"
        return try {
            val validDensity = if (gridDensity == "cozy") "cozy" else "comfort"
            db.collection("users").document(uid).update(
                mapOf(
                    "themeKey" to themeKey.take(30),
                    "gridDensity" to validDensity,
                    "notificationsEnabled" to notificationsEnabled,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    // --- BOARDS ---

    fun observeBoards(): Flow<List<BoardDoc>> = flow {
        val uid = requireUserId()
        val path = "users/$uid/boards"
        emitAll(
            db.collection("users").document(uid).collection("boards")
                .snapshots()
                .map { snap ->
                    snap.toObjects(BoardDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.updatedAt?.seconds ?: 0L }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    suspend fun createBoard(name: String, description: String): Result<String> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val docRef = db.collection("users").document(uid).collection("boards").document()
        return try {
            val cleanName = name.trim().take(60)
            require(cleanName.isNotEmpty()) { "Board name is required." }
            val payload = mapOf(
                "userId" to uid,
                "name" to cleanName,
                "description" to description.trim().take(240),
                "pinIds" to emptyList<String>(),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun togglePinInBoard(board: BoardDoc, pin: DisplayPin): Result<Boolean> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val docRef = db.collection("users").document(uid).collection("boards").document(board.id)
        return try {
            val currentIds = board.pinIds.toMutableList()
            val added = if (currentIds.contains(pin.id)) {
                currentIds.remove(pin.id)
                false
            } else {
                if (currentIds.size < 200) currentIds.add(0, pin.id)
                true
            }
            docRef.update(
                mapOf(
                    "pinIds" to currentIds,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            if (added) {
                savePin(pin)
            }
            Result.success(added)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun deleteBoard(boardId: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val path = "users/$uid/boards/$boardId"
        return try {
            db.collection("users").document(uid).collection("boards").document(boardId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- SAVED PINS ---

    fun observeSavedPins(): Flow<List<SavedPinDoc>> = flow {
        val uid = requireUserId()
        val path = "users/$uid/savedPins"
        emitAll(
            db.collection("users").document(uid).collection("savedPins")
                .snapshots()
                .map { snap ->
                    snap.toObjects(SavedPinDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt?.seconds ?: 0L }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    suspend fun savePin(pin: DisplayPin): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safeId = sanitizeDocId(pin.id)
        val docRef = db.collection("users").document(uid).collection("savedPins").document(safeId)
        return try {
            val payload = mapOf(
                "userId" to uid,
                "title" to pin.title.trim().take(140).ifEmpty { "Saved Inspiration" },
                "description" to pin.description.trim().take(800),
                "imageUrl" to pin.imageUrl.trim().take(1000),
                "category" to pin.category.trim().take(60).ifEmpty { "Design & Art" },
                "authorName" to pin.authorName.trim().take(80),
                "authorAvatar" to pin.authorAvatar.trim().take(600),
                "tags" to pin.tags.take(15),
                "palette" to pin.palette.take(6),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun unsavePin(pinId: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safeId = sanitizeDocId(pinId)
        val path = "users/$uid/savedPins/$safeId"
        return try {
            db.collection("users").document(uid).collection("savedPins").document(safeId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- COMMUNITY PINS ---

    fun observeCommunityPins(): Flow<List<CommunityPinDoc>> = flow {
        val uid = requireUserId()
        val path = "pins"
        // Matches firestore.rules allow list: resource.data.publicVisible == true
        emitAll(
            db.collection("pins")
                .whereEqualTo("publicVisible", true)
                .snapshots()
                .map { snap ->
                    snap.toObjects(CommunityPinDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt?.seconds ?: 0L }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    fun observeAllCommunityPinsForAdmin(): Flow<List<CommunityPinDoc>> = flow {
        val uid = requireUserId()
        val path = "pins"
        // Permitted by firestore.rules allow list when isAdmin() is true.
        emitAll(
            db.collection("pins")
                .snapshots()
                .map { snap ->
                    snap.toObjects(CommunityPinDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt?.seconds ?: 0L }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    suspend fun publishPin(
        title: String,
        description: String,
        imageUrl: String,
        category: String,
        tags: List<String>,
        priceLabel: String = "",
        shopUrl: String = ""
    ): Result<String> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Please sign in first."))
        val docRef = db.collection("pins").document()
        return try {
            val cleanTitle = title.trim().take(140)
            val cleanUrl = imageUrl.trim().take(1000)
            require(cleanTitle.isNotEmpty()) { "Title is required." }
            require(cleanUrl.isNotEmpty()) { "Please choose an image URL or preset." }
            val authorName = (user.displayName?.trim().takeUnless { it.isNullOrBlank() } ?: "Creator").take(80)
            val payload = mutableMapOf<String, Any>(
                "ownerId" to user.uid,
                "authorName" to authorName,
                "title" to cleanTitle,
                "description" to description.trim().take(1000),
                "imageUrl" to cleanUrl,
                "category" to category.trim().take(60).ifEmpty { "Design & Art" },
                "tags" to tags.map { it.trim() }.filter { it.isNotEmpty() }.take(15),
                "publicVisible" to true,
                "likesCount" to 0L,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            user.photoUrl?.toString()?.take(600)?.let { payload["authorAvatar"] = it }
            if (priceLabel.isNotBlank()) payload["priceLabel"] = priceLabel.trim().take(30)
            if (shopUrl.isNotBlank()) payload["shopUrl"] = shopUrl.trim().take(500)
            docRef.set(payload).await()
            Result.success(docRef.id)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun incrementCommunityPinLikes(pinId: String, delta: Long): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safeId = sanitizeDocId(pinId)
        val path = "pins/$safeId"
        return try {
            val docRef = db.collection("pins").document(safeId)
            val snap = docRef.get().await()
            if (snap.exists()) {
                val current = (snap.data?.get("likesCount") as? Number)?.toLong() ?: 0L
                val next = (current + delta).coerceAtLeast(0L)
                docRef.update(
                    mapOf(
                        "likesCount" to next,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun setCommunityPinVisibility(pinId: String, publicVisible: Boolean): Result<Unit> {
        auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safeId = sanitizeDocId(pinId)
        val path = "pins/$safeId"
        return try {
            db.collection("pins").document(safeId).update(
                mapOf(
                    "publicVisible" to publicVisible,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun deleteCommunityPin(pinId: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safeId = sanitizeDocId(pinId)
        val path = "pins/$safeId"
        return try {
            db.collection("pins").document(safeId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- PIN COMMENTS ---

    fun observeComments(pinId: String): Flow<List<PinCommentDoc>> = flow {
        val uid = requireUserId()
        val safeId = sanitizeDocId(pinId)
        val path = "pins/$safeId/comments"
        emitAll(
            db.collection("pins").document(safeId).collection("comments")
                .whereEqualTo("publicVisible", true)
                .snapshots()
                .map { snap ->
                    snap.toObjects(PinCommentDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedBy { it.createdAt?.seconds ?: Long.MAX_VALUE }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    suspend fun addComment(pinId: String, text: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Please sign in first."))
        val safePinId = sanitizeDocId(pinId)
        val docRef = db.collection("pins").document(safePinId).collection("comments").document()
        return try {
            val clean = text.trim().take(500)
            require(clean.isNotEmpty()) { "Comment cannot be empty." }
            val payload = mutableMapOf<String, Any>(
                "userId" to user.uid,
                "authorName" to (user.displayName?.trim().takeUnless { it.isNullOrBlank() } ?: "Creator").take(80),
                "text" to clean,
                "publicVisible" to true,
                "createdAt" to FieldValue.serverTimestamp()
            )
            user.photoUrl?.toString()?.take(600)?.let { payload["authorAvatar"] = it }
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun deleteComment(pinId: String, commentId: String): Result<Unit> {
        auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safePinId = sanitizeDocId(pinId)
        val safeCommentId = sanitizeDocId(commentId)
        val path = "pins/$safePinId/comments/$safeCommentId"
        return try {
            db.collection("pins").document(safePinId).collection("comments").document(safeCommentId)
                .delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- COMMUNITY DESIGN LOUNGE ---

    fun observeLoungeMessages(roomId: String): Flow<List<CommunityMessageDoc>> = flow {
        val uid = requireUserId()
        val path = "communityMessages"
        emitAll(
            db.collection("communityMessages")
                .whereEqualTo("publicVisible", true)
                .whereEqualTo("roomId", roomId)
                .snapshots()
                .map { snap ->
                    snap.toObjects(CommunityMessageDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedBy { it.createdAt?.seconds ?: Long.MAX_VALUE }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    fun observeAllLoungeMessagesForAdmin(): Flow<List<CommunityMessageDoc>> = flow {
        val uid = requireUserId()
        val path = "communityMessages"
        // Matches firestore.rules allow list: resource.data.publicVisible == true
        emitAll(
            db.collection("communityMessages")
                .whereEqualTo("publicVisible", true)
                .snapshots()
                .map { snap ->
                    snap.toObjects(CommunityMessageDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .sortedByDescending { it.createdAt?.seconds ?: 0L }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    suspend fun sendLoungeMessage(
        roomId: String,
        text: String,
        replyAuthorName: String? = null,
        replyText: String? = null
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Please sign in first."))
        val docRef = db.collection("communityMessages").document()
        return try {
            val clean = text.trim().take(1000)
            require(clean.isNotEmpty()) { "Message cannot be empty." }
            val safeRoom = if (roomId in listOf("general", "photography", "travel", "style")) roomId else "general"
            val payload = mutableMapOf<String, Any>(
                "senderId" to user.uid,
                "senderName" to (user.displayName?.trim().takeUnless { it.isNullOrBlank() } ?: "Creator").take(80),
                "roomId" to safeRoom,
                "text" to clean,
                "publicVisible" to true,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            user.photoUrl?.toString()?.take(600)?.let { payload["senderAvatar"] = it }
            if (!replyAuthorName.isNullOrBlank()) payload["replyAuthorName"] = replyAuthorName.take(80)
            if (!replyText.isNullOrBlank()) payload["replyText"] = replyText.take(160)
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun deleteLoungeMessage(messageId: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val safeId = sanitizeDocId(messageId)
        val path = "communityMessages/$safeId"
        return try {
            db.collection("communityMessages").document(safeId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- AI COMPANION HISTORY ---

    fun observeAiChat(personaId: String): Flow<List<AiChatMessageDoc>> = flow {
        val uid = requireUserId()
        val path = "users/$uid/aiChats"
        emitAll(
            db.collection("users").document(uid).collection("aiChats")
                .snapshots()
                .map { snap ->
                    snap.toObjects(AiChatMessageDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                        .filter { it.personaId == personaId }
                        .sortedBy { it.createdAt?.seconds ?: Long.MAX_VALUE }
                }
                .guardFirestoreFlow(OperationType.LIST, path, uid)
        )
    }

    suspend fun saveAiChatMessage(personaId: String, role: String, content: String): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        val docRef = db.collection("users").document(uid).collection("aiChats").document()
        return try {
            val payload = mapOf(
                "userId" to uid,
                "personaId" to personaId.take(40),
                "role" to if (role == "assistant") "assistant" else "user",
                "content" to content.trim().take(8000).ifEmpty { "..." },
                "createdAt" to FieldValue.serverTimestamp()
            )
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun clearAiChat(messages: List<AiChatMessageDoc>): Result<Unit> {
        val uid = auth.currentUser?.uid ?: return Result.failure(IllegalStateException("Not signed in"))
        return try {
            messages.forEach { msg ->
                if (msg.id.isNotBlank()) {
                    db.collection("users").document(uid).collection("aiChats").document(msg.id).delete().await()
                }
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, "users/$uid/aiChats")
            Result.failure(e)
        }
    }

    private fun sanitizeDocId(raw: String): String =
        raw.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(120).ifEmpty { "doc_item" }
}
