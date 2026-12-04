import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Sparkles, Trash2, X } from 'lucide-react'
import { useCatalogoEncargados } from '../../hooks/useCatalogos'
import {
  useObjetivosPeriodo,
  useSugerenciaMeta,
  guardarObjetivo,
  eliminarObjetivo,
} from '../../hooks/useObjetivos'
import { fmtPesos } from '../../lib/format'
import type { PeriodoOpcion } from '../../lib/periodos'
import type { Encargado } from '../../types/database.types'

/** Límite de `monto numeric(14,2)` en `objetivos_venta`. */
const MONTO_MAXIMO = 999_999_999_999.99

// Se mantiene el re-export para no romper imports existentes.
export type { PeriodoOpcion }

/**
 * Modal para que el admin cargue la meta real de un promotor en un período.
 *
 * La sugerencia (promedio del equipo × 1,15) es solo un punto de partida: el
 * monto que se guarda es el que escribe el admin. Debajo del formulario se
 * listan los objetivos ya cargados del período, con edición y borrado.
 *
 * El modal no impone el período de la página: el admin puede elegir otro mes
 * dentro de los períodos disponibles y la sugerencia se recalcula para ese mes.
 */
export function ModalObjetivos({
  periodos,
  periodoInicial,
  promotorInicial,
  onCerrar,
}: {
  periodos: PeriodoOpcion[]
  periodoInicial: { anio: number; mes: number }
  /** Card desde la que se abrió, si vino de un acceso directo «Asignar». */
  promotorInicial?: number | null
  onCerrar: () => void
}) {
  const qc = useQueryClient()
  const { data: encargados = [] } = useCatalogoEncargados()

  const [anio, setAnio] = useState(periodoInicial.anio)
  const [mes, setMes] = useState(periodoInicial.mes)
  const [promotorId, setPromotorId] = useState<number | ''>(promotorInicial ?? '')
  const [monto, setMonto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [confirmarBorrado, setConfirmarBorrado] = useState<number | null>(null)
  // Marca si el admin ya tocó el monto: evita que la sugerencia asíncrona pise
  // lo que está escribiendo.
  const [editado, setEditado] = useState(false)
  const [mensaje, setMensaje] = useState<
    { tipo: 'ok' | 'error'; texto: string } | null
  >(null)

  const objetivos = useObjetivosPeriodo(anio, mes)
  const { sugerencia } = useSugerenciaMeta(anio, mes)

  const claveActual = `${anio}|${mes}|${promotorId}`
  const claveAnterior = useRef(claveActual)

  // Precarga: si ya hay objetivo para ese promotor/período, ese monto; si no,
  // la sugerencia. No pisa lo que el admin está escribiendo.
  useEffect(() => {
    const cambio = claveAnterior.current !== claveActual
    claveAnterior.current = claveActual

    if (cambio) {
      setEditado(false)
      setMonto('')
    }
    if (promotorId === '') return

    // Lo que el admin ya escribió no se pisa: sólo se autocompleta al cambiar
    // de promotor/período o mientras el campo siga vacío.
    if (editado && !cambio) return

    const actual = objetivos.filas.find(
      (o) => o.id_encargado_venta === promotorId,
    )

    if (actual) {
      setMonto(String(actual.monto))
    } else if (sugerencia > 0) {
      setMonto(String(sugerencia))
    }
  }, [claveActual, objetivos.filas, sugerencia, editado, promotorId])

  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if (e.key === 'Escape' && !guardando) onCerrar()
    }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar, guardando])

  const periodoElegido = periodos.find((p) => p.anio === anio && p.mes === mes)
  const objetivoActual =
    promotorId === ''
      ? undefined
      : objetivos.filas.find((o) => o.id_encargado_venta === promotorId)
  const montoNum = Number(monto)
  const montoValido =
    Number.isFinite(montoNum) && montoNum > 0 && montoNum <= MONTO_MAXIMO

  async function invalidar() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['objetivos_venta'] }),
      qc.invalidateQueries({ queryKey: ['objetivos_promotores'] }),
    ])
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (guardando || !montoValido || promotorId === '') return

    setGuardando(true)
    setMensaje(null)
    try {
      await guardarObjetivo({
        id_encargado_venta: promotorId,
        anio,
        mes,
        monto: Math.round(montoNum * 100) / 100,
      })
      await invalidar()
      setMensaje({
        tipo: 'ok',
        texto: objetivoActual ? 'Objetivo actualizado' : 'Objetivo asignado',
      })
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo guardar',
      })
    } finally {
      setGuardando(false)
    }
  }

  async function borrar(id: number) {
    try {
      await eliminarObjetivo(id)
      await invalidar()
      setConfirmarBorrado(null)
      setMensaje({ tipo: 'ok', texto: 'Objetivo eliminado' })
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err instanceof Error ? err.message : 'No se pudo eliminar',
      })
    }
  }

  const nombreDe = (id: number) =>
    encargados.find((e) => e.id_encargado_venta === id)?.nombre_completo ??
    `Promotor ${id}`

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
      style={{ background: 'rgba(15, 23, 42, 0.45)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !guardando) onCerrar()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Asignar objetivos"
        className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl"
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-white z-10"
          style={{ borderColor: '#E2E8F0' }}
        >
          <div>
            <h3
              className="font-600 text-sm"
              style={{ color: '#0F172A', fontFamily: 'Outfit' }}
            >
              Asignar objetivos
            </h3>
            <p
              className="text-[10px] mt-0.5"
              style={{ color: '#94A3B8', fontFamily: 'Inter' }}
            >
              La meta se compara contra las ventas netas del mes.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            aria-label="Cerrar"
            className="p-1 rounded-md hover:bg-slate-100 disabled:opacity-40"
            style={{ color: '#64748B' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {objetivos.tablaFalta && (
            <div
              className="flex items-start gap-2 rounded-lg border px-3 py-2.5"
              style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}
            >
              <AlertTriangle
                size={14}
                className="flex-shrink-0 mt-0.5"
                style={{ color: '#B45309' }}
              />
              <div
                className="text-[11px]"
                style={{ color: '#92400E', fontFamily: 'Inter' }}
              >
                Falta aplicar <strong>supabase/46_objetivos_venta.sql</strong> en
                Supabase. Hasta entonces no se pueden guardar objetivos.
              </div>
            </div>
          )}

          <form onSubmit={guardar} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="PERÍODO">
                <select
                  value={
                    periodoElegido ? `${periodoElegido.anio}-${periodoElegido.mes}` : ''
                  }
                  onChange={(e) => {
                    const p = periodos.find(
                      (x) => `${x.anio}-${x.mes}` === e.target.value,
                    )
                    if (p) {
                      setAnio(p.anio)
                      setMes(p.mes)
                      setMensaje(null)
                    }
                  }}
                  className="w-full text-xs px-2.5 py-1.5 rounded-lg border outline-none"
                  style={{
                    borderColor: '#93C5FD',
                    background: '#EFF6FF',
                    fontFamily: 'Inter',
                    color: '#1D4ED8',
                  }}
                >
                  {periodos.map((p) => (
                    <option key={`${p.anio}-${p.mes}`} value={`${p.anio}-${p.mes}`}>
                      {p.etiqueta}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo etiqueta="PROMOTOR">
                <select
                  value={promotorId === '' ? '' : String(promotorId)}
                  onChange={(e) => {
                    setPromotorId(e.target.value === '' ? '' : Number(e.target.value))
                    setMensaje(null)
                  }}
                  className="w-full text-xs px-2.5 py-1.5 rounded-lg border outline-none"
                  style={{
                    borderColor: promotorId === '' ? '#E2E8F0' : '#93C5FD',
                    background: promotorId === '' ? 'white' : '#EFF6FF',
                    fontFamily: 'Inter',
                    color: promotorId === '' ? '#64748B' : '#1D4ED8',
                  }}
                >
                  <option value="">Elegí un promotor</option>
                  {encargados.map((e: Encargado) => (
                    <option
                      key={e.id_encargado_venta}
                      value={e.id_encargado_venta}
                    >
                      {e.nombre_completo} ({e.codigo_sector_venta})
                    </option>
                  ))}
                </select>
              </Campo>
            </div>

            <Campo etiqueta="OBJETIVO DEL MES (ARS)">
              <input
                type="number"
                min={0.01}
                max={MONTO_MAXIMO}
                step="any"
                required
                inputMode="decimal"
                value={monto}
                onChange={(e) => {
                  setMonto(e.target.value)
                  setEditado(true)
                }}
                placeholder="Ej. 7900000"
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border outline-none"
                style={{
                  borderColor: monto ? '#93C5FD' : '#E2E8F0',
                  background: monto ? '#EFF6FF' : 'white',
                  fontFamily: 'JetBrains Mono',
                  color: monto ? '#1D4ED8' : '#64748B',
                }}
              />
              <div className="flex items-center justify-between mt-1.5 gap-3">
                <span
                  className="text-[10px]"
                  style={{
                    color: monto && !montoValido ? '#B91C1C' : '#94A3B8',
                    fontFamily: 'Inter',
                  }}
                >
                  {monto && !montoValido
                    ? 'Ingresá un monto mayor a 0 y sin puntos de miles'
                    : montoValido
                      ? `Se guardará ${fmtPesos(montoNum)}`
                      : 'Monto en pesos, sin puntos de miles'}
                </span>
                {sugerencia > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMonto(String(sugerencia))
                      setEditado(true)
                    }}
                    className="flex items-center gap-1 text-[10px] font-500"
                    style={{ color: '#1D4ED8', fontFamily: 'Inter' }}
                  >
                    <Sparkles size={11} /> Usar sugerencia {fmtPesos(sugerencia)}
                  </button>
                )}
              </div>
            </Campo>

            {objetivoActual && (
              <div
                className="text-[10px] rounded-md px-2.5 py-1.5"
                style={{ background: '#EFF6FF', color: '#1E40AF', fontFamily: 'Inter' }}
              >
                Este promotor ya tiene un objetivo en {periodoElegido?.etiqueta}:
                {' '}
                <strong>{fmtPesos(Number(objetivoActual.monto))}</strong>. Guardar
                lo actualiza.
              </div>
            )}

            {mensaje && (
              <div
                className="flex items-center gap-1.5 text-[11px] rounded-md px-2.5 py-1.5"
                style={{
                  background: mensaje.tipo === 'ok' ? '#ECFDF5' : '#FEF2F2',
                  color: mensaje.tipo === 'ok' ? '#047857' : '#B91C1C',
                  fontFamily: 'Inter',
                }}
              >
                {mensaje.tipo === 'ok' ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <AlertTriangle size={12} />
                )}
                {mensaje.texto}
              </div>
            )}

            <button
              type="submit"
              disabled={
                guardando || !montoValido || promotorId === '' || objetivos.tablaFalta
              }
              className="w-full text-xs font-600 py-2 rounded-lg disabled:opacity-40"
              style={{
                background: '#1D4ED8',
                color: 'white',
                fontFamily: 'Inter',
              }}
            >
              {guardando
                ? 'Guardando…'
                : objetivoActual
                  ? 'Actualizar objetivo'
                  : 'Asignar objetivo'}
            </button>
          </form>

          <div className="border-t pt-3" style={{ borderColor: '#E2E8F0' }}>
            <div className="flex items-center justify-between mb-2">
              <h4
                className="text-[11px] font-600"
                style={{ color: '#0F172A', fontFamily: 'Inter' }}
              >
                Objetivos de {periodoElegido?.etiqueta ?? 'este período'}
              </h4>
              <span
                className="text-[10px]"
                style={{ color: '#94A3B8', fontFamily: 'Inter' }}
              >
                {objetivos.filas.length} cargado
                {objetivos.filas.length === 1 ? '' : 's'}
              </span>
            </div>

            {objetivos.isPending ? (
              <p className="text-[11px]" style={{ color: '#94A3B8' }}>
                Cargando…
              </p>
            ) : objetivos.filas.length === 0 ? (
              <p
                className="text-[11px]"
                style={{ color: '#94A3B8', fontFamily: 'Inter' }}
              >
                Todavía no hay objetivos cargados para este período.
              </p>
            ) : (
              <div className="space-y-1.5">
                {[...objetivos.filas]
                  .sort((a, b) =>
                    nombreDe(a.id_encargado_venta).localeCompare(
                      nombreDe(b.id_encargado_venta),
                    ),
                  )
                  .map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5"
                      style={{ background: '#F8FAFC' }}
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[11px] truncate"
                          style={{ color: '#0F172A', fontFamily: 'Inter' }}
                        >
                          {nombreDe(o.id_encargado_venta)}
                        </div>
                        <div
                          className="text-[10px]"
                          style={{
                            color: '#64748B',
                            fontFamily: 'JetBrains Mono',
                          }}
                        >
                          {fmtPesos(Number(o.monto))}
                        </div>
                      </div>

                      {confirmarBorrado === o.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => borrar(o.id)}
                            className="text-[10px] font-600 px-1.5 py-0.5 rounded"
                            style={{ background: '#FEE2E2', color: '#B91C1C' }}
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmarBorrado(null)}
                            className="text-[10px] px-1.5 py-0.5 rounded"
                            style={{ color: '#64748B' }}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPromotorId(o.id_encargado_venta)
                              setMonto(String(o.monto))
                              setMensaje(null)
                            }}
                            className="text-[10px] font-500 px-1.5 py-0.5 rounded"
                            style={{ color: '#1D4ED8' }}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmarBorrado(o.id)}
                            aria-label="Quitar objetivo"
                            className="p-1 rounded hover:bg-red-50"
                            style={{ color: '#DC2626' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Campo({
  etiqueta,
  children,
}: {
  etiqueta: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label
        className="text-[10px] font-500 block mb-1"
        style={{ color: '#94A3B8', fontFamily: 'Inter' }}
      >
        {etiqueta}
      </label>
      {children}
    </div>
  )
}
