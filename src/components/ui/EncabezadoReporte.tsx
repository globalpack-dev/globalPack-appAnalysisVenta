/**
 * Encabezado de la "hoja" de reporte.
 *
 * Estaba embebido en `Reports.tsx`. Se comparte con el reporte de objetivos
 * (`Objetivo.tsx`) para que ambos se vean y se capturen igual.
 */
export default function EncabezadoReporte({
  titulo,
  descripcion,
}: {
  titulo: string
  descripcion: string
}) {
  return (
    <div className="px-7 py-5" style={{ background: '#0A1628' }}>
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div
              className="w-5 h-5 rounded flex items-center justify-center"
              style={{ background: '#1D4ED8' }}
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <polyline
                  points="1,13 5,8 8,11 12,5 15,8"
                  stroke="white"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </svg>
            </div>
            <span className="text-xs font-500 text-white" style={{ fontFamily: 'Outfit' }}>
              AnalyticsBI
            </span>
          </div>
          <h2
            className="font-display font-700 text-lg text-white"
            style={{ fontFamily: 'Outfit' }}
          >
            {titulo}
          </h2>
          <p
            className="text-[11px] mt-0.5"
            style={{ color: '#3B5A8A', fontFamily: 'JetBrains Mono' }}
          >
            {descripcion}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px]" style={{ color: '#3B5A8A', fontFamily: 'Inter' }}>
            Generado el
          </div>
          <div
            className="text-xs"
            style={{ color: '#4A6FA0', fontFamily: 'JetBrains Mono' }}
          >
            {new Date().toLocaleDateString('es-AR')}
          </div>
        </div>
      </div>
    </div>
  )
}
