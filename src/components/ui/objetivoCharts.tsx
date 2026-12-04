import {
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  ResponsiveContainer,
} from 'recharts'

/**
 * Piezas compartidas de la sección Objetivo.
 *
 * El anillo y el semáforo vivían dentro de `Objetivo.tsx`; el reporte
 * (`ReporteObjetivos.tsx`) necesita los mismos para que el panorama global y
 * las tarjetas hablen el mismo idioma visual. Se extrajeron acá en vez de
 * duplicarlos.
 */

/** Color del anillo y del % según el avance. Un semáforo de 4 tramos. */
export function colorCumplimiento(pct: number): string {
  if (pct >= 100) return '#059669'
  if (pct >= 75) return '#1D4ED8'
  if (pct >= 50) return '#D97706'
  return '#DC2626'
}

/**
 * Anillo de progreso.
 *
 * Se dibujan dos `RadialBar`: el gris de fondo (100) y el de avance encima.
 * Evita depender de `background` del `RadialBar`, cuyo comportamiento cambió
 * entre versiones de Recharts. El valor se limita a 100 para que un 130 % no
 * desborde el anillo; el texto del centro sí muestra el número real.
 */
export function Gauge({
  cumplimiento,
  color,
}: {
  cumplimiento: number
  color: string
}) {
  const datos = [
    {
      nombre: 'avance',
      fondo: 100,
      valor: Math.max(0, Math.min(cumplimiento, 100)),
    },
  ]

  return (
    <div className="relative mx-auto my-2" style={{ width: 170, height: 150 }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          data={datos}
          innerRadius="78%"
          outerRadius="96%"
          startAngle={90}
          endAngle={-270}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="fondo" fill="#F1F5F9" cornerRadius={12} />
          <RadialBar dataKey="valor" fill={color} cornerRadius={12} />
        </RadialBarChart>
      </ResponsiveContainer>

      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div
          className="font-700"
          style={{
            fontFamily: 'Outfit',
            color,
            fontSize: 26,
            lineHeight: 1,
          }}
        >
          {cumplimiento.toFixed(0)}%
        </div>
        <div
          className="text-[10px] mt-1"
          style={{ color: '#94A3B8', fontFamily: 'Inter' }}
        >
          {cumplimiento >= 100 ? 'meta cumplida' : 'de la meta'}
        </div>
      </div>
    </div>
  )
}
