import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/format';
import type { Profile } from '@/lib/types';
import BorrarTodo from './BorrarTodo';
import NombreVisible from './NombreVisible';
import VincularGoogle from './VincularGoogle';

export const metadata = { title: 'Cuenta — Kivo' };

export default async function CuentaPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  const { data: perfil } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user?.id ?? '')
    .maybeSingle();

  const identidades = user?.identities ?? [];
  const conGoogle = identidades.some((i) => i.provider === 'google');
  const conCorreo = identidades.some((i) => i.provider === 'email');
  const datosGoogle = identidades.find((i) => i.provider === 'google')?.identity_data ?? {};

  const nombre =
    (perfil as Profile | null)?.display_name ??
    (typeof datosGoogle.full_name === 'string' ? datosGoogle.full_name : '') ??
    '';

  return (
    <div className="stack" style={{ gap: '1.5rem' }}>
      <header className="stack" style={{ gap: '0.25rem' }}>
        <p className="eyebrow">{user?.email}</p>
        <h1>Tu cuenta</h1>
      </header>

      <section className="card stack">
        <h2>Cómo entras</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Kivo nunca pide tus claves del banco. Esta cuenta es solo de Kivo y sirve para que
          el teléfono y este panel vean el mismo historial.
        </p>

        <div className="row wrap" style={{ gap: '0.5rem' }}>
          {conCorreo && <span className="tag tag--info">Correo y contraseña</span>}
          {conGoogle && <span className="tag tag--info">Google</span>}
        </div>

        <VincularGoogle vinculada={conGoogle} puedeDesvincular={conGoogle && conCorreo} />

        {user?.created_at && (
          <p className="tiny muted" style={{ margin: 0 }}>
            Cuenta creada el {formatDate(user.created_at)}.
          </p>
        )}
      </section>

      <section className="card stack">
        <h2>Tu nombre</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Se guarda en tu perfil y baja al teléfono en la siguiente sincronización.
        </p>
        <NombreVisible inicial={nombre} />
      </section>

      <section className="card stack">
        <h2>Llevarte tus datos</h2>
        <p className="small muted" style={{ margin: 0 }}>
          La Ley 1581 de 2012 te da derecho a obtener una copia de tu información en
          cualquier momento. No hay que pedirla ni esperar.
        </p>
        <div className="row wrap" style={{ gap: '0.6rem' }}>
          <a className="btn" href="/api/exportar?formato=csv">
            Movimientos en CSV
          </a>
          <a className="btn btn--ghost" href="/api/exportar?formato=json">
            Todo en JSON
          </a>
        </div>
      </section>

      <section className="card stack">
        <h2>Borrar tus datos de la nube</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Elimina de forma permanente todo lo que hay en el servidor: movimientos,
          categorías, agenda, presupuestos, metas y facturas.{' '}
          <strong>Lo que está en tu teléfono no se toca</strong> — Kivo funciona sin nube.
          Ojo: si vuelves a sincronizar desde la app, los datos locales se subirán otra vez.
        </p>
        <p className="tiny muted" style={{ margin: 0 }}>
          ¿Querías ver qué hay sincronizado? Está en{' '}
          <a href="/panel/sincronizacion">Sincronización</a>.
        </p>
        <BorrarTodo />
      </section>
    </div>
  );
}
