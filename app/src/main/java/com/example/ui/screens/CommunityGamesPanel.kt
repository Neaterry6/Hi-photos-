package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Brush
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.Coffee
import androidx.compose.material.icons.outlined.ColorLens
import androidx.compose.material.icons.outlined.Landscape
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

@Composable
fun CommunityGamesPanel() {
    var selectedGame by remember { mutableIntStateOf(0) }
    val games = listOf("Memory Match", "RPS Duel", "Word Scramble")

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text(
                text = "Solo mini-games while hanging out in the lounge",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                games.forEachIndexed { idx, name ->
                    FilterChip(
                        selected = selectedGame == idx,
                        onClick = { selectedGame = idx },
                        label = { Text(name) },
                        shape = CircleShape,
                        modifier = Modifier.testTag("game_tab_$idx")
                    )
                }
            }
        }
        item {
            when (selectedGame) {
                0 -> MemoryMatchGame()
                1 -> RockPaperScissorsGame()
                else -> WordScrambleGame()
            }
        }
    }
}

private data class MemoryCard(
    val id: Int,
    val pairId: Int,
    val icon: ImageVector,
    val label: String,
    val isFaceUp: Boolean = false,
    val isMatched: Boolean = false
)

private fun newMemoryDeck(): List<MemoryCard> {
    val items = listOf(
        Icons.Outlined.CameraAlt to "Cam",
        Icons.Outlined.ColorLens to "Color",
        Icons.Outlined.Landscape to "Peak",
        Icons.Outlined.Coffee to "Cafe",
        Icons.Outlined.Brush to "Brush",
        Icons.Outlined.WbSunny to "Sun"
    )
    return items.flatMapIndexed { pairIdx, (icon, label) ->
        listOf(
            MemoryCard(pairIdx * 2, pairIdx, icon, label),
            MemoryCard(pairIdx * 2 + 1, pairIdx, icon, label)
        )
    }.shuffled()
}

