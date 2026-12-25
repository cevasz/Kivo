'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/**
 * Vincula o desvincula la cuenta de Google de una cuenta que ya existe.
 *
 * Vincular no es lo mismo que entrar con Google: aquí la cuenta ya está creada
 * (con correo y contraseña, normalmente desde el teléfono) y se le añade Google
 * como segunda forma de entrar, conservando el mismo `user.id` — que es lo que
 * mantiene unidos los movimientos ya sincronizados. Entrar con Google sobre un
 * correo distinto crearía otro usuario y otro historial vacío.
 */
export default function VincularGoogle({
  vinculada,
  puedeDesvincular
}: {
  vinculada: boolean;
  puedeDesvincular: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  async function vincular() {
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback?desde=/panel/cuenta` }
      });
      if (error) throw error;
    } catch (e) {
      setError(traducir(e));
    }
  }

  function desvincular() {
    if (!confirm('¿Quitar Google de esta cuenta? Seguirás entrando con tu correo y contraseña.')) {
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.auth.getUserIdentities();
        if (error) throw error;

        const google = data.identities.find((i) => i.provider === 'google');
        if (!google) throw new Error('No hay ninguna identidad de Google vinculada.');

        const { error: fallo } = await supabase.auth.unlinkIdentity(google);
        if (fallo) throw fallo;

        router.refresh();
      } catch (e) {
        setError(traducir(e));
      }
    });
  }

  return (
    <div className="stack" style={{ gap: '0.5rem' }}>
      <div className="row wrap" style={{ gap: '0.6rem' }}>
        {vinculada ? (
          <>
            <span className="tag tag--ingreso">Google vinculado</span>
            {puedeDesvincular && (
              <button className="btn btn--ghost btn--sm" onClick={desvincular} disabled={pendiente}>
                {pendiente ? 'Quitando…' : 'Quitar Google'}
              </button>
            )}
          </>
        ) : (
          <button className="btn" onClick={vincular}>
            Vincular mi cuenta de Google
          </button>
        )}
      </div>

      {vinculada && !puedeDesvincular && (
        <span className="tiny muted">
          Es tu única forma de entrar, así que no se puede quitar. Ponle contraseña al correo
          primero si quieres desvincularla.
        </span>
      )}

      {error && (
        <span className="small" role="alert" style={{ color: 'var(--barro)' }}>
          {error}
        </span>
      )}
    </div>
  );
}

function traducir(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/manual linking is disabled/i.test(msg)) {
    return 'Falta habilitar la vinculación manual en Supabase → Authentication → Providers. Ver backend/README.md.';
  }
  if (/identity is already linked/i.test(msg)) {
    return 'Esa cuenta de Google ya está vinculada a otro usuario de Kivo.';
  }
  if (/single identity/i.test(msg)) {
    return 'No puedes quitar tu única forma de entrar.';
  }
  return `No se pudo completar: ${msg}`;
}
