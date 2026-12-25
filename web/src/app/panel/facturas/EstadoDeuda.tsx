'use client';

import { useState, useTransition } from 'react';
import { marcarDeuda } from '../actions';
import type { DebtStatus } from '@/lib/types';

/**
 * Marca una deuda como pagada o la devuelve a pendiente.
 *
 * Es la única escritura de esta pantalla: las facturas se crean escaneando el
 * comprobante desde el teléfono, pero "ya me pagaron" pasa después y casi
 * siempre lejos del momento de la compra.
 */
export default function EstadoDeuda({ id, estado }: { id: string; estado: DebtStatus }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const pagada = estado === 'PAID';

  return (
    <span className="stack" style={{ gap: '0.25rem' }}>
      <button
        className={`btn btn--sm ${pagada ? 'btn--ghost' : ''}`}
        disabled={pendiente}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const r = await marcarDeuda(id, pagada ? 'PENDING' : 'PAID');
            if (!r.ok) setError(r.error);
          });
        }}
      >
        {pendiente ? 'Un momento…' : pagada ? 'Marcar pendiente' : 'Marcar pagada'}
      </button>
      {error && (
        <span className="tiny" role="alert" style={{ color: 'var(--barro)' }}>
          {error}
        </span>
      )}
    </span>
  );
}
