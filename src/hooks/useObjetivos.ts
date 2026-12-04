import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { claveDeFiltros } from './useFiltros'
import { useCatalogoEncargados, useRankingEncargados } from './useCatalogos'
import type {
  FilaObjetivoPromotor,
  FilaRankingEncargado,
  Filtros,
  ObjetivoVenta,
} from '../types/database.types'

/**
 * Página Objetivo: meta y avance por promotor.
 *
 * Hay dos modos, y la diferencia es visible en la UI:
 *
 *   real         — el período tiene objetivos cargados en `objetivos_venta`
 *                  (supabase/46). Cada promotor usa su monto asignado.
 *   provisional  — el período no tiene ninguno. Se mantiene el boceto original:
 *                  promedio del equipo × `FACTOR_META`, con un aviso explícito.
 *
 * El modo real nunca inventa el faltante de un promotor sin objetivo: la card
 * queda en gris, dice «Sin objetivo» y no entra en los totales.
 *
 * `metaProvisional()` también alimenta la sugerencia del modal de carga, así el
 * admin puede aceptar el promedio calculado o escribir otro monto.
 */
export const FACTOR_META = 1.15

/**
 * Meta provisional de un promotor.
 *
 * Se reparte el total del equipo entre los promotores **que vendieron** en el
 * período: incluir a los inactivos en el promedio bajaría la meta de todos y el
 * cumplimiento dejaría de ser interpretable.
 */
export function metaProvisional(ventasEquipo: number, promotoresConVentas: number): number {
  if (promotoresConVentas <= 0) return 0
  return (ventasEquipo / promotoresConVentas) * FACTOR_META
}

/** Redondea una sugerencia a los $100.000 para que sea fácil de editar. */
export function redondearSugerencia(monto: number): number {
  if (monto <= 0) return 0
  return Math.round(monto / 100_000) * 100_000
}

export type ModoObjetivos = 'real' | 'provisional'

export type ResumenObjetivos = {
  /** Una card por promotor del catálogo, ordenadas por cumplimiento. */
  filas: FilaObjetivoPromotor[]
  totalVentas: number
  totalMeta: number
  /** 0–100+; 0 cuando todavía no hay ventas. */
  cumplimientoGlobal: number
  /** Cuántos promotores llegaron o superaron la meta. */
  enMeta: number
  conObjetivo: number
  sinObjetivo: number
  /** Meta individual del modo provisional; también es la sugerencia del modal. */
  metaPorPromotor: number
  modo: ModoObjetivos
  /** true si `objetivos_venta` todavía no existe (falta aplicar el archivo 46). */
  tablaFalta: boolean
}

// ─── Consulta de objetivos ──────────────────────────────────────────────────

/**
 * `objetivos_venta` puede no existir todavía: la app tiene que seguir andando
 * con el modo provisional hasta que el admin aplique el archivo 46. PostgREST y
 * Postgres devuelven códigos distintos según el caso; se cubren los dos.
 */
function esTablaInexistente(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { code?: string; message?: string }
  return (
    e.code === '42P01' ||
    e.code === 'PGRST205' ||
    /does not exist|no existe/i.test(e.message ?? '')
  )
}

type DatosPeriodo = { filas: ObjetivoVenta[]; tablaFalta: boolean }

/**
 * Objetivos cargados para un período. La usan tanto la página como el modal,
 * con la misma `queryKey`, así el modal ve al instante lo que acaba de guardar.
 */
export function useObjetivosPeriodo(
  anio: number | null,
  mes: number | null,
  habilitado = true,
) {
  const consulta = useQuery({
    queryKey: ['objetivos_venta', anio, mes],
    queryFn: async (): Promise<DatosPeriodo> => {
      const { data, error } = await supabase
        .from('objetivos_venta')
        .select('*')
        .eq('anio', anio as number)
        .eq('mes', mes as number)

      if (error) {
        if (esTablaInexistente(error)) return { filas: [], tablaFalta: true }
        throw error
      }
      return { filas: (data ?? []) as ObjetivoVenta[], tablaFalta: false }
    },
    enabled: habilitado && anio != null && mes != null,
    staleTime: 30_000,
  })

  return {
    filas: consulta.data?.filas ?? [],
    tablaFalta: consulta.data?.tablaFalta ?? false,
    isPending: consulta.isPending,
    error: consulta.error,
  }
}

