package com.example.model

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

sealed interface UiState<out T> {
    data object Idle : UiState<Nothing>
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

// --- FIRESTORE DATA MODELS (strictly 1:1 with firestore.rules) ---

@Keep
@IgnoreExtraProperties
data class UserProfileDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val bio: String = "",
    val email: String = "",
    val photoUrl: String = "",
    val coverUrl: String = "",
    val pinterestUrl: String = "",
    val themeKey: String = "paper",
    val gridDensity: String = "comfort",
    val notificationsEnabled: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class BoardDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val name: String = "",
    val description: String = "",
    val pinIds: List<String> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class SavedPinDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val title: String = "",
    val description: String = "",
    val imageUrl: String = "",
    val category: String = "",
    val authorName: String = "",
    val authorAvatar: String = "",
    val tags: List<String> = emptyList(),
    val palette: List<String> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CommunityPinDoc(
    @DocumentId val id: String = "",
    val ownerId: String = "",
    val authorName: String = "",
    val authorAvatar: String = "",
    val title: String = "",
    val description: String = "",
    val imageUrl: String = "",
    val category: String = "",
    val tags: List<String> = emptyList(),
    val publicVisible: Boolean = true,
    val likesCount: Long = 0L,
    val priceLabel: String = "",
    val shopUrl: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class PinCommentDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val authorName: String = "",
    val authorAvatar: String = "",
    val text: String = "",
    val publicVisible: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CommunityMessageDoc(
    @DocumentId val id: String = "",
    val senderId: String = "",
    val senderName: String = "",
    val senderAvatar: String = "",
    val roomId: String = "general",
    val text: String = "",
    val replyAuthorName: String = "",
    val replyText: String = "",
    val publicVisible: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class AiChatMessageDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val personaId: String = "helpful_friend",
    val role: String = "user",
    val content: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null
)

// --- UI DOMAIN MODELS ---

data class DisplayPin(
    val id: String,
    val title: String,
    val description: String,
    val imageUrl: String,
    val category: String,
    val tags: List<String> = emptyList(),
    val authorName: String,
    val authorAvatar: String = "",
    val ownerId: String = "",
    val likesCount: Int = 0,
    val aspectRatio: Float = 0.8f,
    val palette: List<String> = listOf("#FAF8F3", "#122040", "#D32F27", "#8A97B5"),
    val priceLabel: String = "",
    val shopUrl: String = "",
    val isCommunity: Boolean = false,
    // Web / OG / Accessibility / SEO / GEO / AEO metadata
    val sourceUrl: String = "",
    val sourceDomain: String = "",
    val ogTitle: String = "",
    val ogDescription: String = "",
    val altText: String = "",
    val geoLocation: String = "",
    val aeoSummary: String = "",
    val license: String = "",
    val sourceProvider: String = "Hi Photos",
    val isWebResult: Boolean = false
) {
    val effectiveSourceUrl: String
        get() = sourceUrl.ifBlank { shopUrl.ifBlank { imageUrl } }

    val effectiveSourceDomain: String
        get() = sourceDomain.ifBlank {
            runCatching { android.net.Uri.parse(effectiveSourceUrl).host.orEmpty().removePrefix("www.") }
                .getOrDefault("")
                .ifBlank { "hiphotos.app" }
        }

    val effectiveAltText: String
        get() = altText.ifBlank {
            if (description.isNotBlank()) "$title — ${description.take(120)}"
            else "$title by $authorName ($category)"
        }

    val effectiveOgTitle: String
        get() = ogTitle.ifBlank { "$title | $effectiveSourceDomain" }

    val effectiveOgDescription: String
        get() = ogDescription.ifBlank {
            description.ifBlank { "Visual inspiration in $category curated by $authorName." }.take(200)
        }
}

data class VisualSearchAnalysis(
    val query: String,
    val category: String,
    val altText: String,
    val ogTitle: String,
    val ogDescription: String,
    val geoHint: String,
    val aeoSummary: String,
    val keywords: List<String>
)

data class PinSeoAeoMetadata(
    val ogTitle: String,
    val ogDescription: String,
    val altText: String,
    val geoLocation: String,
    val aeoSummary: String,
    val seoKeywords: List<String>
)

data class ReelItem(
    val id: String,
    val title: String,
    val description: String,
    val imageUrl: String,
    val category: String,
    val authorName: String,
    val musicTitle: String,
    val likesCount: Int,
    val commentsCount: Int
)

data class NovelItem(
    val id: String,
    val title: String,
    val author: String,
    val coverUrl: String,
    val synopsis: String,
    val rating: String,
    val genres: List<String>,
    val status: String,
    val chapters: List<NovelChapter>
)

data class NovelChapter(
    val number: Int,
    val title: String,
    val content: String
)

data class AiPersona(
    val id: String,
    val name: String,
    val subtitle: String,
    val systemInstruction: String,
    val greeting: String
)

data class ImageTemplate(
    val title: String,
    val prompt: String
)

data class GeneratedImageItem(
    val id: String,
    val prompt: String,
    val style: String,
    val aspectLabel: String,
    val bitmap: android.graphics.Bitmap,
    val createdAtMs: Long = System.currentTimeMillis()
)

data class LoungeRoom(
    val id: String,
    val label: String,
    val subtitle: String
)
