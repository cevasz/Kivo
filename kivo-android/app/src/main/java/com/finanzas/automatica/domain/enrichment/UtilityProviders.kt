package com.finanzas.automatica.domain.enrichment

import com.finanzas.automatica.domain.parser.NotificationText

internal object UtilityProviders {
    const val WATER = "Agua"
    const val POWER = "Energía eléctrica"
    const val INTERNET = "Internet/Telefonía"

    private val providers = listOf(
        WATER to Regex("""\bveolia\b"""),
        POWER to Regex("""\b(?:ebsa|electrificadora de boyaca|empresa de energia de boyaca)\b"""),
        INTERNET to Regex("""\bcolombia mas\s*tv\b""")
    )

    fun categoryFor(text: String): String? {
        val normalized = NotificationText.normalize(text)
        return providers.firstOrNull { (_, pattern) -> pattern.containsMatchIn(normalized) }?.first
    }
}