// ─── Escritura (sólo admin por RLS) ─────────────────────────────────────────

export type EntradaObjetivo = {
  id_encargado_venta: number
  anio: number
  mes: number
  monto: number
}

/**
 * Inserta o actualiza el objetivo de un promotor en un período.
 *
 * `onConflict` usa la restricción única de la tabla, así volver a guardar el
 * mismo promotor/período no duplica. `creado_por` lo completa la base con
 * `auth.uid()`.
 */
export async function guardarObjetivo(entrada: EntradaObjetivo): Promise<void> {
  const { error } = await supabase
    .from('objetivos_venta')
    .upsert(entrada, { onConflict: 'id_encargado_venta,anio,mes' })
  if (error) throw error
}

export async function eliminarObjetivo(id: number): Promise<void> {
  const { error } = await supabase.from('objetivos_venta').delete().eq('id', id)
  if (error) throw error
}

// ─── Sugerencia para el modal ───────────────────────────────────────────────

/**
 * Meta sugerida para un período: el mismo cálculo provisional del boceto.
 * Se pide al ranking real de ese mes, no al de la página, para que el admin
 * pueda asignar objetivos a un período distinto sin cambiar el filtro.
 */
export function useSugerenciaMeta(anio: number | null, mes: number | null) {
  const ranking = useRankingEncargados({ p_anio: anio, p_mes: mes }, 200)

  const sugerencia = useMemo(() => {
    const filas = ranking.data ?? []
    const total = filas.reduce((s, r) => s + Number(r.ventas), 0)
    const conVentas = filas.filter((r) => Number(r.ventas) > 0).length
    return redondearSugerencia(metaProvisional(total, conVentas))
  }, [ranking.data])

  return { sugerencia, isPending: ranking.isPending }
}

// ─── Resumen de la página ───────────────────────────────────────────────────

