package com.razzmuzz.app.external

import android.content.Context
import com.chaquo.python.PyException
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/** [code] is for the app; [album] lists the recordings when the link leads to several. */
class ResolveException(val code: String, val album: JSONObject? = null, cause: Throwable? = null) : Exception(code, cause)

/** Called from Python by this exact name. */
interface Cancellation {
    fun isCancelled(): Boolean
}

/** Turns a page address into a playable stream, if its license is verified. Blocks, so call it from a worker thread. */
class AudioSourceResolver(private val context: Context) {

    fun resolve(page: String, cancelled: AtomicBoolean): JSONObject {
        try {
            // Starting Python takes a moment, so it waits for the first use.
            synchronized(Python::class.java) {
                if (!Python.isStarted()) Python.start(AndroidPlatform(context))
            }
            val job = Python.getInstance().getModule("external_audio")
                .callAttr("Job", page, object : Cancellation { override fun isCancelled() = cancelled.get() })
            val facts = JSONObject(job.callAttr("describe").toString())
            val license = LicenseValidator.verify(facts.toLicenseFacts()) ?: throw ResolveException("LICENSE_NOT_VERIFIED")
            if (facts.getJSONArray("tracks").length() > 0) throw ResolveException("CHOOSE_TRACK", facts)
            val stream = JSONObject(job.callAttr("stream").toString())
            if (cancelled.get()) throw ResolveException("CANCELLED")
            if (!stream.getString("url").startsWith("https://")) throw ResolveException("NO_AUDIO")
            return stream
                .put("title", facts.getString("title"))
                .put("artist", facts.getString("artist"))
                .put("page", page)
                .put("source", facts.getString("source"))
                .put("license", JSONObject().put("name", license.name).put("url", license.url))
        } catch (e: PyException) {
            throw ResolveException(if (cancelled.get()) "CANCELLED" else codeFor(e.message.orEmpty()), cause = e)
        }
    }

    private fun codeFor(error: String): String = when {
        "Requested format is not available" in error || "No video formats" in error -> "NO_AUDIO"
        "HTTP Error 404" in error || "Unable to extract video info" in error -> "NOT_FOUND"
        "TransportError" in error || "timed out" in error || "Unable to download" in error || "HTTP Error" in error -> "NETWORK"
        else -> "FAILED"
    }

    private fun JSONObject.toLicenseFacts() = LicenseFacts(
        source = getString("source"),
        licenseUrl = optString("licenseUrl"),
        licenseName = optString("licenseName"),
        rights = optString("rights"),
        collections = getJSONArray("collections").let { list -> List(list.length()) { list.getString(it) } },
        restricted = getBoolean("restricted"),
        copyrighted = getBoolean("copyrighted"),
    )
}
