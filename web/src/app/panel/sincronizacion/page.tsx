import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/format';
import { ErrorDeCarga } from '../page';

export const metadata = { title: 'Sincronización — Kivo' };

// Cada tabla que viaja entre el telefono y la nube. El orden es el mismo que usa
// kivo_push_changes (0002_kivo_sync_api.sql): primero las que otras referencian.
const TABLAS = [
  ['categories', 'Categorías', 'Las de fábrica las siembra la app; las tuyas se crean en cualquiera de los dos lados.'],
  ['agenda_entries', 'Agenda', 'Quién es cada número o comercio que aparece en tus movimientos.'],
  ['movements', 'Movimientos', 'El historial. Solo el teléfono los captura; aquí se corrigen.'],
  ['budgets', 'Presupuestos', 'Límite por categoría y mes.'],
  ['savings_goals', 'Metas', 'Cuánto llevas ahorrado para cada meta.'],
  ['classification_rules', 'Reglas', 'Se aplican en el teléfono al llegar la notificación.'],
  ['invoices', 'Facturas', 'Se crean escaneando el comprobante. La foto no se sube.'],
  ['invoice_items', 'Productos de factura', 'Incluye las deudas de cada producto.']
] as const;

export default async function SincronizacionPage() {
  const supabase = await createClient();

  const resultados = await Promise.all(
    TABLAS.map(async ([tabla]) => {
      const [activas, borradas, ultima] = await Promise.all([
        supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('deleted', false),
        supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('deleted', true),
        supabase
          .from(tabla)
          .select('synced_at')
          .order('synced_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      ]);
      return {
        tabla,
        activas: activas.count ?? 0,
        borradas: borradas.count ?? 0,
        ultima: (ultima.data?.synced_at as string | undefined) ?? null,
        error: activas.error?.message ?? null
      };
    })
  );

  const errorGrave = resultados.find((r) => r.error);
  if (errorGrave?.error) return <ErrorDeCarga mensaje={errorGrave.error} />;

  const pendientes = await supabase
    .from('movements')
    .select('id', { count: 'exact', head: true })
    .eq('deleted', false)
    .eq('confirmation_state', 'PENDING');

  // La sincronizacion mas reciente de cualquier tabla: es lo que responde
  // "¿el telefono ya subio lo de hoy?".
  const ultimaGlobal = resultados
    .map((r) => r.ultima)
    .filter((x): x is string => Boolean(x))
    .sort()
    .at(-1);

  const totalFilas = resultados.reduce((suma, r) => suma + r.activas, 0);
  const nuncaSincronizado = !ultimaGlobal;

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <header className="stack" style={{ gap: '0.25rem' }}>
        <p className="eyebrow">
          {nuncaSincronizado ? 'Sin datos todavía' : `Última vez: ${formatDate(ultimaGlobal)}`}
        </p>
        <h1>Sincronización</h1>
      </header>

      {nuncaSincronizado ? (
        <section className="card stack">
          <h2>Todavía no ha llegado nada del teléfono</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Tu cuenta está creada pero vacía. En la app: menú → <strong>Cuenta y
            sincronización</strong> → entrar con la misma cuenta → <strong>Sincronizar</strong>.
            Kivo funciona igual sin esto; la nube solo sirve para ver el historial en pantalla
            grande y no perderlo si se pierde el teléfono.
          </p>
        </section>
      ) : (
        <section className="card stack">
          <div className="row row--between wrap" style={{ gap: '1rem' }}>
            <div className="stack" style={{ gap: '0.1rem' }}>
              <strong className="numero" style={{ fontSize: '1.6rem' }}>
                {totalFilas}
              </strong>
              <span className="tiny muted">registros sincronizados</span>
            </div>
            <div className="stack" style={{ gap: '0.1rem' }}>
              <strong className="numero" style={{ fontSize: '1.6rem' }}>
                {pendientes.count ?? 0}
              </strong>
              <span className="tiny muted">movimientos por confirmar</span>
            </div>
          </div>
          {(pendientes.count ?? 0) > 0 && (
            <p className="small" style={{ margin: 0 }}>
              Los pendientes son movimientos que Kivo capturó pero no pudo clasificar con
              confianza. <a href="/panel/movimientos?estado=PENDING">Revisarlos ahora</a>.
            </p>
          )}
        </section>
      )}

      <section className="stack" style={{ gap: '0.75rem' }}>
        <h2>Qué hay en la nube</h2>
        <div className="tabla-scroll">
          <table className="tabla">
            <thead>
              <tr>
                <th>Tabla</th>
                <th>Registros</th>
                <th>Borrados</th>
                <th>Última subida</th>
              </tr>
            </thead>
            <tbody>
              {resultados.map((r, i) => (
                <tr key={r.tabla}>
                  <td>
                    <div className="stack" style={{ gap: '0.1rem' }}>
                      <strong>{TABLAS[i][1]}</strong>
                      <span className="tiny muted">{TABLAS[i][2]}</span>
                    </div>
                  </td>
                  <td className="numero">{r.activas}</td>
                  <td className="numero muted">{r.borradas}</td>
                  <td className="tiny">{r.ultima ? formatDate(r.ultima) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card stack">
        <h2>Cómo funciona</h2>
        <ul className="small stack" style={{ gap: '0.5rem', margin: 0, paddingLeft: '1.1rem' }}>
          <li>
            <strong>Local primero.</strong> La captura y la edición viven en el teléfono. Sin
            cuenta y sin red la app funciona entera; esto es una réplica, no la fuente.
          </li>
          <li>
            <strong>Primero baja, después sube.</strong> Un teléfono nuevo que entra a una
            cuenta con datos reconcilia lo que ya existe en vez de chocar contra los índices
            únicos del servidor.
          </li>
          <li>
            <strong>Gana la escritura más reciente</strong> (<code>updated_at</code>). En la
            práctica no compiten: el teléfono captura, el panel corrige.
          </li>
          <li>
            <strong>Los borrados son lógicos</strong> (<code>deleted = true</code>) más una
            lápida local. Un borrado físico sin lápida reaparecería en la siguiente bajada, por
            eso la columna "Borrados" no está en cero.
          </li>
          <li>
            <strong>No se sube todo.</strong> Las fotos de comprobantes se quedan en el
            teléfono, y el texto crudo de la notificación solo viaja si dejas ese interruptor
            encendido en la app.
          </li>
          <li>
            <strong>Nadie más ve tus filas.</strong> El aislamiento lo hace Row Level Security
            en Postgres, no el código de esta página: sin tu sesión, ninguna política devuelve
            una sola fila.
          </li>
        </ul>
      </section>
    </div>
  );
}
