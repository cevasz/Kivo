'use client';

import { useState, useTransition } from 'react';
import { guardarNombre } from '../actions';

export default function NombreVisible({ inicial }: { inicial: string }) {
  const [nombre, setNombre] = useState(inicial);
  const [guardado, setGuardado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  return (
    <form
      className="stack"
      style={{ gap: '0.5rem' }}
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setGuardado(false);
        startTransition(async () => {
          const r = await guardarNombre(nombre);
          if (r.ok) setGuardado(true);
          else setError(r.error);
        });
      }}
    >
      <div className="field">
        <label htmlFor="display-name">Cómo te llamamos</label>
        <input
          id="display-name"
          className="input"
          maxLength={60}
          value={nombre}
          placeholder="Tu nombre"
          onChange={(e) => {
            setNombre(e.target.value);
            setGuardado(false);
          }}
        />
      </div>

      <div className="row" style={{ gap: '0.6rem', alignItems: 'center' }}>
        <button className="btn btn--sm" type="submit" disabled={pendiente}>
          {pendiente ? 'Guardando…' : 'Guardar'}
        </button>
        {guardado && <span className="tiny muted">Guardado.</span>}
        {error && (
          <span className="tiny" role="alert" style={{ color: 'var(--barro)' }}>
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
