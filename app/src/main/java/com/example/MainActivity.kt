package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.example.data.FirestoreRepository
import com.example.data.GeminiAiRepository
import com.example.data.LocalPrefs
import com.example.data.PreferencesRepository
import com.example.firebase.configureAppCheck
import com.example.ui.HiPhotosApp
import com.example.ui.screens.AuthScreen
import com.example.ui.theme.AppThemePreset
import com.example.ui.theme.HiPhotosTheme
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // Initialize Firebase App Check BEFORE any AI or Firestore calls
        configureAppCheck(this, intent)

        val prefsRepo = PreferencesRepository(applicationContext)
        val firestoreRepo = FirestoreRepository(applicationContext)
        val geminiRepo = GeminiAiRepository()

        setContent {
            val prefs by prefsRepo.prefsFlow.collectAsState(initial = LocalPrefs())
            var currentUid by remember { mutableStateOf(Firebase.auth.currentUser?.uid) }

            DisposableEffect(Unit) {
                val listener = FirebaseAuth.AuthStateListener { auth ->
                    currentUid = auth.currentUser?.uid
                }
                Firebase.auth.addAuthStateListener(listener)
                onDispose { Firebase.auth.removeAuthStateListener(listener) }
            }

            HiPhotosTheme(preset = AppThemePreset.fromKey(prefs.themeKey)) {
                val uid = currentUid
                if (uid == null) {
                    AuthScreen(
                        onAuthSuccess = {
                            currentUid = Firebase.auth.currentUser?.uid
                        }
                    )
                } else {
                    key(uid) {
                        HiPhotosApp(
                            prefs = prefs,
                            prefsRepo = prefsRepo,
                            firestoreRepo = firestoreRepo,
                            geminiRepo = geminiRepo,
                            onSignedOut = {
                                currentUid = null
                            }
                        )
                    }
                }
            }
        }
    }
}
