package com.razzmuzz.app.external

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ExternalAudioTest {
    private val by = "http://creativecommons.org/licenses/by-nc-sa/4.0/"
    private fun archive(license: String = by, collections: List<String> = listOf("no-source", "netlabels"), rights: String = "", restricted: Boolean = false) =
        LicenseValidator.verify(LicenseFacts(LicenseValidator.ARCHIVE, license, rights = rights, collections = collections, restricted = restricted))
    private fun commons(url: String = "", name: String = "", copyrighted: Boolean = true) =
        LicenseValidator.verify(LicenseFacts(LicenseValidator.COMMONS, url, name, copyrighted = copyrighted))

    @Test fun acceptsVerifiedLicenses() {
        assertEquals("CC BY-NC-SA 4.0", archive()?.name)
        assertEquals("CC BY-NC-ND 2.5", archive("http://creativecommons.org/licenses/by-nc-nd/2.5/it/")?.name)
        assertEquals("Public Domain", archive("http://creativecommons.org/licenses/publicdomain/", listOf("librivoxaudio"))?.name)
        assertEquals("Public Domain", archive("http://creativecommons.org/publicdomain/mark/1.0/")?.name)
        assertEquals("CC0 1.0", commons("http://creativecommons.org/publicdomain/zero/1.0/deed.en")?.name)
        assertEquals("CC BY-SA 3.0", commons("https://creativecommons.org/licenses/by-sa/3.0")?.name)
        assertEquals("Public Domain", commons(name = "Public domain", copyrighted = false)?.name)
    }

    @Test fun refusesEverythingElse() {
        assertNull(archive(""))
        assertNull(archive("http://example.com/creativecommons.org/licenses/by/4.0/"))
        assertNull(archive("https://creativecommons.org.example.com/licenses/by/4.0/"))
        assertNull(archive("https://creativecommons.org/licenses/by/4.0/ no downloads"))
        assertNull("self-declared upload", archive(collections = listOf("opensource_audio")))
        assertNull("streaming only", archive(collections = listOf("netlabels", "stream_only")))
        assertNull(archive(rights = "All Rights Reserved"))
        assertNull(archive(restricted = true))
        assertNull(commons())
        assertNull("name without the structured flag", commons(name = "Public domain"))
        assertNull(commons(name = "Fair use", copyrighted = false))
        assertNull(LicenseValidator.verify(LicenseFacts("youtube.com", by, collections = listOf("netlabels"))))
    }

    @Test fun acceptsOnlyItemLinks() {
        assertEquals("https://archive.org/details/NS050", SourceUrl.parse(" http://www.archive.org/details/NS050?x=1#y "))
        assertEquals("https://commons.wikimedia.org/wiki/File:A.ogg", SourceUrl.parse("https://commons.m.wikimedia.org/wiki/File:A.ogg"))
        for (bad in listOf(
            "", "file:///data/a.mp3", "https://archive.org/", "https://archive.org/download/a/b.mp3",
            "https://archive.org@evil.com/details/a", "https://archive.org.evil.com/details/a",
            "https://www.youtube.com/watch?v=abc", "https://www.deezer.com/track/1",
        )) assertNull(bad, SourceUrl.parse(bad))
    }
}
