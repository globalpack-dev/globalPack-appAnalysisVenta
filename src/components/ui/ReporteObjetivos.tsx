import {
  BarChart,
  Bar,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import {
  Info,
  CheckCircle2,
  Target,
  TrendingUp,
  Users,
  AlertTriangle,
} from 'lucide-react'
import { fmtPesos } from '../../lib/format'
import { FACTOR_META, type ResumenObjetivos } from '../../hooks/useObjetivos'
import ChartTooltip from './ChartTooltip'
import { colorCumplimiento, Gauge } from './objetivoCharts'
import type { FilaObjetivoPromotor } from '../../types/database.types'

/**
 * Reporte de objetivos.
 *
 * Tres bloques, todos derivados del mismo `ResumenObjetivos` que ya calcula
 * `useObjetivosPromotores`:
 *
 *   1. Panorama global — suma de todos los objetivos contra lo vendido.
 *   2. Avance por promotor — barras meta vs. vendido, ordenadas por avance.
 *   3. Detalle por empleado — tabla con una fila por promotor y totales.
 *
 * No consulta la base: recibe el resumen ya armado. Así lo pueden usar tanto
 * la página Objetivo como la página Reportes sin duplicar la consulta.
 */
export default function ReporteObjetivos({
  resumen,
  avisoUnidad = false,
}: {
  resumen: ResumenObjetivos
  /** true si hay un filtro de unidad de negocio activo (el objetivo es total). */
  avisoUnidad?: boolean
}) {
  const {
    filas,
    totalMeta,
    cumplimientoGlobal,
    enMeta,
    conObjetivo,
    sinObjetivo,
    modo,
    tablaFalta,
  } = resumen

  // En modo real el cumplimiento global sólo compara a los promotores con
  // objetivo. `totalVentas` incluye a todos, así que la barra global debe usar
  // la misma base que el porcentaje.
  const filasConObjetivo = filas.filter((f) => f.tieneObjetivo)
  const ventasConObjetivo = filasConObjetivo.reduce((s, f) => s + f.ventas, 0)
  const faltante = Math.max(totalMeta - ventasConObjetivo, 0)
  const excedente = Math.max(ventasConObjetivo - totalMeta, 0)
  const pctBarra =
    totalMeta > 0 ? Math.min((ventasConObjetivo / totalMeta) * 100, 100) : 0
  const color = colorCumplimiento(cumplimientoGlobal)

  return (
    <div className="space-y-6">
      {/* ── 1. Panorama global ───────────────────────────────────────────── */}
      <section>
        <Seccion titulo="PANORAMA GLOBAL" />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi
            icono={<Target size={13} />}
            label="Objetivo total"
            valor={fmtPesos(totalMeta)}
          />
          <Kpi
            icono={<TrendingUp size={13} />}
            label="Vendido"
            valor={fmtPesos(resumen.totalVentas)}
          />
          <Kpi
            icono={<CheckCircle2 size={13} />}
            label="Cumplimiento global"
            valor={`${cumplimientoGlobal.toFixed(1)}%`}
            color={color}
          />
          <Kpi
            icono={<Users size={13} />}
            label="Promotores en meta"
            valor={`${enMeta} / ${modo === 'real' ? conObjetivo : filas.length}`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr] gap-5 items-center mt-4">
          <Gauge cumplimiento={cumplimientoGlobal} color={color} />

          <div>
            <div
              className="flex items-center justify-between text-[11px] mb-1.5"
              style={{ fontFamily: 'Inter', color: '#64748B' }}
            >
              <span>
                Vendido con objetivo{' '}
                <strong style={{ color: '#0F172A', fontFamily: 'JetBrains Mono' }}>
                  {fmtPesos(ventasConObjetivo)}
                </strong>
              </span>
              <span>
                Objetivo{' '}
                <strong style={{ color: '#0F172A', fontFamily: 'JetBrains Mono' }}>
                  {fmtPesos(totalMeta)}
                </strong>
              </span>
            </div>

            <div
              className="h-3.5 rounded-full overflow-hidden"
              style={{ background: '#F1F5F9' }}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${pctBarra}%`, background: color }}
              />
            </div>

            <div
              className="flex items-center justify-between text-[10px] mt-1.5"
              style={{ fontFamily: 'Inter', color: '#94A3B8' }}
            >
              <span>{cumplimientoGlobal.toFixed(1)}% del objetivo</span>
              <span style={{ color: excedente > 0 ? '#059669' : '#64748B' }}>
                {excedente > 0
                  ? `Superó el objetivo por ${fmtPesos(excedente)}`
                  : `Faltan ${fmtPesos(faltante)} para la meta`}
              </span>
            </div>
          </div>
        </div>

        {modo === 'provisional' && (
          <Aviso
            tono="azul"
            icono={<Info size={14} />}
            titulo="Meta provisional"
          >
            Todavía no hay objetivos cargados para este período. Se usa el
            promedio de ventas del equipo × {FACTOR_META}; cuando el admin asigne
            metas reales, esta comparación se reemplaza.
            {tablaFalta && (
              <>
                {' '}Falta aplicar <strong>supabase/46_objetivos_venta.sql</strong>{' '}
                en Supabase.
              </>
            )}
          </Aviso>
        )}

        {modo === 'real' && sinObjetivo > 0 && (
          <Aviso
            tono="ambar"
            icono={<AlertTriangle size={14} />}
            titulo={`${sinObjetivo} promotor${sinObjetivo === 1 ? '' : 'es'} sin objetivo`}
          >
            Sus ventas no entran en el cumplimiento global: sumarlas sin una meta
            contra la cual compararlas inflaría el porcentaje.
          </Aviso>
        )}

        {avisoUnidad && (
          <Aviso
            tono="ambar"
            icono={<AlertTriangle size={14} />}
            titulo="Filtro de unidad de negocio"
          >
            El objetivo cargado es el <strong>total del promotor</strong>. El
            avance mostrado corresponde sólo a la unidad de negocio seleccionada.
          </Aviso>
        )}
      </section>

      {/* ── 2. Avance por promotor ───────────────────────────────────────── */}
      <section>
        <Seccion titulo="AVANCE POR PROMOTOR" />

        {filas.length === 0 ? (
          <div
            className="rounded-xl border p-6 text-center text-xs"
            style={{ borderColor: '#E2E8F0', background: '#F8FAFC', color: '#64748B', fontFamily: 'Inter' }}
          >
            No hay promotores para mostrar con los filtros elegidos.
          </div>
        ) : (
          <>
            <div
              className="flex flex-wrap items-center gap-4 mb-2 text-[10px]"
              style={{ fontFamily: 'Inter', color: '#94A3B8' }}
            >
              <Leyenda color="#CBD5E1" texto="Objetivo" />
              <Leyenda color="#1D4ED8" texto="Vendido" />
              <span>Los promotores sin objetivo se muestran en gris.</span>
            </div>

            <ResponsiveContainer
              width="100%"
              height={Math.max(180, filas.length * 42)}
            >
              <BarChart
                data={filas.map((f) => ({
                  nombre: nombreCorto(f.encargado_nombre),
                  Objetivo: f.meta ?? 0,
                  Vendido: f.ventas,
                  color: f.tieneObjetivo
                    ? colorCumplimiento(f.cumplimiento ?? 0)
                    : '#CBD5E1',
                }))}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                barGap={2}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#F1F5F9"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#94A3B8', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={compacto}
                />
                <YAxis
                  type="category"
                  dataKey="nombre"
                  tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'Inter' }}
                  axisLine={false}
                  tickLine={false}
                  width={120}
                />
                <Tooltip content={<ChartTooltip mostrarSerie />} />
                <Bar
                  dataKey="Objetivo"
                  fill="#CBD5E1"
                  radius={[0, 3, 3, 0]}
                  barSize={7}
                />
                <Bar dataKey="Vendido" radius={[0, 3, 3, 0]} barSize={7}>
                  {filas.map((f) => (
                    <Cell
                      key={f.id_encargado_venta}
                      fill={
                        f.tieneObjetivo
                          ? colorCumplimiento(f.cumplimiento ?? 0)
                          : '#CBD5E1'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </>
        )}
      </section>

      {/* ── 3. Detalle por empleado ──────────────────────────────────────── */}
      <section>
        <Seccion titulo="DETALLE POR EMPLEADO" />

        <div
          className="rounded-xl border overflow-x-auto"
          style={{ borderColor: '#E2E8F0' }}
        >
          <table className="w-full min-w-[760px]">
            <thead>
              <tr style={{ background: '#F8FAFC' }}>
                {[
                  'Promotor',
                  'Supervisor',
                  'Objetivo',
                  'Vendido',
                  'Cumplimiento',
                  'Faltante',
                  'Estado',
                ].map((c) => (
                  <th
                    key={c}
                    className="text-left px-3 py-2.5 text-[11px] font-600 whitespace-nowrap"
                    style={{ color: '#64748B', fontFamily: 'Outfit' }}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const pct = f.cumplimiento ?? 0
                const colorFila = f.tieneObjetivo
                  ? colorCumplimiento(pct)
                  : '#94A3B8'
                return (
                  <tr
                    key={f.id_encargado_venta}
                    className="border-t"
                    style={{ borderColor: '#F8FAFC' }}
                  >
                    <td className="px-3 py-2.5">
                      <div
                        className="text-xs font-500"
                        style={{ color: '#0F172A', fontFamily: 'Inter' }}
                      >
                        {f.encargado_nombre}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: '#94A3B8', fontFamily: 'Inter' }}
                      >
                        Código {f.codigo}
                      </div>
                    </td>
                    <td
                      className="px-3 py-2.5 text-xs"
                      style={{ color: '#64748B', fontFamily: 'Inter' }}
                    >
                      {f.supervisor_nombre ?? '—'}
                    </td>
                    <td
                      className="px-3 py-2.5 text-xs whitespace-nowrap"
                      style={{
                        color: f.meta == null ? '#94A3B8' : '#0F172A',
                        fontFamily: 'JetBrains Mono',
                      }}
                    >
                      {f.meta == null ? '—' : fmtPesos(f.meta)}
                    </td>
                    <td
                      className="px-3 py-2.5 text-xs whitespace-nowrap"
                      style={{ color: '#0F172A', fontFamily: 'JetBrains Mono' }}
                    >
                      {fmtPesos(f.ventas)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className="text-[11px] font-600 px-2 py-0.5 rounded-full"
                        style={{
                          color: colorFila,
                          background: `${colorFila}14`,
                          fontFamily: 'JetBrains Mono',
                        }}
                      >
                        {f.tieneObjetivo ? `${pct.toFixed(1)}%` : '—'}
                      </span>
                    </td>
                    <td
                      className="px-3 py-2.5 text-xs whitespace-nowrap"
                      style={{ color: '#64748B', fontFamily: 'JetBrains Mono' }}
                    >
                      {f.meta == null
                        ? '—'
                        : pct >= 100
                          ? 'Meta cumplida'
                          : fmtPesos(f.faltante ?? 0)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <Estado fila={f} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: '#F8FAFC' }}>
                <td
                  className="px-3 py-2.5 text-xs font-600"
                  style={{ color: '#0F172A', fontFamily: 'Outfit' }}
                  colSpan={2}
                >
                  Total · {conObjetivo} con objetivo
                </td>
                <td
                  className="px-3 py-2.5 text-xs font-600 whitespace-nowrap"
                  style={{ color: '#0F172A', fontFamily: 'JetBrains Mono' }}
                >
                  {fmtPesos(totalMeta)}
                </td>
                <td
                  className="px-3 py-2.5 text-xs font-600 whitespace-nowrap"
                  style={{ color: '#0F172A', fontFamily: 'JetBrains Mono' }}
                >
                  {fmtPesos(ventasConObjetivo)}
                </td>
                <td
                  className="px-3 py-2.5 text-xs font-700 whitespace-nowrap"
                  style={{ color, fontFamily: 'JetBrains Mono' }}
                >
                  {cumplimientoGlobal.toFixed(1)}%
                </td>
                <td
                  className="px-3 py-2.5 text-xs whitespace-nowrap"
                  style={{ color: '#64748B', fontFamily: 'JetBrains Mono' }}
                >
                  {excedente > 0 ? `+${fmtPesos(excedente)}` : fmtPesos(faltante)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        {sinObjetivo > 0 && (
          <p
            className="text-[10px] mt-2"
            style={{ color: '#94A3B8', fontFamily: 'Inter' }}
          >
            Los {sinObjetivo} promotores sin objetivo no suman en los totales.
          </p>
        )}
      </section>
    </div>
  )
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

function Seccion({ titulo }: { titulo: string }) {
  return (
    <h4
      className="font-600 text-xs mb-3 pb-1.5 border-b"
      style={{
        color: '#94A3B8',
        fontFamily: 'Outfit',
        borderColor: '#F1F5F9',
        letterSpacing: '0.06em',
      }}
    >
      {titulo}
    </h4>
  )
}

function Kpi({
  icono,
  label,
  valor,
  color = '#0F172A',
}: {
  icono: React.ReactNode
  label: string
  valor: string
  color?: string
}) {
  return (
    <div
      className="rounded-xl p-3.5 border"
      style={{ borderColor: '#F1F5F9', background: '#F8FAFC' }}
    >
      <div className="flex items-center gap-2 mb-1.5">
        <span style={{ color: '#94A3B8' }}>{icono}</span>
        <span
          className="text-[10px] flex-1"
          style={{ color: '#94A3B8', fontFamily: 'Inter' }}
        >
          {label}
        </span>
      </div>
      <div
        className="font-display font-700 text-lg truncate"
        style={{ color, fontFamily: 'Outfit' }}
      >
        {valor}
      </div>
    </div>
  )
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="w-2.5 h-2.5 rounded-sm"
        style={{ background: color }}
      />
      {texto}
    </span>
  )
}

function Estado({ fila }: { fila: FilaObjetivoPromotor }) {
  if (!fila.tieneObjetivo) {
    return (
      <span
        className="text-[10px] font-500 px-2 py-0.5 rounded-full"
        style={{ color: '#64748B', background: '#F1F5F9', fontFamily: 'Inter' }}
      >
        Sin objetivo
      </span>
    )
  }

  const pct = fila.cumplimiento ?? 0
  const color = colorCumplimiento(pct)
  return (
    <span
      className="text-[10px] font-500 px-2 py-0.5 rounded-full"
      style={{ color, background: `${color}14`, fontFamily: 'Inter' }}
    >
      {pct >= 100 ? 'Meta cumplida' : 'En curso'}
    </span>
  )
}

function Aviso({
  tono,
  icono,
  titulo,
  children,
}: {
  tono: 'azul' | 'ambar'
  icono: React.ReactNode
  titulo: string
  children: React.ReactNode
}) {
  const paleta =
    tono === 'azul'
      ? { borde: '#BFDBFE', fondo: '#EFF6FF', color: '#1E40AF' }
      : { borde: '#FDE68A', fondo: '#FFFBEB', color: '#92400E' }

  return (
    <div
      className="flex items-start gap-2.5 rounded-xl border px-4 py-2.5 mt-3"
      style={{ borderColor: paleta.borde, background: paleta.fondo }}
    >
      <span className="flex-shrink-0 mt-0.5" style={{ color: paleta.color }}>
        {icono}
      </span>
      <div
        className="text-[11px]"
        style={{ color: paleta.color, fontFamily: 'Inter' }}
      >
        <strong>{titulo}.</strong> {children}
      </div>
    </div>
  )
}

/** Los importes son grandes: el eje no puede ocupar media pantalla. */
const compacto = (v: number): string =>
  Math.abs(v) >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(1)}M`
    : `$${(v / 1_000).toFixed(0)}K`

/** Recorta nombres largos para que el eje del gráfico no se coma la barra. */
const nombreCorto = (n: string): string =>
  n.length > 24 ? `${n.slice(0, 23)}…` : n
