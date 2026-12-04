import { useMemo } from 'react'
import {
  clavePeriodo,
  textoPeriodo,
  type PeriodoOpcion,
} from '../../lib/periodos'

/**
 * Selector de período agrupado por año.
 *
 * Reemplaza los `<select>` planos que listaban todos los meses de corrido. Los
 * períodos se generan en `src/lib/periodos.ts` (ventana móvil de 12 meses atrás
 * + actual + próximo), así que acá sólo se agrupan y se muestra el sufijo
 * «Actual» / «Futuro» dentro de las opciones.
 */
export default function SelectPeriodo({
  etiqueta,
  valor,
  onChange,
  periodos,
  placeholder = 'Todos los períodos',
  sinVacio,
  className,
}: {
  etiqueta: string
  /** Clave `${anio}-${mes}` del período elegido, o `''` si no hay ninguno. */
  valor: string
  onChange: (valor: string) => void
  periodos: PeriodoOpcion[]
  placeholder?: string
  /** Oculta la opción vacía: el selector siempre tiene un período. */
  sinVacio?: boolean
  className?: string
}) {
  const grupos = useMemo(() => {
    const porAnio = new Map<number, PeriodoOpcion[]>()
    for (const p of periodos) {
      const lista = porAnio.get(p.anio) ?? []
      lista.push(p)
      porAnio.set(p.anio, lista)
    }
    return [...porAnio.entries()].sort((a, b) => a[0] - b[0])
  }, [periodos])

  return (
    <div className={className ?? 'min-w-0'}>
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
        {grupos.map(([anio, lista]) => (
          <optgroup key={anio} label={String(anio)}>
            {lista.map((p) => (
              <option key={clavePeriodo(p)} value={clavePeriodo(p)}>
                {textoPeriodo(p)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
