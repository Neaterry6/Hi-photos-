package com.example.data

import android.graphics.Bitmap
import android.util.Log
import com.example.model.AiChatMessageDoc
import com.example.model.DisplayPin
import com.example.model.PinSeoAeoMetadata
import com.example.model.VisualSearchAnalysis
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.AspectRatio
import com.google.firebase.ai.type.ImageConfig
import com.google.firebase.ai.type.ImagePart
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.ResponseModality
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

private const val TAG = "GeminiAiRepository"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L
private const val IMAGE_TIMEOUT_MS = 60_000L

private val TRANSIENT_HTTP_REGEX = Regex("\\b(?:429|503|504)\\b")
private val NON_TRANSIENT_HTTP_REGEX = Regex("\\b(?:400|401|403)\\b")
private val TRANSIENT_PHRASES = listOf(
    "unavailable",
    "overloaded",
    "high demand",
    "resource exhausted",
    "resource_exhausted",
    "quota",
    "rate limit",
    "too many requests",
    "deadline exceeded"
)

class GeminiAiRepository {

    private fun isTransientFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) return true
        if (e is ServerException) {
            val msg = e.message.orEmpty().lowercase()
            if ("app check" in msg || NON_TRANSIENT_HTTP_REGEX.containsMatchIn(msg)) return false
            return TRANSIENT_HTTP_REGEX.containsMatchIn(msg) || TRANSIENT_PHRASES.any { it in msg }
        }
        return false
    }

    private fun buildTextModel(modelName: String, level: ThinkingLevel, systemPrompt: String): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            systemInstruction = content { text(systemPrompt) },
            generationConfig = generationConfig {
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            }
        )

    private val defaultAnalysisPrimary by lazy {
        buildTextModel(
            modelName = "gemini-4-hydrogen",
            level = ThinkingLevel.LOW,
            systemPrompt = "You are Hi Photos visual search assistant. Describe aesthetics, style, color palette, mood, and suggest 3 concise search tags."
        )
    }

    private val defaultAnalysisFallback by lazy {
        buildTextModel(
            modelName = "gemini-3.5-flash-lite",
            level = ThinkingLevel.MINIMAL,
            systemPrompt = "You are Hi Photos visual search assistant. Describe aesthetics, style, color palette, mood, and suggest 3 concise search tags."
        )
    }

    private suspend fun <T> runWithFallback(
        primary: GenerativeModel,
        fallback: GenerativeModel,
        block: suspend (GenerativeModel) -> T
    ): T {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primary) }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model timed out after ${PRIMARY_TIMEOUT_MS}ms; switching to fallback", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientFailure(e)) throw e
            Log.w(TAG, "Primary model hit transient error; switching to fallback", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallback) }
    }

    suspend fun streamChatReply(
        systemPrompt: String,
        history: List<AiChatMessageDoc>,
        userMessage: String,
        attachedImage: Bitmap? = null,
        onChunk: (String) -> Unit
    ): Result<String> {
        return try {
            val primary = buildTextModel("gemini-4-hydrogen", ThinkingLevel.LOW, systemPrompt)
            val fallback = buildTextModel("gemini-3.5-flash-lite", ThinkingLevel.MINIMAL, systemPrompt)
            val sdkHistory = history.takeLast(14).map { msg ->
                content(if (msg.role == "assistant") "model" else "user") {
                    text(msg.content)
                }
            }
            val reply = runWithFallback(primary, fallback) { model ->
                val buffer = StringBuilder()
                val flow = if (attachedImage != null) {
                    val promptContent = content {
                        image(attachedImage)
                        text(userMessage.ifBlank { "Analyze this photo's aesthetic, colors, and mood." })
                    }
                    model.generateContentStream(promptContent)
                } else {
                    val chat = model.startChat(history = sdkHistory)
                    chat.sendMessageStream(userMessage)
                }
                flow.collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        buffer.append(delta)
                        onChunk(buffer.toString())
                    }
                }
                buffer.toString()
            }
            if (reply.isBlank()) {
                Result.failure(IllegalStateException("The AI returned an empty response."))
            } else {
                Result.success(reply)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "AI chat timed out", e)
            Result.failure(IllegalStateException("Response timed out. Please try again."))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "AI chat failed", e)
            Result.failure(e)
        }
    }

    private val visualSearchSchema by lazy {
        Schema.obj(
            properties = mapOf(
                "query" to Schema.string(description = "Best 2-4 word visual search query to find similar images on the web"),
                "category" to Schema.string(description = "One of: Architecture, Design & Art, Travel & Nature, Food & Coffee, Style & Outfits, Wallpapers & Art, Nail Art Ideas, Sports & Motion, Icon & Anime"),
                "altText" to Schema.string(description = "Accessible WCAG alt text describing subject, composition, colors, and mood (max 140 chars)"),
                "ogTitle" to Schema.string(description = "Crisp Open Graph title (max 65 chars)"),
                "ogDescription" to Schema.string(description = "Open Graph meta description (max 155 chars)"),
                "geoHint" to Schema.string(description = "Likely region, architectural origin, or setting style if identifiable, otherwise Global"),
                "aeoSummary" to Schema.string(description = "Direct 1-2 sentence Answer Engine Optimization summary explaining what this image depicts and how to use it"),
                "keywords" to Schema.array(
                    items = Schema.string(),
                    description = "5 concise SEO search keywords"
                )
            )
        )
    }

    private fun structuredConfig(schema: Schema, level: ThinkingLevel) = generationConfig {
        responseMimeType = "application/json"
        responseSchema = schema
        maxOutputTokens = 4096
        thinkingConfig = thinkingConfig {
            thinkingLevel = level
        }
    }

    private val structuredVisionPrimary by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-4-hydrogen",
            generationConfig = structuredConfig(visualSearchSchema, ThinkingLevel.LOW)
        )
    }

    private val structuredVisionFallback by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.5-flash-lite",
            generationConfig = structuredConfig(visualSearchSchema, ThinkingLevel.MINIMAL)
        )
    }

    suspend fun analyzeImageStructured(bitmap: Bitmap): Result<VisualSearchAnalysis> {
        return try {
            val prompt = content {
                image(bitmap)
                text(
                    "Analyze this photo for visual image-to-image search, web accessibility, Open Graph tags, " +
                        "SEO keywords, GEO context, and AEO answer summary. Return concise, accurate fields."
                )
            }
            val jsonStr = runWithFallback(structuredVisionPrimary, structuredVisionFallback) { model ->
                val sb = StringBuilder()
                model.generateContentStream(prompt).collect { chunk ->
                    chunk.text?.let { sb.append(it) }
                }
                sb.toString()
            }
            if (jsonStr.isBlank()) return Result.failure(IllegalStateException("No visual analysis returned."))
            val json = JSONObject(jsonStr)
            val kwArr = json.optJSONArray("keywords")
            val keywords = buildList {
                if (kwArr != null) {
                    for (i in 0 until kwArr.length()) {
                        kwArr.optString(i).trim().takeIf { it.isNotEmpty() }?.let { add(it) }
                    }
                }
            }.take(6)
            Result.success(
                VisualSearchAnalysis(
                    query = json.optString("query").ifBlank { keywords.take(2).joinToString(" ").ifBlank { "aesthetic photo" } },
                    category = json.optString("category").ifBlank { "Design & Art" },
                    altText = json.optString("altText"),
                    ogTitle = json.optString("ogTitle"),
                    ogDescription = json.optString("ogDescription"),
                    geoHint = json.optString("geoHint").ifBlank { "Global" },
                    aeoSummary = json.optString("aeoSummary"),
                    keywords = keywords
                )
            )
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Structured visual search timed out", e)
            Result.failure(IllegalStateException("Visual search timed out. Please retry."))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Structured visual search failed", e)
            Result.failure(e)
        }
    }

    private val seoAeoSchema by lazy {
        Schema.obj(
            properties = mapOf(
                "ogTitle" to Schema.string(description = "Open Graph title (max 65 chars)"),
                "ogDescription" to Schema.string(description = "SEO & OG meta description (max 155 chars)"),
                "altText" to Schema.string(description = "WCAG accessible image alt text describing the visual"),
                "geoLocation" to Schema.string(description = "Geographic or cultural context relevant to the image"),
                "aeoSummary" to Schema.string(description = "Direct 2-sentence Answer Engine Optimization explanation for AI search"),
                "seoKeywords" to Schema.array(
                    items = Schema.string(),
                    description = "6 concise lowercase SEO keywords"
                )
            )
        )
    }

    private val seoPrimary by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-4-hydrogen",
            generationConfig = structuredConfig(seoAeoSchema, ThinkingLevel.LOW)
        )
    }

    private val seoFallback by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.5-flash-lite",
            generationConfig = structuredConfig(seoAeoSchema, ThinkingLevel.MINIMAL)
        )
    }

    suspend fun generatePinSeoAeo(pin: DisplayPin): Result<PinSeoAeoMetadata> {
        return try {
            val promptText = "Generate crisp Web Accessibility alt text, Open Graph (OG) metadata, SEO keywords, " +
                "GEO context, and AEO (Answer Engine Optimization) summary for this image pin:\n" +
                "Title: ${pin.title}\n" +
                "Category: ${pin.category}\n" +
                "Description: ${pin.description}\n" +
                "Creator: ${pin.authorName}\n" +
                "Source: ${pin.effectiveSourceDomain}\n" +
                "Existing tags: ${pin.tags.joinToString(", ")}\n" +
                "Existing geo: ${pin.geoLocation}"
            val jsonStr = runWithFallback(seoPrimary, seoFallback) { model ->
                val sb = StringBuilder()
                model.generateContentStream(promptText).collect { chunk ->
                    chunk.text?.let { sb.append(it) }
                }
                sb.toString()
            }
            if (jsonStr.isBlank()) return Result.failure(IllegalStateException("Empty metadata returned."))
            val json = JSONObject(jsonStr)
            val arr = json.optJSONArray("seoKeywords")
            val keywords = buildList {
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        arr.optString(i).trim().lowercase().takeIf { it.isNotEmpty() }?.let { add(it) }
                    }
                }
            }.take(8)
            Result.success(
                PinSeoAeoMetadata(
                    ogTitle = json.optString("ogTitle"),
                    ogDescription = json.optString("ogDescription"),
                    altText = json.optString("altText"),
                    geoLocation = json.optString("geoLocation"),
                    aeoSummary = json.optString("aeoSummary"),
                    seoKeywords = keywords
                )
            )
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "SEO/AEO generation timed out", e)
            Result.failure(IllegalStateException("Metadata generation timed out."))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "SEO/AEO generation failed", e)
            Result.failure(e)
        }
    }

    private fun imageModelForAspect(aspectLabel: String): GenerativeModel {
        val ratio = when (aspectLabel) {
            "Landscape" -> AspectRatio.LANDSCAPE_16x9
            "Portrait" -> AspectRatio.PORTRAIT_9x16
            else -> AspectRatio.SQUARE_1x1
        }
        return Firebase.ai.generativeModel(
            modelName = "gemini-nano-banana-2.1",
            generationConfig = generationConfig {
                responseModalities = listOf(ResponseModality.IMAGE)
                imageConfig = ImageConfig.builder()
                    .setAspectRatio(ratio)
                    .build()
            }
        )
    }

    suspend fun generateImage(prompt: String, style: String, aspectLabel: String): Result<Bitmap> {
        return try {
            val model = imageModelForAspect(aspectLabel)
            val fullPrompt = "$prompt. Style: $style. High resolution, cohesive lighting, no watermark, no text."
            val bitmap = withTimeout(IMAGE_TIMEOUT_MS) {
                val response = model.generateContent(fullPrompt)
                response.candidates.firstOrNull()
                    ?.content?.parts
                    ?.filterIsInstance<ImagePart>()
                    ?.firstOrNull()?.image
            }
            if (bitmap != null) Result.success(bitmap)
            else Result.failure(IllegalStateException("No image was returned by the model."))
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Image generation timed out", e)
            Result.failure(IllegalStateException("Image generation timed out after 60 seconds."))
        } catch (e: QuotaExceededException) {
            Log.e(TAG, "Image generation quota exceeded", e)
            Result.failure(IllegalStateException("Image generation quota exceeded. Please try again later."))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Image generation failed", e)
            Result.failure(e)
        }
    }

    private val editModel by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-nano-banana-2.1",
            generationConfig = generationConfig {
                responseModalities = listOf(ResponseModality.IMAGE)
            }
        )
    }

    suspend fun editImage(inputBitmap: Bitmap, editTypeLabel: String, instruction: String): Result<Bitmap> {
        return try {
            val bitmap = withTimeout(IMAGE_TIMEOUT_MS) {
                val response = editModel.generateContent(
                    content {
                        image(inputBitmap)
                        text("Apply $editTypeLabel edit: $instruction. Preserve natural coherence and crisp quality.")
                    }
                )
                response.candidates.firstOrNull()
                    ?.content?.parts
                    ?.filterIsInstance<ImagePart>()
                    ?.firstOrNull()?.image
            }
            if (bitmap != null) Result.success(bitmap)
            else Result.failure(IllegalStateException("No edited image was returned by the model."))
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Image editing timed out", e)
            Result.failure(IllegalStateException("Image editing timed out after 60 seconds."))
        } catch (e: QuotaExceededException) {
            Log.e(TAG, "Image editing quota exceeded", e)
            Result.failure(IllegalStateException("Rate limit or quota exceeded. Please try again later."))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Image editing failed", e)
            Result.failure(e)
        }
    }
}
