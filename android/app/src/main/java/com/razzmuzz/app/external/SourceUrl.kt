package com.razzmuzz.app.external

import java.net.URI

/** Accepts links to a single item on the supported sites and returns them in one canonical form. */
object SourceUrl {
    private val ARCHIVE_ITEM = Regex("/details/[^/]+(/.*)?")
    private val COMMONS_FILE = Regex("/wiki/File:[^/]+")
    private val YOUTUBE_ID = Regex("[A-Za-z0-9_-]{11}")
    private val YOUTUBE_HOSTS = setOf("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com")

    fun parse(text: String): String? {
        val uri = runCatching { URI(text.trim()) }.getOrNull() ?: return null
        if (uri.scheme?.lowercase() !in setOf("https", "http") || uri.userInfo != null || uri.port != -1) return null
        val path = uri.rawPath ?: return null
        return when (uri.host?.lowercase()) {
            "archive.org", "www.archive.org" -> if (ARCHIVE_ITEM.matches(path)) "https://archive.org$path" else null
            "commons.wikimedia.org", "commons.m.wikimedia.org" ->
                if (COMMONS_FILE.matches(path)) "https://commons.wikimedia.org$path" else null
            in YOUTUBE_HOSTS -> parseYouTubeWatch(uri.rawQuery, path)
            "youtu.be", "www.youtu.be" -> {
                val id = path.trim('/').substringBefore('/').takeIf { YOUTUBE_ID.matches(it) } ?: return null
                "https://www.youtube.com/watch?v=$id"
            }
            else -> null
        }
    }

    private fun parseYouTubeWatch(rawQuery: String?, path: String): String? {
        if (path == "/watch") {
            val id = queryParam(rawQuery, "v")?.takeIf { YOUTUBE_ID.matches(it) } ?: return null
            return "https://www.youtube.com/watch?v=$id"
        }
        val prefix = listOf("/shorts/", "/embed/", "/live/").firstOrNull { path.startsWith(it) } ?: return null
        val id = path.removePrefix(prefix).substringBefore('/').takeIf { YOUTUBE_ID.matches(it) } ?: return null
        return "https://www.youtube.com/watch?v=$id"
    }

    private fun queryParam(rawQuery: String?, key: String): String? {
        if (rawQuery.isNullOrBlank()) return null
        return rawQuery.split('&')
            .mapNotNull { part ->
                val idx = part.indexOf('=')
                if (idx <= 0) null else part.substring(0, idx) to part.substring(idx + 1)
            }
            .firstOrNull { it.first == key }
            ?.second
    }
}
