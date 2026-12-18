package com.razzmuzz.app

import android.app.Activity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope

/**
 * Asks Google Play services for a token that may read YouTube. They recognise the app by its package name and
 * signing key, so it holds no client ID or secret, and they hand out a fresh token once the old one has expired.
 */
@CapacitorPlugin(name = "GoogleAuth")
class GoogleAuthPlugin : Plugin() {
    private lateinit var consent: ActivityResultLauncher<IntentSenderRequest>
    private var waiting: PluginCall? = null

    override fun load() {
        consent = bridge.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
            val call = waiting ?: return@registerForActivityResult
            waiting = null
            try {
                finish(call, Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(result.data))
            } catch (e: ApiException) {
                // A missing registration also closes the window, but with its own status.
                if (result.resultCode == Activity.RESULT_CANCELED && !unregistered(e)) call.reject("Cancelled", "CANCELLED")
                else fail(call, e)
            }
        }
    }

    /** Resolves with a token. Shows Google's window only when `interactive`. */
    @PluginMethod
    fun authorize(call: PluginCall) {
        val request = AuthorizationRequest.builder().setRequestedScopes(listOf(Scope(YOUTUBE))).build()
        Identity.getAuthorizationClient(activity).authorize(request)
            .addOnSuccessListener { result ->
                val window = result.pendingIntent
                if (!result.hasResolution() || window == null) finish(call, result)
                else if (call.getBoolean("interactive") != true) call.reject("The user has to sign in", "SIGN_IN_REQUIRED")
                else {
                    waiting?.reject("Replaced by a newer sign-in", "CANCELLED")
                    waiting = call
                    consent.launch(IntentSenderRequest.Builder(window.intentSender).build())
                }
            }
            .addOnFailureListener { fail(call, it) }
    }

    /** Drops a token that Google no longer accepts from the local cache. */
    @PluginMethod
    fun clearToken(call: PluginCall) {
        Identity.getAuthorizationClient(activity)
            .clearToken(ClearTokenRequest.builder().setToken(call.getString("token").orEmpty()).build())
            .addOnSuccessListener { call.resolve() }
            .addOnFailureListener { fail(call, it) }
    }

    private fun finish(call: PluginCall, result: AuthorizationResult) {
        val token = result.accessToken
        if (token == null) call.reject("No token", "FAILED") else call.resolve(JSObject().put("token", token))
    }

    private fun fail(call: PluginCall, error: Exception) {
        call.reject(error.message, if (unregistered(error)) "NOT_REGISTERED" else "FAILED", error)
    }

    /** The consent window reports an unknown package and signing key as an internal error (UNREGISTERED_ON_API_CONSOLE). */
    private fun unregistered(error: Exception) =
        (error as? ApiException)?.statusCode in setOf(CommonStatusCodes.DEVELOPER_ERROR, CommonStatusCodes.INTERNAL_ERROR)

    private companion object {
        const val YOUTUBE = "https://www.googleapis.com/auth/youtube.readonly"
    }
}
