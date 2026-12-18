package com.razzmuzz.app.external

/** What a source states about a recording, in its own structured fields. */
data class LicenseFacts(
    val source: String,
    val licenseUrl: String = "",
    val licenseName: String = "",
    val rights: String = "",
    val collections: List<String> = emptyList(),
    val restricted: Boolean = false,
    val copyrighted: Boolean = true,
)

data class License(val name: String, val url: String)

/** Allows a download only when every check passes; anything unknown or unclear is refused. */
object LicenseValidator {
    const val ARCHIVE = "archive.org"
    const val COMMONS = "commons.wikimedia.org"
    const val YOUTUBE = "youtube.com"


    /**
     * Anyone can upload to archive.org and tick any license, so the license alone proves little.
     * These collections are looked after by curators or release only free recordings.
     */
    private val TRUSTED_COLLECTIONS = setOf("netlabels", "librivoxaudio")
    private const val STREAM_ONLY = "stream_only"

    private const val HOST = """https?://(?:www\.)?creativecommons\.org"""
    private const val DEED = """(?:/deed(?:\.[a-z_-]+)?|/legalcode)?/?"""
    private fun pattern(path: String) = Regex(HOST + path + DEED, RegexOption.IGNORE_CASE)
    private val CC = pattern("""/licenses/(by|by-sa|by-nd|by-nc|by-nc-sa|by-nc-nd)/(\d\.\d)(?:/[a-z]{2,3})?""")
    private val ZERO = pattern("""/publicdomain/zero/1\.0""")
    private val PUBLIC_DOMAIN = pattern("""/(?:publicdomain/mark/1\.0|licenses/publicdomain)""")

    /** The verified license, or null when the download must not happen. */
    fun verify(facts: LicenseFacts): License? {
        if (facts.restricted) return null
        if (facts.rights.contains("all rights reserved", ignoreCase = true)) return null
        return when (facts.source) {
            ARCHIVE -> {
                val collections = facts.collections.map { it.lowercase() }
                if (STREAM_ONLY in collections || collections.none { it in TRUSTED_COLLECTIONS }) null
                else fromUrl(facts.licenseUrl)
            }
            // Commons accepts only free files. Public domain ones have no license link.
            COMMONS -> when {
                facts.licenseUrl.isNotBlank() -> fromUrl(facts.licenseUrl)
                !facts.copyrighted && facts.licenseName.trim().equals("Public domain", ignoreCase = true) ->
                    License("Public Domain", "")
                else -> null
            }
            YOUTUBE -> null
            else -> null
        }
    }

    private fun fromUrl(raw: String): License? {
        val url = raw.trim()
        CC.matchEntire(url)?.let {
            val (kind, version) = it.destructured
            return License("CC ${kind.uppercase()} $version", url)
        }
        if (ZERO.matches(url)) return License("CC0 1.0", url)
        if (PUBLIC_DOMAIN.matches(url)) return License("Public Domain", url)
        return null
    }
}
