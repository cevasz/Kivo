import { createClient } from '@/lib/supabase/server';
import { formatCents, formatDate } from '@/lib/format';
import type { Invoice, InvoiceItem } from '@/lib/types';
import { ErrorDeCarga } from '../page';
import EstadoDeuda from './EstadoDeuda';
import BotonBorrar from '@/components/BotonBorrar';
import { borrarFactura } from '../actions';

export const metadata = { title: 'Facturas — Kivo' };

export default async function FacturasPage() {
  const supabase = await createClient();

  const [facturas, items] = await Promise.all([
    supabase.from('invoices').select('*').eq('deleted', false).order('date', { ascending: false }),
    supabase.from('invoice_items').select('*').eq('deleted', false)
  ]);

  if (facturas.error) return <ErrorDeCarga mensaje={facturas.error.message} />;

  const filas = (facturas.data ?? []) as Invoice[];
  const productos = (items.data ?? []) as InvoiceItem[];

  const porFactura = new Map<string, InvoiceItem[]>();
  for (const item of productos) {
    const lista = porFactura.get(item.invoice_id) ?? [];
    lista.push(item);
    porFactura.set(item.invoice_id, lista);
  }

  // Las deudas pendientes son plata que el usuario puso y todavía no le
  // devuelven: es lo primero que se viene a mirar a esta pantalla, así que va
  // resumido arriba en vez de escondido dentro de cada factura.
  const deudasPendientes = productos.filter((i) => i.is_debt && i.debt_status === 'PENDING');
  const totalPendiente = deudasPendientes.reduce((suma, i) => suma + i.total_price, 0);

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <header className="stack" style={{ gap: '0.25rem' }}>
        <p className="eyebrow">{filas.length} facturas</p>
        <h1>Facturas y deudas</h1>
      </header>

      {deudasPendientes.length > 0 && (
        <section className="card stack">
          <div className="row row--between">
            <h2>Te deben</h2>
            <strong className="numero">{formatCents(totalPendiente)}</strong>
          </div>
          <div className="stack" style={{ gap: '0.5rem' }}>
            {deudasPendientes.map((deuda) => (
              <div key={deuda.id} className="row row--between wrap" style={{ gap: '0.5rem' }}>
                <div className="stack" style={{ gap: '0.1rem' }}>
                  <strong>{deuda.debtor_name ?? 'Sin nombre'}</strong>
                  <span className="tiny muted">
                    {deuda.product_name} · {formatCents(deuda.total_price)}
                  </span>
                </div>
                <EstadoDeuda id={deuda.id} estado={deuda.debt_status} />
              </div>
            ))}
          </div>
        </section>
      )}

      {filas.length === 0 ? (
        <div className="card vacio">
          <p style={{ margin: 0 }}>
            Aún no hay facturas. Se crean escaneando el comprobante desde la app; aquí se
            revisan y se marcan las deudas cuando te pagan.
          </p>
        </div>
      ) : (
        <div className="stack" style={{ gap: '0.75rem' }}>
          {filas.map((factura) => {
            const lineas = porFactura.get(factura.id) ?? [];
            return (
              <article key={factura.id} className="card stack" style={{ gap: '0.6rem' }}>
                <div className="row row--between wrap" style={{ gap: '0.5rem' }}>
                  <div className="stack" style={{ gap: '0.1rem' }}>
                    <h3>{factura.merchant_name}</h3>
                    <span className="tiny muted">{formatDate(factura.date)}</span>
                  </div>
                  <strong className="numero">{formatCents(factura.total_amount)}</strong>
                </div>

                {lineas.length > 0 && (
                  <div className="tabla-scroll">
                    <table className="tabla">
                      <thead>
                        <tr>
                          <th>Producto</th>
                          <th>Cant.</th>
                          <th>Valor</th>
                          <th>Deuda</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lineas.map((item) => (
                          <tr key={item.id}>
                            <td>{item.product_name}</td>
                            <td>{item.quantity}</td>
                            <td className="numero">{formatCents(item.total_price)}</td>
                            <td>
                              {item.is_debt ? (
                                <span className="row wrap" style={{ gap: '0.4rem' }}>
                                  <span
                                    className={`tag ${item.debt_status === 'PAID' ? 'tag--ingreso' : 'tag--aviso'}`}
                                  >
                                    {item.debtor_name ?? 'Sin nombre'}
                                    {item.debt_status === 'PAID' ? ' · pagó' : ' · debe'}
                                  </span>
                                  <EstadoDeuda id={item.id} estado={item.debt_status} />
                                </span>
                              ) : (
                                <span className="tiny muted">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="row row--between wrap" style={{ gap: '0.5rem' }}>
                  <span className="tiny muted">
                    {/* La foto del comprobante no se sube a la nube: solo su ruta en el
                        teléfono, para poder abrirla desde la app. */}
                    {factura.image_uri ? 'Con foto guardada en el teléfono' : 'Sin foto'}
                  </span>
                  <BotonBorrar
                    accion={borrarFactura.bind(null, factura.id)}
                    confirmacion={`¿Eliminar la factura de ${factura.merchant_name} y sus productos?`}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
