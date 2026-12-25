package com.example.firebase

import com.google.firebase.auth.FirebaseUser

/**
 * UI-level helper for displaying admin moderation entry points.
 * All authoritative access control is enforced server-side in firestore.rules
 * via request.auth.token.email_verified and request.auth.token.email.
 */
object AdminAccess {
    const val ADMIN_EMAIL = "akewusholaabdulbakri101@gmail.com"

    fun isVerifiedAdmin(user: FirebaseUser?): Boolean {
        return user != null &&
            user.isEmailVerified &&
            user.email.equals(ADMIN_EMAIL, ignoreCase = true)
    }
}
