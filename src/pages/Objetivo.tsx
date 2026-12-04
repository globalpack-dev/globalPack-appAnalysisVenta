import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Info,
  CheckCircle2,
  TrendingUp,
  Users,
  Target,
  Plus,
  Lock,
  LayoutGrid,
  BarChart3,
  Download,
  Share2,
  Loader2,
} from 'lucide-react'
import { useObjetivosPromotores, FACTOR_META } from '../hooks/useObjetivos'
import { useFiltrosDisponibles, agruparOpciones } from '../hooks/useCatalogos'
import { FILTROS_VACIOS } from '../hooks/useFiltros'
import { useAuth } from '../context/AuthContext'
import { fmtPesos } from '../lib/format'
import {
  capturarPng,
  compartirPng,
  descargarPng,
  nombreDeArchivo,
} from '../lib/imagen'
import { mensajeDeError } from '../lib/errores'
import EstadoDatos from '../components/ui/EstadoDatos'
import { ModalObjetivos } from '../components/ui/ModalObjetivos'
import ReporteObjetivos from '../components/ui/ReporteObjetivos'
import EncabezadoReporte from '../components/ui/EncabezadoReporte'
import VisorImagen from '../components/ui/VisorImagen'
import { colorCumplimiento, Gauge } from '../components/ui/objetivoCharts'
import type { FilaObjetivoPromotor, Filtros } from '../types/database.types'

/**
 * Objetivos por promotor.
 *
 * Página visual: una card por promotor con un anillo de progreso que compara la
 * meta del período contra lo vendido.
 *
 * Si el período tiene objetivos cargados por el admin (`objetivos_venta`), se
 * usan esos montos. Si no hay ninguno, se mantiene el boceto provisional
 * (promedio del equipo × `FACTOR_META`) con un aviso explícito. Las cards sin
 * objetivo no inventan números: quedan en gris y fuera de los totales.
 */