@Composable
private fun MemoryMatchGame() {
    var deck by remember { mutableStateOf(newMemoryDeck()) }
    var flippedIndices by remember { mutableStateOf<List<Int>>(emptyList()) }
    var moves by remember { mutableIntStateOf(0) }
    var checking by remember { mutableStateOf(false) }

    val allMatched = deck.all { it.isMatched }

    LaunchedEffect(flippedIndices) {
        if (flippedIndices.size == 2) {
            checking = true
            delay(650)
            val first = flippedIndices[0]
            val second = flippedIndices[1]
            val matched = deck[first].pairId == deck[second].pairId
            deck = deck.mapIndexed { idx, card ->
                if (idx == first || idx == second) {
                    if (matched) card.copy(isMatched = true, isFaceUp = true)
                    else card.copy(isFaceUp = false)
                } else card
            }
            flippedIndices = emptyList()
            checking = false
        }
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Memory Match", style = MaterialTheme.typography.titleLarge)
                    Text(
                        if (allMatched) "Completed in $moves moves!" else "Moves: $moves",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (allMatched) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                OutlinedButton(
                    onClick = {
                        deck = newMemoryDeck()
                        flippedIndices = emptyList()
                        moves = 0
                        checking = false
                    },
                    modifier = Modifier.testTag("memory_reset_button")
                ) {
                    Icon(Icons.Outlined.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                    Text(" Reset")
                }
            }

            deck.chunked(3).forEachIndexed { rIdx, rowCards ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    rowCards.forEachIndexed { cIdx, card ->
                        val flatIdx = rIdx * 3 + cIdx
                        val revealed = card.isFaceUp || card.isMatched
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .aspectRatio(1.1f)
                                .clip(RoundedCornerShape(14.dp))
                                .clickable(enabled = !checking && !revealed) {
                                    deck = deck.mapIndexed { idx, c ->
                                        if (idx == flatIdx) c.copy(isFaceUp = true) else c
                                    }
                                    val updated = flippedIndices + flatIdx
                                    flippedIndices = updated
                                    if (updated.size == 2) moves += 1
                                }
                                .testTag("memory_card_$flatIdx"),
                            shape = RoundedCornerShape(14.dp),
                            color = when {
                                card.isMatched -> MaterialTheme.colorScheme.primaryContainer
                                revealed -> MaterialTheme.colorScheme.secondaryContainer
                                else -> MaterialTheme.colorScheme.surfaceVariant
                            },
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                if (revealed) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Icon(
                                            imageVector = card.icon,
                                            contentDescription = card.label,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(26.dp)
                                        )
                                        Text(card.label, style = MaterialTheme.typography.labelSmall)
                                    }
                                } else {
                                    Icon(
                                        imageVector = Icons.Outlined.AutoAwesome,
                                        contentDescription = "Hidden card",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f),
                                        modifier = Modifier.size(22.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RockPaperScissorsGame() {
    val options = listOf("Rock", "Paper", "Scissors")
    var wins by remember { mutableIntStateOf(0) }
    var losses by remember { mutableIntStateOf(0) }
    var ties by remember { mutableIntStateOf(0) }
    var lastResult by remember { mutableStateOf("Pick your move to challenge the studio bot.") }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Rock · Paper · Scissors", style = MaterialTheme.typography.titleLarge)
            Text(
                text = "Wins $wins · Ties $ties · Losses $losses",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary
            )
            Text(
                text = lastResult,
                style = MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.Center
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                options.forEach { move ->
                    Button(
                        onClick = {
                            val bot = options.random()
                            lastResult = when {
                                move == bot -> {
                                    ties += 1
                                    "You chose $move · Bot chose $bot — Draw!"
                                }
                                (move == "Rock" && bot == "Scissors") ||
                                    (move == "Paper" && bot == "Rock") ||
                                    (move == "Scissors" && bot == "Paper") -> {
                                    wins += 1
                                    "You chose $move · Bot chose $bot — You win!"
                                }
                                else -> {
                                    losses += 1
                                    "You chose $move · Bot chose $bot — Bot wins."
                                }
                            }
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("rps_${move.lowercase()}_button")
                    ) {
                        Text(move)
                    }
                }
            }
        }
    }
}

@Composable
private fun WordScrambleGame() {
    val words = remember {
        listOf(
            "PALETTE" to "A curated set of matching colors",
            "JAPANDI" to "Japanese + Scandinavian design fusion",
            "BOKEH" to "Soft out-of-focus background blur",
            "LINEN" to "Breezy natural woven fabric",
            "STUDIO" to "Creative workspace for art and photos",
            "CERAMIC" to "Fired clay used for minimalist tableware"
        )
    }
    var index by remember { mutableIntStateOf(0) }
    val (target, hint) = words[index]
    val scrambled = remember(index) {
        var s = target.toList().shuffled().joinToString("")
        if (s == target) s = target.reversed()
        s
    }
    var guess by remember { mutableStateOf("") }
    var feedback by remember { mutableStateOf<String?>(null) }
    var score by remember { mutableIntStateOf(0) }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Design Word Scramble", style = MaterialTheme.typography.titleLarge)
            Text("Score: $score", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Text(
                    text = scrambled.toCharArray().joinToString(" "),
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp)
                )
            }
            Text(
                text = "Hint: $hint",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            OutlinedTextField(
                value = guess,
                onValueChange = { guess = it.uppercase().take(16) },
                label = { Text("Your guess") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("scramble_guess_input")
            )
            if (feedback != null) {
                Text(
                    text = feedback!!,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.primary
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        index = (index + 1) % words.size
                        guess = ""
                        feedback = null
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("scramble_skip_button")
                ) {
                    Text("Next Word")
                }
                Button(
                    onClick = {
                        if (guess.trim().equals(target, ignoreCase = true)) {
                            score += 1
                            feedback = "Spot on! The word is $target."
                        } else {
                            feedback = "Not quite — try again or tap Next Word."
                        }
                    },
                    enabled = guess.isNotBlank(),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("scramble_submit_button")
                ) {
                    Text("Check")
                }
            }
        }
    }
}
