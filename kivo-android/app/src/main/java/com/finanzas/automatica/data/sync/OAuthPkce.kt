package com.finanzas.automatica.data.sync

import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Códigos PKCE para entrar con Google desde la app.
 *
 * Por qué PKCE y no el flujo implícito: la app no puede guardar un secreto de
 * cliente — cualquiera puede abrir el APK y leerlo. PKCE resuelve eso sin
 * secreto: la app inventa un `verifier` al azar, manda solo su hash
 * (`challenge`) al abrir el navegador, y al volver presenta el verifier
 * original. Otra app que interceptara el `code` del deep link no podría
 * canjearlo, porque no tiene el verifier.
 *
 * Por qué el navegador y no el SDK de Google Play Services: ese SDK arrastra
 * varios megas de dependencias y ata la app a los servicios de Google; el
 * proyecto evita dependencias que no se ganen su peso (ver CLAUDE.md). Con el
 * navegador del sistema el usuario además ve la barra de direcciones y puede
 * comprobar que está en accounts.google.com de verdad.
 */
object OAuthPkce {

    /** Esquema propio de vuelta a la app. Debe estar registrado en Supabase. */
    const val REDIRECT_URI = "kivo://auth-callback"

    private val random = SecureRandom()

    /**
     * Verifier: 64 bytes al azar en base64url. La especificación (RFC 7636)
     * pide entre 43 y 128 caracteres.
     */
    fun nuevoVerifier(): String {
        val bytes = ByteArray(64)
        random.nextBytes(bytes)
        return codificar(bytes)
    }

    /** Challenge = SHA-256 del verifier, en base64url. Método `s256`. */
    fun challengeDe(verifier: String): String {
        val hash = MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
        return codificar(hash)
    }

    // base64url sin relleno: el valor viaja en una URL y '+', '/' y '=' habría
    // que escaparlos.
    private fun codificar(bytes: ByteArray): String =
        Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
}
