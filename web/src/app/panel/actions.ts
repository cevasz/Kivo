'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import type { ConfirmationState, DebtStatus, MovementType } from '@/lib/types';

/**
 * Acciones de escritura del panel.
 *
 * Regla que aplica a TODAS: cada escritura pone `updated_at` en la hora actual.
 * Sin eso, la resolucion de conflictos del servidor (last-write-wins sobre
 * updated_at, ver backend/supabase/migrations/0002) veria un valor viejo y el
 * proximo push del telefono revertiria en silencio lo que se acaba de corregir
 * aqui.
 *
 * El aislamiento por usuario NO se hace aqui sino con RLS en Postgres: aunque a
 * alguien le llegara un id ajeno, la politica lo rechaza.
 */

type Resultado = { ok: true } | { ok: false; error: string };

async function cliente() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Sesión expirada. Vuelve a entrar.');
  return { supabase, user };
}

function fallo(e: unknown): Resultado {
  return { ok: false, error: e instanceof Error ? e.message : String(e) };
}

const ahora = () => new Date().toISOString();

// --- Movimientos -----------------------------------------------------------

export async function actualizarMovimiento(
  id: string,
  cambios: { category_id?: string | null; confirmation_state?: ConfirmationState }
): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('movements')
      .update({ ...cambios, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/movimientos');
    revalidatePath('/panel');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarMovimiento(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    // Borrado logico: un DELETE fisico volveria a aparecer en el proximo push
    // del telefono, que no tiene forma de saber que se borro aqui.
    const { error } = await supabase
      .from('movements')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/movimientos');
    revalidatePath('/panel');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Presupuestos ----------------------------------------------------------

export async function guardarPresupuesto(entrada: {
  id?: string;
  category_id: string;
  monthly_limit_pesos: number;
  month: number;
  year: number;
}): Promise<Resultado> {
  try {
    const { supabase, user } = await cliente();

    if (!Number.isFinite(entrada.monthly_limit_pesos) || entrada.monthly_limit_pesos <= 0) {
      throw new Error('El límite debe ser mayor que cero.');
    }

    const fila = {
      ...(entrada.id ? { id: entrada.id } : {}),
      user_id: user.id,
      category_id: entrada.category_id,
      // La UI pide pesos; la base guarda centavos, igual que Room.
      monthly_limit: Math.round(entrada.monthly_limit_pesos * 100),
      month: entrada.month,
      year: entrada.year,
      deleted: false,
      updated_at: ahora()
    };

    const { error } = await supabase.from('budgets').upsert(fila, { onConflict: 'id' });
    if (error) throw error;

    revalidatePath('/panel/presupuestos');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarPresupuesto(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('budgets')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/presupuestos');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Metas de ahorro -------------------------------------------------------

export async function guardarMeta(entrada: {
  id?: string;
  name: string;
  target_pesos: number;
  target_date: string;
}): Promise<Resultado> {
  try {
    const { supabase, user } = await cliente();

    if (!entrada.name.trim()) throw new Error('La meta necesita un nombre.');
    if (!Number.isFinite(entrada.target_pesos) || entrada.target_pesos <= 0) {
      throw new Error('El monto objetivo debe ser mayor que cero.');
    }

    const { error } = await supabase.from('savings_goals').upsert(
      {
        ...(entrada.id ? { id: entrada.id } : {}),
        user_id: user.id,
        name: entrada.name.trim(),
        target_amount: Math.round(entrada.target_pesos * 100),
        target_date: new Date(entrada.target_date).toISOString(),
        deleted: false,
        updated_at: ahora()
      },
      { onConflict: 'id' }
    );
    if (error) throw error;

    revalidatePath('/panel/metas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function abonarMeta(id: string, pesos: number): Promise<Resultado> {
  try {
    const { supabase } = await cliente();

    if (!Number.isFinite(pesos) || pesos <= 0) throw new Error('El abono debe ser mayor que cero.');

    // Se lee y se suma en vez de escribir un valor absoluto: el telefono puede
    // haber abonado tambien. (El mismo bug que se corrigio en la app: el DAO
    // hacia SET en vez de sumar y borraba el ahorro previo.)
    // Solo escribe si nadie abono entre la lectura y la escritura; si no, relee.
    for (let intento = 0; ; intento++) {
      const { data, error: errorLectura } = await supabase
        .from('savings_goals')
        .select('current_amount')
        .eq('id', id)
        .single();
      if (errorLectura) throw errorLectura;

      const { data: escrita, error } = await supabase
        .from('savings_goals')
        .update({
          current_amount: data.current_amount + Math.round(pesos * 100),
          updated_at: ahora()
        })
        .eq('id', id)
        .eq('current_amount', data.current_amount)
        .select('id');
      if (error) throw error;
      if (escrita.length) break;
      if (intento === 4) throw new Error('La meta cambió mientras se guardaba. Inténtalo de nuevo.');
    }

    revalidatePath('/panel/metas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarMeta(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('savings_goals')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/metas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Agenda ----------------------------------------------------------------

export async function guardarContacto(entrada: {
  id?: string;
  account_identifier: string;
  display_name: string;
  default_category_id: string | null;
}): Promise<Resultado> {
  try {
    const { supabase, user } = await cliente();

    if (!entrada.account_identifier.trim()) throw new Error('Falta el número o identificador.');
    if (!entrada.display_name.trim()) throw new Error('Falta el nombre a mostrar.');

    const { error } = await supabase.from('agenda_entries').upsert(
      {
        ...(entrada.id ? { id: entrada.id } : {}),
        user_id: user.id,
        account_identifier: entrada.account_identifier.trim(),
        display_name: entrada.display_name.trim(),
        default_category_id: entrada.default_category_id,
        origin: 'MANUAL',
        deleted: false,
        updated_at: ahora()
      },
      { onConflict: 'id' }
    );
    if (error) throw error;

    revalidatePath('/panel/agenda');
    revalidatePath('/panel/movimientos');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarContacto(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('agenda_entries')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/agenda');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Cuenta (habeas data) --------------------------------------------------

export async function borrarTodosMisDatos(): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    // RPC y no ocho DELETE: se hace en una transaccion y en el orden correcto
    // de llaves foraneas. Ver 0002_kivo_sync_api.sql.
    const { error } = await supabase.rpc('kivo_delete_all_data');
    if (error) throw error;

    revalidatePath('/panel', 'layout');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Categorias ------------------------------------------------------------

export async function guardarCategoria(entrada: {
  id?: string;
  name: string;
  type: MovementType;
  icon_name: string;
}): Promise<Resultado> {
  try {
    const { supabase, user } = await cliente();

    if (!entrada.name.trim()) throw new Error('Falta el nombre de la categoría.');

    const { error } = await supabase.from('categories').upsert(
      {
        ...(entrada.id ? { id: entrada.id } : {}),
        user_id: user.id,
        name: entrada.name.trim(),
        type: entrada.type,
        icon_name: entrada.icon_name.trim() || 'category',
        // Todo lo creado desde el panel es del usuario: las categorias de
        // fabrica las siembra la app en el telefono con is_custom = false.
        is_custom: true,
        deleted: false,
        updated_at: ahora()
      },
      { onConflict: 'id' }
    );
    if (error) throw error;

    revalidatePath('/panel/categorias');
    revalidatePath('/panel/movimientos');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarCategoria(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();

    // Una categoria borrada con movimientos encima dejaria el historial
    // apuntando a algo que ya no existe ("Categoria eliminada" en cada fila).
    // Es mas util frenar y decir cuantos movimientos hay que arreglar antes.
    const { count, error: errorConteo } = await supabase
      .from('movements')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', id)
      .eq('deleted', false);
    if (errorConteo) throw errorConteo;

    if ((count ?? 0) > 0) {
      throw new Error(
        `No se puede borrar: ${count} movimiento(s) usan esta categoría. ` +
          'Cámbiales la categoría primero.'
      );
    }

    const { error } = await supabase
      .from('categories')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/categorias');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Reglas de clasificacion -----------------------------------------------

export async function guardarRegla(entrada: {
  id?: string;
  pattern: string;
  bank_entity: string;
  category_id: string;
  priority: number;
  is_active: boolean;
}): Promise<Resultado> {
  try {
    const { supabase, user } = await cliente();

    const patron = entrada.pattern.trim();
    if (!patron) throw new Error('Falta el patrón.');
    if (!entrada.category_id) throw new Error('Falta la categoría a asignar.');

    // Se valida aqui porque la app lo usa como expresion regular contra el
    // texto de la notificacion: un patron invalido reventaria en el telefono,
    // dentro del pipeline de captura, y no habria forma de saber por que.
    try {
      new RegExp(patron);
    } catch {
      throw new Error('El patrón no es una expresión regular válida.');
    }

    const { error } = await supabase.from('classification_rules').upsert(
      {
        ...(entrada.id ? { id: entrada.id } : {}),
        user_id: user.id,
        pattern: patron,
        bank_entity: entrada.bank_entity,
        category_id: entrada.category_id,
        priority: entrada.priority,
        is_active: entrada.is_active,
        deleted: false,
        updated_at: ahora()
      },
      { onConflict: 'id' }
    );
    if (error) throw error;

    revalidatePath('/panel/reglas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function alternarRegla(id: string, activa: boolean): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('classification_rules')
      .update({ is_active: activa, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/reglas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarRegla(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('classification_rules')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/reglas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Facturas y deudas -----------------------------------------------------

export async function marcarDeuda(id: string, estado: DebtStatus): Promise<Resultado> {
  try {
    const { supabase } = await cliente();
    const { error } = await supabase
      .from('invoice_items')
      .update({ debt_status: estado, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/facturas');
    revalidatePath('/panel');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function borrarFactura(id: string): Promise<Resultado> {
  try {
    const { supabase } = await cliente();

    // Los items van aparte: el borrado es logico, asi que el `on delete
    // cascade` de Postgres no entra en juego y quedarian huerfanos visibles en
    // el telefono tras la proxima bajada.
    const { error: errorItems } = await supabase
      .from('invoice_items')
      .update({ deleted: true, updated_at: ahora() })
      .eq('invoice_id', id);
    if (errorItems) throw errorItems;

    const { error } = await supabase
      .from('invoices')
      .update({ deleted: true, updated_at: ahora() })
      .eq('id', id);
    if (error) throw error;

    revalidatePath('/panel/facturas');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// --- Perfil ----------------------------------------------------------------

export async function guardarNombre(displayName: string): Promise<Resultado> {
  try {
    const { supabase, user } = await cliente();
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() || null, updated_at: ahora() })
      .eq('id', user.id);
    if (error) throw error;

    revalidatePath('/panel', 'layout');
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}
