import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Vuelta de Google (y de cualquier otro proveedor OAuth).
 *
 * Supabase manda aquí con un `code` de un solo uso; canjearlo por la sesión
 * tiene que pasar en el SERVIDOR, porque es quien escribe las cookies que luego
 * lee el middleware y el render de /panel. Hacerlo en el navegador dejaría la
 * sesión solo en memoria y el primer render del panel volvería a /entrar.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const destino = searchParams.get('desde') ?? '/panel';

  // Google devuelve el error en la URL cuando el usuario cancela o el proveedor
  // no está bien configurado. Sin esto, la pantalla quedaría en blanco.
  const error = searchParams.get('error_description') ?? searchParams.get('error');
  if (error) {
    return NextResponse.redirect(`${origin}/entrar?error=${encodeURIComponent(error)}`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/entrar?error=${encodeURIComponent('Falta el código de autorización.')}`);
  }

  const supabase = await createClient();
  const { error: fallo } = await supabase.auth.exchangeCodeForSession(code);

  if (fallo) {
    return NextResponse.redirect(`${origin}/entrar?error=${encodeURIComponent(fallo.message)}`);
  }

  // `destino` viene de la URL: solo se aceptan rutas internas para que nadie
  // pueda usar este callback como redirección abierta hacia otro sitio.
  const seguro = destino.startsWith('/') && !destino.startsWith('//') ? destino : '/panel';
  return NextResponse.redirect(`${origin}${seguro}`);
}
