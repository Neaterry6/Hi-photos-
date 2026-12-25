package com.example.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "hi_photos_prefs")

data class LocalPrefs(
    val themeKey: String = "paper",
    val gridDensity: String = "comfort",
    val notificationsEnabled: Boolean = true,
    val savedNovelIds: Set<String> = emptySet()
)

class PreferencesRepository(private val context: Context) {
    private object Keys {
        val THEME_KEY = stringPreferencesKey("theme_key")
        val GRID_DENSITY = stringPreferencesKey("grid_density")
        val NOTIFICATIONS = booleanPreferencesKey("notifications_enabled")
        val SAVED_NOVELS = stringPreferencesKey("saved_novels")
    }

    val prefsFlow: Flow<LocalPrefs> = context.dataStore.data.map { prefs ->
        val rawNovels = prefs[Keys.SAVED_NOVELS].orEmpty()
        LocalPrefs(
            themeKey = prefs[Keys.THEME_KEY] ?: "paper",
            gridDensity = prefs[Keys.GRID_DENSITY] ?: "comfort",
            notificationsEnabled = prefs[Keys.NOTIFICATIONS] ?: true,
            savedNovelIds = rawNovels.split(",").filter { it.isNotBlank() }.toSet()
        )
    }

    suspend fun setTheme(key: String) {
        context.dataStore.edit { it[Keys.THEME_KEY] = key }
    }

    suspend fun setGridDensity(density: String) {
        context.dataStore.edit { it[Keys.GRID_DENSITY] = density }
    }

    suspend fun setNotificationsEnabled(enabled: Boolean) {
        context.dataStore.edit { it[Keys.NOTIFICATIONS] = enabled }
    }

    suspend fun toggleSavedNovel(novelId: String) {
        context.dataStore.edit { prefs ->
            val current = prefs[Keys.SAVED_NOVELS].orEmpty()
                .split(",").filter { it.isNotBlank() }.toMutableSet()
            if (!current.add(novelId)) current.remove(novelId)
            prefs[Keys.SAVED_NOVELS] = current.joinToString(",")
        }
    }
}