export default function Objetivo() {
  const { esAdmin } = useAuth()
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VACIOS)
  const { data: opcionesRaw } = useFiltrosDisponibles()
  const opciones = useMemo(() => agruparOpciones(opcionesRaw ?? []), [opcionesRaw])

  // El período arranca en el último con datos. Un objetivo es mensual, así que
  // la página no ofrece «Todos los períodos»: no habría contra qué comparar.
  const [periodoInicializado, setPeriodoInicializado] = useState(false)
  useEffect(() => {
    if (periodoInicializado || opciones.periodos.length === 0) return
    const ultimo = opciones.periodos[opciones.periodos.length - 1]
    setFiltros((f) => ({ ...f, p_anio: ultimo.anio, p_mes: ultimo.mes }))
    setPeriodoInicializado(true)
  }, [opciones.periodos, periodoInicializado])

  // Mientras el catálogo de períodos no llegó, `periodos` está vacío: no hay que
  // confundir "todavía no cargó" con "la base no tiene períodos". Sólo se
  // habilita la consulta cuando el catálogo ya respondió (y no hay períodos) o
  // cuando ya se eligió el último.
  const opcionesListas = opcionesRaw !== undefined

  const resumenObjetivos = useObjetivosPromotores(
    filtros,
    periodoInicializado || (opcionesListas && opciones.periodos.length === 0),
  )
  const {
    filas,
    totalVentas,
    totalMeta,
    cumplimientoGlobal,
    enMeta,
    conObjetivo,
    sinObjetivo,
    modo,
    tablaFalta,
    isPending,
    error,
  } = resumenObjetivos

  const periodoActual =
    opciones.periodos.find(
      (p) => p.mes === filtros.p_mes && p.anio === filtros.p_anio,
    ) ?? null

  const etiquetaPeriodo = periodoActual?.etiqueta ?? 'Todos los períodos'

  const [modal, setModal] = useState<{
    abierto: boolean
    promotor: number | null
  }>({ abierto: false, promotor: null })

  // ── Vista ────────────────────────────────────────────────────────────────
  // «Tarjetas» es la vista operativa de siempre; «Reporte» es la hoja que se
  // captura como PNG para compartir el panorama global.
  const [vista, setVista] = useState<'tarjetas' | 'reporte'>('tarjetas')

  // ── Exportar el reporte como imagen ──────────────────────────────────────
  // Mismo flujo que Reportes: se captura la hoja visible y se descarga o se
  // comparte por el panel del sistema.
  const hojaReporte = useRef<HTMLDivElement>(null)
  const [imagenReporte, setImagenReporte] = useState<string | null>(null)
  const [generandoReporte, setGenerandoReporte] = useState(false)
  const [errorReporte, setErrorReporte] = useState<string | null>(null)

  const nombreReporte = () => nombreDeArchivo('reporte-objetivos')

  async function generarImagenReporte(): Promise<string | null> {
    const nodo = hojaReporte.current
    if (!nodo) return null

    setGenerandoReporte(true)
    setErrorReporte(null)
    try {
      const url = await capturarPng(nodo)
      setImagenReporte(url)
      return url
    } catch (e) {
      setErrorReporte(mensajeDeError(e))
      return null
    } finally {
      setGenerandoReporte(false)
    }
  }

  async function descargarReporte() {
    const url = await generarImagenReporte()
    if (url) descargarPng(url, nombreReporte())
  }

  async function compartirReporte() {
    try {
      const url = await generarImagenReporte()
      if (!url) return
      const resultado = await compartirPng(
        url,
        nombreReporte(),
        `Objetivos · ${etiquetaPeriodo}`,
      )
      if (resultado === 'sin-soporte') {
        setErrorReporte(
          'Este navegador no permite compartir archivos. La imagen quedó lista: descargala y adjuntala.',
        )
      }
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') {
        setErrorReporte(mensajeDeError(e))
      }
    }
  }

  // El reporte sólo puede describir el período: el objetivo cargado es el total
  // del promotor y la página ya no ofrece filtro de unidad de negocio.
  const descripcionReporte = etiquetaPeriodo

  return (
    <>
      <EstadoDatos
        cargando={isPending}
        error={error}
        vacio={
          filas.length === 0 || (totalVentas === 0 && modo === 'provisional')
        }
        mensajeVacio="No hay ventas de promotores en el período seleccionado"
      >
        <div className="p-5 space-y-5">
          {/* Filtros + contexto del período */}
          <div
            className="bg-white rounded-xl p-4 border flex flex-wrap items-end gap-3"
            style={{ borderColor: '#E2E8F0' }}
          >
            <SelectCompacto
              etiqueta="PERÍODO"
              sinVacio
              valor={periodoActual ? String(periodoActual.id) : ''}
              onChange={(v) => {
                const p = opciones.periodos.find((x) => String(x.id) === v) ?? null
                setFiltros((f) => ({
                  ...f,
                  p_anio: p ? p.anio : null,
                  p_mes: p ? p.mes : null,
                }))
              }}
              opciones={opciones.periodos.map((p) => ({
                valor: String(p.id),
                texto: p.etiqueta,
              }))}
              placeholder="Elegí un período"
            />

            <div className="ml-auto flex flex-wrap items-center gap-3">
              <div
                className="flex rounded-lg border overflow-hidden"
                style={{ borderColor: '#E2E8F0' }}
                role="group"
                aria-label="Vista de objetivos"
              >
                {[
                  { id: 'tarjetas' as const, label: 'Tarjetas', icono: <LayoutGrid size={12} /> },
                  { id: 'reporte' as const, label: 'Reporte', icono: <BarChart3 size={12} /> },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVista(v.id)}
                    aria-pressed={vista === v.id}
                    className="flex items-center gap-1.5 text-[11px] font-600 px-2.5 py-1.5"
                    style={{
                      background: vista === v.id ? '#EFF6FF' : 'white',
                      color: vista === v.id ? '#1D4ED8' : '#64748B',
                      fontFamily: 'Inter',
                    }}
                  >
                    {v.icono}
                    {v.label}
                  </button>
                ))}
              </div>

              <div
                className="text-[11px]"
                style={{ color: '#94A3B8', fontFamily: 'Inter' }}
              >
                Mostrando{' '}
                <strong style={{ color: '#64748B' }}>{etiquetaPeriodo}</strong>
              </div>
              <button
                type="button"
                onClick={() =>
                  setModal({ abierto: true, promotor: null })
                }
                disabled={!esAdmin}
                title={
                  esAdmin
                    ? 'Asignar objetivos a los promotores'
                    : 'Requiere rol administrador'
                }
                className="flex items-center gap-1.5 text-[11px] font-600 px-3 py-1.5 rounded-lg disabled:opacity-40"
                style={{
                  background: esAdmin ? '#1D4ED8' : '#64748B',
                  color: 'white',
                  fontFamily: 'Inter',
                  cursor: esAdmin ? 'pointer' : 'not-allowed',
                }}
              >
                {esAdmin ? <Plus size={13} /> : <Lock size={13} />}
                Asignar objetivos
              </button>
            </div>
          </div>

          {vista === 'tarjetas' ? (
            <>
              {/* KPIs globales */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Kpi
                  icono={<Target size={13} />}
                  label="Objetivo total"
                  valor={fmtPesos(totalMeta)}
                />
                <Kpi
                  icono={<TrendingUp size={13} />}
                  label="Vendido"
                  valor={fmtPesos(totalVentas)}
                />
                <Kpi
                  icono={<CheckCircle2 size={13} />}
                  label="Cumplimiento global"
                  valor={`${cumplimientoGlobal.toFixed(1)}%`}
                  color={colorCumplimiento(cumplimientoGlobal)}
                />
                <Kpi
                  icono={<Users size={13} />}
                  label="Promotores en meta"
                  valor={`${enMeta} / ${modo === 'real' ? conObjetivo : filas.length}`}
                />
              </div>

              {modo === 'real' ? (
                <AvisoObjetivosReales
                  conObjetivo={conObjetivo}
                  sinObjetivo={sinObjetivo}
                  esAdmin={esAdmin}
                  onAsignar={() => setModal({ abierto: true, promotor: null })}
                />
              ) : (
                <AvisoMetaProvisional tablaFalta={tablaFalta} />
              )}

              {/* Cards de promotores */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                {filas.map((f) => (
                  <CardPromotor
                    key={f.id_encargado_venta}
                    fila={f}
                    puedeAsignar={esAdmin}
                    onAsignar={() =>
                      setModal({ abierto: true, promotor: f.id_encargado_venta })
                    }
                  />
                ))}
              </div>
            </>
          ) : (
            <>
              {/* Acciones fuera de la hoja: no tienen que salir en el PNG. */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="text-[11px]"
                  style={{ color: '#94A3B8', fontFamily: 'Inter' }}
                >
                  Reporte listo para compartir · {descripcionReporte}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void descargarReporte()}
                    disabled={generandoReporte}
                    className="py-2 px-3 rounded-lg text-xs font-600 flex items-center justify-center gap-1.5 disabled:opacity-50"
                    style={{
                      background: '#1D4ED8',
                      color: '#fff',
                      fontFamily: 'Inter',
                      cursor: generandoReporte ? 'wait' : 'pointer',
                    }}
                  >
                    {generandoReporte ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    {generandoReporte ? 'Generando…' : 'Descargar PNG'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void compartirReporte()}
                    disabled={generandoReporte}
                    className="py-2 px-3 rounded-lg text-xs font-600 flex items-center justify-center gap-1.5 border disabled:opacity-50"
                    style={{
                      background: '#fff',
                      borderColor: '#E2E8F0',
                      color: '#334155',
                      fontFamily: 'Inter',
                    }}
                  >
                    <Share2 size={13} />
                    Compartir
                  </button>
                </div>
              </div>

              {errorReporte && (
                <p
                  className="text-[10px] leading-snug"
                  style={{ color: '#B45309', fontFamily: 'Inter' }}
                >
                  {errorReporte}
                </p>
              )}

              <div
                ref={hojaReporte}
                className="bg-white rounded-xl border overflow-hidden"
                style={{ borderColor: '#E2E8F0' }}
              >
                <EncabezadoReporte
                  titulo="Objetivos comerciales"
                  descripcion={descripcionReporte}
                />
                <div className="px-5 sm:px-7 py-5">
                  <ReporteObjetivos resumen={resumenObjetivos} />
                </div>
                <div
                  className="px-7 py-4 border-t"
                  style={{ borderColor: '#F1F5F9', background: '#F8FAFC' }}
                >
                  <span
                    className="text-[11px]"
                    style={{ color: '#94A3B8', fontFamily: 'Inter' }}
                  >
                    AnalyticsBI · Reporte generado desde la base comercial de Global
                    Pack. Respeta los filtros elegidos.
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </EstadoDatos>

      {imagenReporte && (
        <VisorImagen
          url={imagenReporte}
          nombre={nombreReporte()}
          onCerrar={() => setImagenReporte(null)}
        />
      )}

      {modal.abierto && periodoActual && (
        <ModalObjetivos
          periodos={opciones.periodos}
          periodoInicial={{
            anio: periodoActual.anio,
            mes: periodoActual.mes,
          }}
          promotorInicial={modal.promotor}
          onCerrar={() => setModal({ abierto: false, promotor: null })}
        />
      )}
    </>
  )
}

// ─── Piezas ──────────────────────────────────────────────────────────────────

function CardPromotor({
  fila,
  puedeAsignar,
  onAsignar,
}: {
  fila: FilaObjetivoPromotor
  puedeAsignar: boolean
  onAsignar: () => void
}) {
  const tieneObjetivo =
    fila.tieneObjetivo && fila.cumplimiento != null && fila.meta != null
  const pct = fila.cumplimiento ?? 0
  const color = tieneObjetivo ? colorCumplimiento(pct) : '#94A3B8'
  const supera = tieneObjetivo && pct >= 100

  return (
    <div
      className="bg-white rounded-xl border p-4 flex flex-col"
      style={{ borderColor: tieneObjetivo ? '#E2E8F0' : '#E2E8F0' }}
    >
      {/* Cabecera: promotor */}
      <div className="flex items-center gap-2.5">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-700 flex-shrink-0"
          style={{
            background: `${color}18`,
            color,
            fontFamily: 'Outfit',
          }}
        >
          {fila.encargado_nombre.charAt(0).toUpperCase() || '?'}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="text-xs font-600 truncate"
            style={{ color: '#0F172A', fontFamily: 'Inter' }}
            title={fila.encargado_nombre}
          >
            {fila.encargado_nombre}
          </div>
          <div
            className="text-[10px] truncate"
            style={{ color: '#94A3B8', fontFamily: 'Inter' }}
          >
            Promotor {fila.codigo}
            {fila.supervisor_nombre
              ? ` · ${fila.supervisor_nombre}`
              : ' · Sin supervisor'}
          </div>
        </div>
        {supera && (
          <CheckCircle2 size={15} style={{ color: '#059669', flexShrink: 0 }} />
        )}
      </div>

      {/* Anillo de progreso o estado sin objetivo */}
      {tieneObjetivo ? (
        <Gauge cumplimiento={pct} color={color} />
      ) : (
        <div className="mx-auto my-2 flex flex-col items-center justify-center text-center" style={{ width: 170, height: 150 }}>
          <div
            className="w-[110px] h-[110px] rounded-full flex flex-col items-center justify-center"
            style={{ border: '10px dashed #E2E8F0' }}
          >
            <span
              className="text-xs font-600"
              style={{ color: '#94A3B8', fontFamily: 'Inter' }}
            >
              Sin objetivo
            </span>
            <span
              className="text-[10px] mt-0.5"
              style={{ color: '#CBD5E1', fontFamily: 'Inter' }}
            >
              en este período
            </span>
          </div>
          {puedeAsignar && (
            <button
              type="button"
              onClick={onAsignar}
              className="mt-2 text-[10px] font-600 px-2 py-0.5 rounded"
              style={{ color: '#1D4ED8', background: '#EFF6FF' }}
            >
              Asignar
            </button>
          )}
        </div>
      )}

      {/* Cifras */}
      <div
        className="grid grid-cols-2 gap-2 border-t pt-3 mt-auto"
        style={{ borderColor: '#F1F5F9' }}
      >
        <div>
          <div
            className="text-[10px]"
            style={{ color: '#94A3B8', fontFamily: 'Inter' }}
          >
            Objetivo
          </div>
          <div
            className="text-xs font-600"
            style={{ color: fila.meta == null ? '#94A3B8' : '#0F172A', fontFamily: 'JetBrains Mono' }}
          >
            {fila.meta == null ? '—' : fmtPesos(fila.meta)}
          </div>
        </div>
        <div>
          <div
            className="text-[10px]"
            style={{ color: '#94A3B8', fontFamily: 'Inter' }}
          >
            Vendido
          </div>
          <div
            className="text-xs font-600"
            style={{ color: '#0F172A', fontFamily: 'JetBrains Mono' }}
          >
            {fmtPesos(fila.ventas)}
          </div>
        </div>
      </div>

      {tieneObjetivo ? (
        <div
          className="mt-2 text-[10px] rounded-md px-2 py-1.5 text-center"
          style={{
            background: supera ? '#ECFDF5' : `${color}10`,
            color: supera ? '#047857' : color,
            fontFamily: 'Inter',
            fontWeight: 500,
          }}
        >
          {supera
            ? fila.ventas > (fila.meta ?? 0)
              ? `Superó la meta por ${fmtPesos(fila.ventas - (fila.meta ?? 0))}`
              : 'Meta cumplida'
            : `Faltan ${fmtPesos(fila.faltante ?? 0)}`}
        </div>
      ) : (
        <div
          className="mt-2 text-[10px] rounded-md px-2 py-1.5 text-center"
          style={{
            background: '#F8FAFC',
            color: '#94A3B8',
            fontFamily: 'Inter',
          }}
        >
          Fuera de los totales hasta asignar una meta
        </div>
      )}
    </div>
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
      className="bg-white rounded-xl p-4 border"
      style={{ borderColor: '#E2E8F0' }}
    >
      <div className="flex items-center gap-1.5 mb-1">
        <span style={{ color: '#94A3B8' }}>{icono}</span>
        <span
          className="text-[10px]"
          style={{ color: '#94A3B8', fontFamily: 'Inter' }}
        >
          {label}
        </span>
      </div>
      <div
        className="font-700 text-xl truncate"
        style={{ color, fontFamily: 'Outfit' }}
      >
        {valor}
      </div>
    </div>
  )
}

function AvisoMetaProvisional({ tablaFalta }: { tablaFalta: boolean }) {
  return (
    <div
      className="flex items-start gap-2.5 rounded-xl border px-4 py-3"
      style={{ borderColor: '#BFDBFE', background: '#EFF6FF' }}
    >
      <Info size={14} className="flex-shrink-0 mt-0.5" style={{ color: '#1D4ED8' }} />
      <div className="text-[11px]" style={{ color: '#1E40AF', fontFamily: 'Inter' }}>
        <strong>Meta provisional.</strong> Todavía no hay objetivos cargados para
        este período. Se usa el promedio de ventas del equipo × {FACTOR_META};
        cuando el admin asigne metas reales, esta comparación se reemplaza.
        {tablaFalta && (
          <>
            {' '}Falta aplicar <strong>supabase/46_objetivos_venta.sql</strong> en
            Supabase.
          </>
        )}
      </div>
    </div>
  )
}

function AvisoObjetivosReales({
  conObjetivo,
  sinObjetivo,
  esAdmin,
  onAsignar,
}: {
  conObjetivo: number
  sinObjetivo: number
  esAdmin: boolean
  onAsignar: () => void
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3"
      style={{ borderColor: '#A7F3D0', background: '#ECFDF5' }}
    >
      <CheckCircle2 size={14} style={{ color: '#059669', flexShrink: 0 }} />
      <div className="text-[11px]" style={{ color: '#065F46', fontFamily: 'Inter' }}>
        <strong>Objetivos reales.</strong> {conObjetivo} promotor
        {conObjetivo === 1 ? '' : 'es'} con meta asignada
        {sinObjetivo > 0 && ` y ${sinObjetivo} sin objetivo (fuera de los totales)`}.
      </div>
      {esAdmin && sinObjetivo > 0 && (
        <button
          type="button"
          onClick={onAsignar}
          className="ml-auto text-[10px] font-600 px-2 py-1 rounded"
          style={{ color: '#047857', background: '#D1FAE5' }}
        >
          Completar objetivos
        </button>
      )}
    </div>
  )
}

function SelectCompacto({
  etiqueta,
  valor,
  onChange,
  opciones,
  placeholder,
  sinVacio,
}: {
  etiqueta: string
  valor: string
  onChange: (v: string) => void
  opciones: { valor: string; texto: string }[]
  placeholder: string
  /** Oculta la opción vacía: el selector siempre tiene un valor. */
  sinVacio?: boolean
}) {
  return (
    <div className="min-w-[190px]">
      <label
        className="text-[10px] font-500 block mb-1"
        style={{ color: '#94A3B8', fontFamily: 'Inter' }}
      >
        {etiqueta}
      </label>
      <select
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className="w-full text-xs px-2.5 py-1.5 rounded-lg border outline-none"
        style={{
          borderColor: valor ? '#93C5FD' : '#E2E8F0',
          background: valor ? '#EFF6FF' : 'white',
          fontFamily: 'Inter',
          color: valor ? '#1D4ED8' : '#64748B',
        }}
      >
        {!sinVacio && <option value="">{placeholder}</option>}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </div>
  )
}
