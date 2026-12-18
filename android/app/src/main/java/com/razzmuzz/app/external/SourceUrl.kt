package com.razzmuzz.app.external

import java.net.URI

/** Accepts links to a single item on the supported sites and returns them in one canonical form. */
object SourceUrl {
    private val ARCHIVE_ITEM = Regex("/details/[^/]+(/.*)?")
    private val COMMONS_FILE = Regex("/wiki/File:[^/]+")

    fun parse(text: String): String? {
        val uri = runCatching { URI(text.trim()) }.getOrNull() ?: return null
        if (uri.scheme?.lowercase() !in setOf("https", "http") || uri.userInfo != null || uri.port != -1) return null
        val path = uri.rawPath ?: return null
        return when (uri.host?.lowercase()) {
            "archive.org", "www.archive.org" -> if (ARCHIVE_ITEM.matches(path)) "https://archive.org$path" else null
            "commons.wikimedia.org", "commons.m.wikimedia.org" ->
                if (COMMONS_FILE.matches(path)) "https://commons.wikimedia.org$path" else null
            else -> null
        }
    }
}
