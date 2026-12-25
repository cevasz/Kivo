import { createClient } from '@/lib/supabase/server';
import { formatCents } from '@/lib/format';
import type { Category, Movement, MovementType } from '@/lib/types';
import { ErrorDeCarga } from '../page';
import EditorCategoria from './EditorCategoria';
import BotonBorrar from '@/components/BotonBorrar';
import { borrarCategoria } from '../actions';

export const metadata = { title: 'Categorías — Kivo' };

export default async function CategoriasPage() {
  const supabase = await createClient();

  const [categorias, movimientos] = await Promise.all([
    supabase.from('categories').select('*').eq('deleted', false).order('type').order('name'),
    // Se traen solo las dos columnas necesarias para contar y sumar por
    // categoria: son los movimientos de una sola persona, pero no hay razon
    // para bajar el texto crudo de cada notificacion a esta pantalla.
    supabase
      .from('movements')
      .select('category_id, amount, type')
      .eq('deleted', false)
      .neq('confirmation_state', 'REJECTED')
  ]);

  if (categorias.error) return <ErrorDeCarga mensaje={categorias.error.message} />;

  const cats = (categorias.data ?? []) as Category[];
  const movs = (movimientos.data ?? []) as Pick<Movement, 'category_id' | 'amount' | 'type'>[];

  const uso = new Map<string, { cuantos: number; total: number }>();
  let sinCategoria = 0;
  for (const m of movs) {
    if (!m.category_id) {
      sinCategoria++;
      continue;
    }
    const actual = uso.get(m.category_id) ?? { cuantos: 0, total: 0 };
    uso.set(m.category_id, { cuantos: actual.cuantos + 1, total: actual.total + m.amount });
  }

  const grupos: { titulo: string; tipo: MovementType; filas: Category[] }[] = [
    { titulo: 'Gastos', tipo: 'EXPENSE', filas: cats.filter((c) => c.type === 'EXPENSE') },
    { titulo: 'Ingresos', tipo: 'INCOME', filas: cats.filter((c) => c.type === 'INCOME') }
  ];

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <header className="row row--between wrap" style={{ gap: '1rem' }}>
        <div className="stack" style={{ gap: '0.25rem' }}>
          <p className="eyebrow">{cats.length} categorías</p>
          <h1>Categorías</h1>
        </div>
        <EditorCategoria />
      </header>

      {sinCategoria > 0 && (
        <div className="card card--flat">
          <p className="small" style={{ margin: 0 }}>
            <strong>{sinCategoria}</strong> movimiento(s) sin categoría. Asignárselas desde{' '}
            <a href="/panel/movimientos">Movimientos</a> mejora los presupuestos y el resumen.
          </p>
        </div>
      )}

      {grupos.map((grupo) => (
        <section key={grupo.tipo} className="stack" style={{ gap: '0.75rem' }}>
          <div className="row row--between">
            <h2>{grupo.titulo}</h2>
            <span className="tiny muted">{grupo.filas.length}</span>
          </div>

          {grupo.filas.length === 0 ? (
            <div className="card vacio">
              <p style={{ margin: 0 }}>Todavía no hay categorías de {grupo.titulo.toLowerCase()}.</p>
            </div>
          ) : (
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
              {grupo.filas.map((c) => {
                const datos = uso.get(c.id);
                return (
                  <article key={c.id} className="card stack" style={{ gap: '0.5rem' }}>
                    <div className="row row--between">
                      <h3>{c.name}</h3>
                      <span className={`tag ${c.type === 'INCOME' ? 'tag--ingreso' : 'tag--gasto'}`}>
                        {c.type === 'INCOME' ? 'Ingreso' : 'Gasto'}
                      </span>
                    </div>

                    <p className="small muted" style={{ margin: 0 }}>
                      {datos
                        ? `${datos.cuantos} movimiento(s) · ${formatCents(datos.total)}`
                        : 'Sin movimientos todavía'}
                    </p>

                    <div className="row wrap" style={{ gap: '0.4rem' }}>
                      <span className="tiny muted mono">{c.icon_name}</span>
                      {!c.is_custom && <span className="tag tag--info">De fábrica</span>}
                    </div>

                    <div className="row" style={{ gap: '0.5rem' }}>
                      <EditorCategoria existente={c} compacto />
                      <BotonBorrar
                        accion={borrarCategoria.bind(null, c.id)}
                        confirmacion={`¿Eliminar la categoría "${c.name}"?`}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
