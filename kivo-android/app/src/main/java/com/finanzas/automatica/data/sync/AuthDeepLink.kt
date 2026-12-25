package com.finanzas.automatica.data.sync

import android.net.Uri
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * Buzón para lo que devuelve el navegador al terminar de entrar con Google.
 *
 * La vuelta llega como un Intent a `MainActivity` (deep link `kivo://auth-callback`),
 * pero quien tiene que actuar es el `SessionViewModel`, que vive dentro de la
 * navegación de Compose. Pasar el Intent de una a otro directamente obligaría a
 * la Activity a conocer el ViewModel y a mantener una referencia viva a la UI;
 * este buzón los deja hablar sin acoplarse.
 *
 * Es un `object` (uno solo por proceso) a propósito: entre salir al navegador y
 * volver, el sistema pudo haber recreado la Activity entera, así que el estado
 * no puede vivir en ella.
 */
object AuthDeepLink {

    /** Qué trajo el navegador: un código para canjear, o un error que mostrar. */
    sealed interface Resultado {
        data class Codigo(val code: String) : Resultado
        data class Error(val mensaje: String) : Resultado
    }

    private val _resultado = MutableStateFlow<Resultado?>(null)
    val resultado: StateFlow<Resultado?> = _resultado

    /** `true` si el Intent era nuestro deep link (y por tanto ya se atendió). */
    fun publicar(uri: Uri?): Boolean {
        if (uri == null) return false
        if (!uri.toString().startsWith(OAuthPkce.REDIRECT_URI)) return false

        val code = uri.getQueryParameter("code")
        val error = uri.getQueryParameter("error_description")
            ?: uri.getQueryParameter("error")

        _resultado.value = when {
            !code.isNullOrBlank() -> Resultado.Codigo(code)
            !error.isNullOrBlank() -> Resultado.Error(traducir(error))
            // Sin código y sin error no hay nada que hacer, pero el deep link
            // era nuestro: se consume igual para no dejarlo dando vueltas.
            else -> Resultado.Error("Google no devolvió ningún código de acceso.")
        }
        return true
    }

    /** Se llama cuando el resultado ya se procesó, para que no se repita. */
    fun consumir() {
        _resultado.value = null
    }

    private fun traducir(error: String): String = when {
        error.contains("access_denied", true) -> "Cancelaste el acceso con Google."
        error.contains("provider is not enabled", true) ->
            "El acceso con Google no está habilitado en el servidor todavía."
        error.contains("redirect", true) ->
            "Google rechazó la dirección de retorno. Falta registrar ${OAuthPkce.REDIRECT_URI} en Supabase."
        else -> error
    }
}
