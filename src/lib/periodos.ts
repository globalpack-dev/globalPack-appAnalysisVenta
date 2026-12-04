/**
 * Períodos mensuales de los selectores.
 *
 * El catálogo de Supabase (`fn_filtros_disponibles`) sólo devuelve los períodos
 * que tienen ventas cargadas. Eso deja afuera el mes en curso y el siguiente,
 * justo cuando el admin necesita asignar objetivos antes de que entren las
 * ventas.
 *
 * Acá se arma la lista desde el primer período del sistema (octubre 2026,
 * cuando se cargó la primera venta) hasta el mes siguiente al actual, y se
 * fusiona con el catálogo. Nunca se muestran meses anteriores al inicio de la
 * operación, y los rótulos «Actual» / «Futuro» se recalculan solos con la fecha
 * del sistema.
 */

export type PeriodoOpcion = {
  id: number | null
  anio: number
  mes: number
  etiqueta: string
  /** Posición relativa al mes en curso; sólo se muestra en el selector. */
  marca?: 'actual' | 'futuro'
}

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

/** Primer período con ventas: inicio de la operación del sistema. */
export const PRIMER_PERIODO = { anio: 2026, mes: 10 } as const

export function etiquetaPeriodo(anio: number, mes: number): string {
  const nombre = MESES[mes - 1]
  return nombre ? `${nombre} ${anio}` : `${mes}/${anio}`
}

/** Clave única del período, estable aunque el catálogo todavía no tenga `id`. */
export function clavePeriodo(p: Pick<PeriodoOpcion, 'anio' | 'mes'>): string {
  return `${p.anio}-${p.mes}`
}

/** Año y mes del día de hoy, con el mes en 1–12. */
export function periodoDeHoy(hoy: Date = new Date()): {
  anio: number
  mes: number
} {
  return { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 }
}

/** Índice comparable de un mes: sirve para ordenar y comparar sin `Date`. */
function indiceMes(anio: number, mes: number): number {
  return anio * 12 + (mes - 1)
}

/**
 * Lista de períodos para los selectores.
 *
 * Conserva los períodos del catálogo que caen dentro de la ventana (con su
 * `id`, que usan los reportes históricos) y agrega los meses que faltan sin
 * `id`. El resultado queda ordenado de más viejo a más nuevo.
 */
export function periodosDeObjetivos(
  catalogo: Array<Pick<PeriodoOpcion, 'id' | 'anio' | 'mes' | 'etiqueta'>>,
  opciones: { hoy?: Date } = {},
): PeriodoOpcion[] {
  const { hoy = new Date() } = opciones
  const { anio: anioHoy, mes: mesHoy } = periodoDeHoy(hoy)

  const baseIndice = indiceMes(anioHoy, mesHoy)
  const inicioSistema = indiceMes(PRIMER_PERIODO.anio, PRIMER_PERIODO.mes)

  let primeraVenta: number | null = null
  for (const p of catalogo) {
    if (!Number.isFinite(p.anio) || !Number.isFinite(p.mes)) continue
    if (p.mes < 1 || p.mes > 12) continue
    const indice = indiceMes(p.anio, p.mes)
    if (primeraVenta === null || indice < primeraVenta) primeraVenta = indice
  }

  // Arranca en el inicio de la operación (octubre 2026), salvo que la primera
  // venta cargada sea posterior. Nunca antes de ese piso ni después del mes.
  const desdeIndice = Math.min(
    Math.max(inicioSistema, primeraVenta ?? inicioSistema),
    baseIndice,
  )
  const hastaIndice = baseIndice + 1

  const mapa = new Map<string, PeriodoOpcion>()

  for (const p of catalogo) {
    if (!Number.isFinite(p.anio) || !Number.isFinite(p.mes)) continue
    if (p.mes < 1 || p.mes > 12) continue
    const indice = indiceMes(p.anio, p.mes)
    if (indice < desdeIndice || indice > hastaIndice) continue
    mapa.set(clavePeriodo(p), {
      id: p.id,
      anio: p.anio,
      mes: p.mes,
      etiqueta: p.etiqueta || etiquetaPeriodo(p.anio, p.mes),
    })
  }

  // Completa desde el inicio de la operación los meses que el catálogo no
  // tiene porque no hay ventas cargadas. Sin esto, diciembre no aparecería
  // hasta que entre la primera venta del mes.
  for (let indice = desdeIndice; indice <= hastaIndice; indice++) {
    const anio = Math.floor(indice / 12)
    const mes = (indice % 12) + 1
    const clave = clavePeriodo({ anio, mes })
    if (!mapa.has(clave)) {
      mapa.set(clave, { id: null, anio, mes, etiqueta: etiquetaPeriodo(anio, mes) })
    }
  }

  const actual = mapa.get(clavePeriodo({ anio: anioHoy, mes: mesHoy }))
  if (actual) actual.marca = 'actual'

  // `mesHoy` como índice 0-based es justamente el mes siguiente.
  const siguiente = new Date(anioHoy, mesHoy, 1)
  const futuro = mapa.get(
    clavePeriodo({
      anio: siguiente.getFullYear(),
      mes: siguiente.getMonth() + 1,
    }),
  )
  if (futuro) futuro.marca = 'futuro'

  return [...mapa.values()].sort(
    (a, b) => indiceMes(a.anio, a.mes) - indiceMes(b.anio, b.mes),
  )
}

/** Rótulo del selector: el sufijo no se usa en encabezados ni reportes. */
export function textoPeriodo(p: PeriodoOpcion): string {
  if (p.marca === 'actual') return `${p.etiqueta} · Actual`
  if (p.marca === 'futuro') return `${p.etiqueta} · Futuro`
  return p.etiqueta
}
