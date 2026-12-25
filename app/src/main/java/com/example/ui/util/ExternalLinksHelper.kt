package com.example.ui.util

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import com.example.model.DisplayPin
import java.net.URLEncoder
import java.util.Locale

fun formatCompactCount(count: Int): String = when {
    count >= 1_000_000 -> String.format(Locale.US, "%.1fm", count / 1_000_000f).replace(".0m", "m")
    count >= 1_000 -> String.format(Locale.US, "%.1fk", count / 1_000f).replace(".0k", "k")
    else -> count.toString()
}

fun openUrlInBrowser(context: Context, rawUrl: String) {
    val clean = rawUrl.trim()
    if (!clean.startsWith("https://") && !clean.startsWith("http://")) {
        Toast.makeText(context, "Invalid link URL", Toast.LENGTH_SHORT).show()
        return
    }
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(clean)))
    }.onFailure {
        Toast.makeText(context, "No browser app found to open link", Toast.LENGTH_SHORT).show()
    }
}

/**
 * Opens Google Lens for any hosted web image URL via lens.google.com/uploadbyurl.
 */
fun openGoogleLensForUrl(context: Context, imageUrl: String) {
    val clean = imageUrl.trim()
    if (clean.startsWith("https://") || clean.startsWith("http://")) {
        val encoded = URLEncoder.encode(clean, "UTF-8")
        val lensUrl = "https://lens.google.com/uploadbyurl?url=$encoded"
        runCatching {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(lensUrl)))
        }.onFailure {
            Toast.makeText(context, "Unable to open Google Lens", Toast.LENGTH_SHORT).show()
        }
    } else {
        openUrlInBrowser(context, "https://lens.google.com/")
    }
}

/**
 * Opens Google Lens for a locally picked image URI.
 * Targets the Google App if installed; falls back to system share sheet or Lens web page.
 */
fun openGoogleLensForImageUri(context: Context, imageUri: Uri?) {
    if (imageUri == null) {
        openUrlInBrowser(context, "https://lens.google.com/")
        return
    }
    val targeted = Intent(Intent.ACTION_SEND).apply {
        type = "image/*"
        putExtra(Intent.EXTRA_STREAM, imageUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        setPackage("com.google.android.googlequicksearchbox")
    }
    val resolved = context.packageManager.queryIntentActivities(targeted, 0)
    if (resolved.isNotEmpty()) {
        runCatching {
            context.startActivity(Intent.createChooser(targeted, "Search with Google Lens"))
            return
        }
    }
    val generic = Intent(Intent.ACTION_SEND).apply {
        type = "image/*"
        putExtra(Intent.EXTRA_STREAM, imageUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    runCatching {
        context.startActivity(Intent.createChooser(generic, "Search image with Google Lens / app"))
    }.onFailure {
        openUrlInBrowser(context, "https://lens.google.com/")
    }
}

fun sharePinWithOg(context: Context, pin: DisplayPin) {
    val text = buildString {
        appendLine(pin.effectiveOgTitle)
        appendLine(pin.effectiveOgDescription)
        if (pin.aeoSummary.isNotBlank()) {
            appendLine()
            appendLine(pin.aeoSummary)
        }
        appendLine()
        appendLine("Source: ${pin.effectiveSourceUrl}")
        append("Image: ${pin.imageUrl}")
    }
    val sendIntent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_SUBJECT, pin.effectiveOgTitle)
        putExtra(Intent.EXTRA_TEXT, text)
    }
    runCatching {
        context.startActivity(Intent.createChooser(sendIntent, "Share pin"))
    }
}

fun copyTextToClipboard(context: Context, label: String, text: String) {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
    cm?.setPrimaryClip(ClipData.newPlainText(label, text))
    Toast.makeText(context, "$label copied", Toast.LENGTH_SHORT).show()
}

fun buildOgSeoJsonLd(pin: DisplayPin): String {
    val kw = (pin.tags + listOf(pin.category.lowercase())).distinct().joinToString(", ")
    return """
        {
          "@context": "https://schema.org",
          "@type": "ImageObject",
          "name": "${pin.effectiveOgTitle.replace("\"", "'")}",
          "description": "${pin.effectiveOgDescription.replace("\"", "'")}",
          "contentUrl": "${pin.imageUrl}",
          "acquireLicensePage": "${pin.effectiveSourceUrl}",
          "creator": "${pin.authorName.replace("\"", "'")}",
          "keywords": "$kw",
          "contentLocation": "${pin.geoLocation.ifBlank { "Global" }.replace("\"", "'")}",
          "abstract": "${pin.aeoSummary.ifBlank { pin.effectiveOgDescription }.replace("\"", "'")}",
          "accessibilitySummary": "${pin.effectiveAltText.replace("\"", "'")}"
        }
    """.trimIndent()
}
