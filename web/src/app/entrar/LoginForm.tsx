'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type Modo = 'entrar' | 'crear';

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  // `desde` viene de la URL: solo se aceptan rutas internas.
  const desde = params.get('desde') ?? '/panel';
  const destino = /^\/(?![/\\])/.test(desde) ? desde : '/panel';

  const [modo, setModo] = useState<Modo>('entrar');
  const [conGoogle, setConGoogle] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  // El callback de OAuth no puede pintar nada: si Google falla, vuelve aqui con
  // el motivo en la URL y hay que mostrarlo o el usuario ve solo el formulario
  // otra vez, sin explicacion.
  const [error, setError] = useState<string | null>(params.get('error'));
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    setAviso(null);

    const supabase = createClient();

    try {
      if (modo === 'crear') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        // Si el proyecto tiene confirmacion por correo activada, signUp devuelve
        // usuario pero sin sesion: mandar al panel aqui daria un rebote inmediato
        // de vuelta a /entrar sin explicar nada.
        if (!data.session) {
          setAviso('Revisa tu correo para confirmar la cuenta y vuelve a entrar.');
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }

      // refresh() antes de push(): el layout del panel se renderiza en el
      // servidor y necesita ver la cookie de sesion recien escrita.
      router.refresh();
      router.push(destino);
    } catch (e) {
      setError(traducirError(e));
    } finally {
      setCargando(false);
    }
  }

  async function entrarConGoogle() {
    setConGoogle(true);
    setError(null);
    setAviso(null);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          // El intercambio del codigo por sesion ocurre en /auth/callback, en el
          // servidor, que es quien escribe las cookies que lee el panel.
          redirectTo: `${window.location.origin}/auth/callback?desde=${encodeURIComponent(destino)}`,
          queryParams: {
            // Pide el refresh token la primera vez y deja elegir cuenta cuando
            // hay varias sesiones de Google abiertas en el navegador.
            access_type: 'offline',
            prompt: 'select_account'
          }
        }
      });
      if (error) throw error;
      // Si no hubo error, el navegador ya se esta yendo a Google.
    } catch (e) {
      setError(traducirError(e));
      setConGoogle(false);
    }
  }

  return (
    <form className="card stack" onSubmit={enviar}>
      <button
        className="btn btn--google"
        type="button"
        onClick={entrarConGoogle}
        disabled={conGoogle || cargando}
      >
        <GoogleIcono />
        {conGoogle ? 'Abriendo Google…' : 'Continuar con Google'}
      </button>

      <p className="tiny muted" style={{ margin: 0, textAlign: 'center' }}>
        Es la misma cuenta que usas en la app del teléfono.
      </p>

      <div className="separador">
        <span>o con tu correo</span>
      </div>

      <div className="row" role="tablist" style={{ gap: '0.5rem' }}>
        <button
          type="button"
          role="tab"
          aria-selected={modo === 'entrar'}
          className={`btn btn--sm ${modo === 'entrar' ? '' : 'btn--ghost'}`}
          onClick={() => setModo('entrar')}
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={modo === 'crear'}
          className={`btn btn--sm ${modo === 'crear' ? '' : 'btn--ghost'}`}
          onClick={() => setModo('crear')}
        >
          Crear cuenta
        </button>
      </div>

      <div className="field">
        <label htmlFor="email">Correo</label>
        <input
          id="email"
          className="input"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          className="input"
          type="password"
          autoComplete={modo === 'crear' ? 'new-password' : 'current-password'}
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {modo === 'crear' && <span className="tiny muted">Mínimo 8 caracteres.</span>}
      </div>

      {error && (
        <p className="small" role="alert" style={{ color: 'var(--barro)', margin: 0 }}>
          {error}
        </p>
      )}
      {aviso && (
        <p className="small" role="status" style={{ color: 'var(--oliva)', margin: 0 }}>
          {aviso}
        </p>
      )}

      <button className="btn" type="submit" disabled={cargando}>
        {cargando ? 'Un momento…' : modo === 'crear' ? 'Crear cuenta' : 'Entrar'}
      </button>
    </form>
  );
}

// Supabase responde en inglés y con mensajes técnicos; mostrarlos tal cual deja
// al usuario sin saber qué hacer.
function traducirError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/Invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.';
  if (/User already registered/i.test(msg)) return 'Ese correo ya tiene una cuenta. Entra en vez de crearla.';
  if (/Password should be/i.test(msg)) return 'La contraseña es demasiado corta (mínimo 8 caracteres).';
  if (/Email not confirmed/i.test(msg)) return 'Falta confirmar el correo. Revisa tu bandeja de entrada.';
  if (/provider is not enabled/i.test(msg)) {
    return 'El acceso con Google no está habilitado todavía en el servidor. Ver backend/README.md.';
  }
  if (/redirect_uri_mismatch/i.test(msg)) {
    return 'Google rechazó la dirección de retorno. Falta registrarla en Supabase → Authentication → URL Configuration.';
  }
  if (/access_denied|cancel/i.test(msg)) return 'Cancelaste el acceso con Google.';
  if (/Falta NEXT_PUBLIC_SUPABASE/i.test(msg)) return msg;
  return `No se pudo completar: ${msg}`;
}

/**
 * Logo de Google en SVG inline. Va aqui y no como <img> desde un CDN porque el
 * panel no carga recursos remotos (ver next.config.mjs) y porque un boton de
 * login no deberia depender de que un tercero responda.
 */
function GoogleIcono() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.7 1.22 9.2 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.28-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.9-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
