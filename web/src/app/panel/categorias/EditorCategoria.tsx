'use client';

import { useState, useTransition } from 'react';
import { guardarCategoria } from '../actions';
import type { Category, MovementType } from '@/lib/types';

export default function EditorCategoria({
  existente,
  tipoPorDefecto = 'EXPENSE',
  compacto = false
}: {
  existente?: Category;
  tipoPorDefecto?: MovementType;
  compacto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(existente?.name ?? '');
  const [tipo, setTipo] = useState<MovementType>(existente?.type ?? tipoPorDefecto);
  const [icono, setIcono] = useState(existente?.icon_name ?? 'category');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  if (!abierto) {
    return (
      <button className={`btn ${compacto ? 'btn--ghost btn--sm' : ''}`} onClick={() => setAbierto(true)}>
        {existente ? 'Editar' : 'Nueva categoría'}
      </button>
    );
  }

  const id = existente?.id ?? 'nueva';

  return (
    <form
      className="card stack"
      style={{ width: '100%' }}
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const r = await guardarCategoria({
            id: existente?.id,
            name: nombre,
            type: tipo,
            icon_name: icono
          });
          if (r.ok) setAbierto(false);
          else setError(r.error);
        });
      }}
    >
      <div className="field">
        <label htmlFor={`nombre-${id}`}>Nombre</label>
        <input
          id={`nombre-${id}`}
          className="input"
          required
          maxLength={40}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor={`tipo-${id}`}>Tipo</label>
        <select
          id={`tipo-${id}`}
          className="input"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as MovementType)}
          // Cambiarle el tipo a una categoria en uso dejaria gastos colgando de
          // una categoria de ingresos; para eso se crea otra.
          disabled={Boolean(existente)}
        >
          <option value="EXPENSE">Gasto</option>
          <option value="INCOME">Ingreso</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor={`icono-${id}`}>Icono</label>
        <input
          id={`icono-${id}`}
          className="input"
          value={icono}
          maxLength={30}
          onChange={(e) => setIcono(e.target.value)}
        />
        <span className="tiny muted">
          Nombre del icono que usa la app (por ejemplo: restaurant, directions_bus, home).
        </span>
      </div>

      {error && (
        <p className="small" role="alert" style={{ color: 'var(--barro)', margin: 0 }}>
          {error}
        </p>
      )}

      <div className="row" style={{ gap: '0.5rem' }}>
        <button className="btn" type="submit" disabled={pendiente}>
          {pendiente ? 'Guardando…' : 'Guardar'}
        </button>
        <button className="btn btn--ghost" type="button" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
