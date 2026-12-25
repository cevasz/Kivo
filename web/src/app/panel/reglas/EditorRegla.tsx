'use client';

import { useState, useTransition } from 'react';
import { guardarRegla } from '../actions';
import { BANK_ENTITIES, BANK_LABELS, type Category, type ClassificationRule } from '@/lib/types';

export default function EditorRegla({
  categorias,
  existente,
  compacto = false
}: {
  categorias: Category[];
  existente?: ClassificationRule;
  compacto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [patron, setPatron] = useState(existente?.pattern ?? '');
  const [banco, setBanco] = useState(existente?.bank_entity ?? 'NEQUI');
  const [categoria, setCategoria] = useState(existente?.category_id ?? categorias[0]?.id ?? '');
  const [prioridad, setPrioridad] = useState(String(existente?.priority ?? 0));
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  if (!abierto) {
    return (
      <button className={`btn ${compacto ? 'btn--ghost btn--sm' : ''}`} onClick={() => setAbierto(true)}>
        {existente ? 'Editar' : 'Nueva regla'}
      </button>
    );
  }

  const id = existente?.id ?? 'nueva';
  // Se avisa mientras se escribe: la app usa el patron como expresion regular y
  // uno invalido solo fallaria alla, dentro de la captura, sin explicacion.
  const patronValido = (() => {
    try {
      new RegExp(patron);
      return true;
    } catch {
      return false;
    }
  })();

  return (
    <form
      className="card stack"
      style={{ width: '100%' }}
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const r = await guardarRegla({
            id: existente?.id,
            pattern: patron,
            bank_entity: banco,
            category_id: categoria,
            priority: Number(prioridad) || 0,
            is_active: existente?.is_active ?? true
          });
          if (r.ok) setAbierto(false);
          else setError(r.error);
        });
      }}
    >
      <div className="field">
        <label htmlFor={`patron-${id}`}>Patrón</label>
        <input
          id={`patron-${id}`}
          className="input mono"
          required
          value={patron}
          onChange={(e) => setPatron(e.target.value)}
          placeholder=".*RAPPI.*"
        />
        <span className="tiny muted">
          Expresión regular contra el texto de la notificación. Debe coincidir con el texto
          completo, por eso normalmente lleva <code>.*</code> a los lados.
        </span>
        {!patronValido && patron.length > 0 && (
          <span className="tiny" style={{ color: 'var(--barro)' }}>
            No es una expresión regular válida.
          </span>
        )}
      </div>

      <div className="field">
        <label htmlFor={`banco-${id}`}>Banco</label>
        <select
          id={`banco-${id}`}
          className="input"
          value={banco}
          onChange={(e) => setBanco(e.target.value)}
        >
          {BANK_ENTITIES.map((b) => (
            <option key={b} value={b}>
              {BANK_LABELS[b] ?? b}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`cat-${id}`}>Categoría a asignar</label>
        <select
          id={`cat-${id}`}
          className="input"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
        >
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.type === 'INCOME' ? 'ingreso' : 'gasto'})
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`prio-${id}`}>Prioridad</label>
        <input
          id={`prio-${id}`}
          className="input"
          type="number"
          min="0"
          max="100"
          value={prioridad}
          onChange={(e) => setPrioridad(e.target.value)}
        />
        <span className="tiny muted">Si dos reglas coinciden, gana la de número más alto.</span>
      </div>

      {error && (
        <p className="small" role="alert" style={{ color: 'var(--barro)', margin: 0 }}>
          {error}
        </p>
      )}

      <div className="row" style={{ gap: '0.5rem' }}>
        <button className="btn" type="submit" disabled={pendiente || !patronValido || !categoria}>
          {pendiente ? 'Guardando…' : 'Guardar'}
        </button>
        <button className="btn btn--ghost" type="button" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
