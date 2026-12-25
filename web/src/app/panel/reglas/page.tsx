import { createClient } from '@/lib/supabase/server';
import { BANK_LABELS, type Category, type ClassificationRule } from '@/lib/types';
import { ErrorDeCarga } from '../page';
import EditorRegla from './EditorRegla';
import InterruptorRegla from './InterruptorRegla';
import BotonBorrar from '@/components/BotonBorrar';
import { borrarRegla } from '../actions';

export const metadata = { title: 'Reglas — Kivo' };

export default async function ReglasPage() {
  const supabase = await createClient();

  const [reglas, categorias] = await Promise.all([
    supabase
      .from('classification_rules')
      .select('*')
      .eq('deleted', false)
      .order('bank_entity')
      .order('priority', { ascending: false }),
    supabase.from('categories').select('*').eq('deleted', false).order('name')
  ]);

  if (reglas.error) return <ErrorDeCarga mensaje={reglas.error.message} />;

  const filas = (reglas.data ?? []) as ClassificationRule[];
  const cats = (categorias.data ?? []) as Category[];
  const catPorId = new Map(cats.map((c) => [c.id, c]));

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <header className="row row--between wrap" style={{ gap: '1rem' }}>
        <div className="stack" style={{ gap: '0.25rem' }}>
          <p className="eyebrow">{filas.filter((r) => r.is_active).length} activas</p>
          <h1>Reglas de clasificación</h1>
        </div>
        <EditorRegla categorias={cats} />
      </header>

      <div className="card card--flat">
        <p className="small" style={{ margin: 0 }}>
          Cada regla dice: <em>si la notificación de este banco coincide con este patrón,
          ponle esta categoría</em>. Se aplican en el teléfono cuando llega la notificación,
          así que lo que edites aquí empieza a funcionar en la siguiente sincronización.
        </p>
      </div>

      {filas.length === 0 ? (
        <div className="card vacio">
          <p style={{ margin: 0 }}>
            Todavía no hay reglas. Sin ellas, Kivo clasifica por agenda y por nombre de
            categoría; una regla sirve para los casos que esos dos no atrapan.
          </p>
        </div>
      ) : (
        <div className="stack" style={{ gap: '0.75rem' }}>
          {filas.map((r) => (
            <article
              key={r.id}
              className="card stack"
              style={{ gap: '0.6rem', opacity: r.is_active ? 1 : 0.6 }}
            >
              <div className="row row--between wrap" style={{ gap: '0.5rem' }}>
                <code className="mono" style={{ wordBreak: 'break-all' }}>
                  {r.pattern}
                </code>
                <span className={`tag ${r.is_active ? 'tag--info' : 'tag--aviso'}`}>
                  {r.is_active ? 'Activa' : 'Desactivada'}
                </span>
              </div>

              <div className="row wrap small muted" style={{ gap: '0.75rem' }}>
                <span>{BANK_LABELS[r.bank_entity] ?? r.bank_entity}</span>
                <span>→ {catPorId.get(r.category_id)?.name ?? 'Categoría eliminada'}</span>
                <span>Prioridad {r.priority}</span>
              </div>

              <div className="row wrap" style={{ gap: '0.5rem' }}>
                <EditorRegla categorias={cats} existente={r} compacto />
                <InterruptorRegla id={r.id} activa={r.is_active} />
                <BotonBorrar
                  accion={borrarRegla.bind(null, r.id)}
                  confirmacion="¿Eliminar esta regla?"
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