export function useObjetivosPromotores(filtros: Filtros, habilitado = true) {
  const catalogo = useCatalogoEncargados()
  const objetivos = useObjetivosPeriodo(
    filtros.p_anio ?? null,
    filtros.p_mes ?? null,
    habilitado,
  )

  // Sólo se envían los parámetros que `fn_ventas_por_encargado` acepta.
  // `Filtros` también trae p_cliente/p_categoria/p_calibre/p_familia y PostgREST
  // fallaría si viajaran parámetros inexistentes. La página Objetivo ya no
  // ofrece filtro de unidad (el objetivo es el total del promotor), pero el
  // reporte de objetivos de Reportes sigue usando el panel global, así que el
  // parámetro se mantiene.
  const { p_anio, p_mes, p_localidad, p_marca, p_encargado, p_canal, p_unidad_negocio } =
    filtros

  const datos = useQuery({
    queryKey: ['objetivos_promotores', claveDeFiltros(filtros)],
    queryFn: async () => {
      // 200 alcanza para todos los promotores y no se acerca al límite de
      // PostgREST. La tabla de encargados es chica (~20 filas).
      const [ranking, supervisores] = await Promise.all([
        supabase.rpc('fn_ventas_por_encargado', {
          p_anio,
          p_mes,
          p_localidad,
          p_marca,
          p_encargado,
          p_canal,
          p_limite: 200,
          p_unidad_negocio,
        }),
        supabase.from('supervisores').select('id_supervisor, nombre_completo'),
      ])

      if (ranking.error) throw ranking.error
      if (supervisores.error) throw supervisores.error

      return {
        ranking: (ranking.data ?? []) as FilaRankingEncargado[],
        supervisores: (supervisores.data ?? []) as {
          id_supervisor: number
          nombre_completo: string
        }[],
      }
    },
    staleTime: 60_000,
    // La página arranca en el último período: mientras se resuelve, no conviene
    // consultar el histórico completo y mostrar un instante de KPIs incorrectos.
    enabled: habilitado,
  })

  const resumen = useMemo<ResumenObjetivos>(() => {
    const encargados = catalogo.data ?? []
    const vacio: ResumenObjetivos = {
      filas: [],
      totalVentas: 0,
      totalMeta: 0,
      cumplimientoGlobal: 0,
      enMeta: 0,
      conObjetivo: 0,
      sinObjetivo: 0,
      metaPorPromotor: 0,
      modo: 'provisional',
      tablaFalta: objetivos.tablaFalta,
    }
    if (encargados.length === 0) return vacio

    const ventasPorId = new Map<number, number>()
    for (const r of datos.data?.ranking ?? []) {
      ventasPorId.set(r.id_encargado_venta, Number(r.ventas))
    }

    const nombreSupervisor = new Map<number, string>()
    for (const s of datos.data?.supervisores ?? []) {
      nombreSupervisor.set(s.id_supervisor, s.nombre_completo)
    }

    const metaAsignada = new Map<number, number>()
    for (const o of objetivos.filas) {
      metaAsignada.set(o.id_encargado_venta, Number(o.monto))
    }

    const totalVentas = [...ventasPorId.values()].reduce((s, v) => s + v, 0)
    const promotoresConVentas = [...ventasPorId.values()].filter((v) => v > 0).length
    const metaSugerida = metaProvisional(totalVentas, promotoresConVentas)

    const modo: ModoObjetivos = metaAsignada.size > 0 ? 'real' : 'provisional'

    const filas: FilaObjetivoPromotor[] = encargados.map((e) => {
      const ventas = ventasPorId.get(e.id_encargado_venta) ?? 0
      const meta =
        modo === 'real'
          ? metaAsignada.get(e.id_encargado_venta) ?? null
          : metaSugerida
      const cumplimiento =
        meta != null && meta > 0 ? (ventas * 100) / meta : null

      return {
        id_encargado_venta: e.id_encargado_venta,
        encargado_nombre: e.nombre_completo,
        codigo: e.codigo_sector_venta || '—',
        supervisor_nombre: e.id_supervisor
          ? nombreSupervisor.get(e.id_supervisor) ?? null
          : null,
        ventas,
        meta,
        cumplimiento,
        faltante: meta == null ? null : Math.max(meta - ventas, 0),
        tieneObjetivo: meta != null,
      }
    })

    // Primero los que mejor van; los «sin objetivo» cierran la grilla.
    filas.sort((a, b) => {
      if (a.cumplimiento == null && b.cumplimiento == null) return b.ventas - a.ventas
      if (a.cumplimiento == null) return 1
      if (b.cumplimiento == null) return -1
      return b.cumplimiento - a.cumplimiento || b.ventas - a.ventas
    })

    const filasConObjetivo = filas.filter((f) => f.tieneObjetivo)
    const totalMeta = filasConObjetivo.reduce((s, f) => s + (f.meta ?? 0), 0)
    // En modo real, el cumplimiento global sólo compara a los promotores con
    // meta: sumar ventas de quienes no tienen objetivo inflaría el porcentaje.
    const ventasConObjetivo = filasConObjetivo.reduce((s, f) => s + f.ventas, 0)

    return {
      filas,
      totalVentas,
      totalMeta,
      cumplimientoGlobal:
        totalMeta > 0 ? (ventasConObjetivo * 100) / totalMeta : 0,
      enMeta: filasConObjetivo.filter((f) => (f.cumplimiento ?? 0) >= 100).length,
      conObjetivo: filasConObjetivo.length,
      sinObjetivo: filas.length - filasConObjetivo.length,
      metaPorPromotor: metaSugerida,
      modo,
      tablaFalta: objetivos.tablaFalta,
    }
  }, [catalogo.data, datos.data, objetivos.filas, objetivos.tablaFalta])

  return {
    ...resumen,
    isPending: catalogo.isPending || objetivos.isPending || datos.isPending,
    error: catalogo.error ?? objetivos.error ?? datos.error,
  }
}
