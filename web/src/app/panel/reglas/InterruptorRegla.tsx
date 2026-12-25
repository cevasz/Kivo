'use client';

import { useState, useTransition } from 'react';
import { alternarRegla } from '../actions';

/**
 * Activa o desactiva una regla sin borrarla. Desactivar en vez de borrar
 * importa: una regla que clasificó mal se puede apagar y volver a encender
 * después de corregir el patrón, sin perder el historial de qué se intentó.
 */
export default function InterruptorRegla({ id, activa }: { id: string; activa: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  return (
    <span className="stack" style={{ gap: '0.25rem' }}>
      <button
        className="btn btn--ghost btn--sm"
        disabled={pendiente}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const r = await alternarRegla(id, !activa);
            if (!r.ok) setError(r.error);
          });
        }}
      >
        {pendiente ? 'Un momento…' : activa ? 'Desactivar' : 'Activar'}
      </button>
      {error && (
        <span className="tiny" role="alert" style={{ color: 'var(--barro)' }}>
          {error}
        </span>
      )}
    </span>
  );
}
