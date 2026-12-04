import { Download, X } from 'lucide-react'

/**
 * Vista previa de una imagen generada, con descarga directa.
 *
 * Estaba dentro de `Reports.tsx`. Se extrajo para reutilizarla en el reporte de
 * objetivos (`Objetivo.tsx`) sin duplicar el overlay ni la descarga.
 */
export default function VisorImagen({
  url,
  nombre,
  onCerrar,
}: {
  url: string
  nombre: string
  onCerrar: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center p-4 gap-3 overflow-auto"
      style={{ background: 'rgba(15, 23, 42, 0.65)' }}
      onClick={onCerrar}
    >
      <div
        className="flex items-center justify-between gap-3 w-full max-w-[860px] py-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="text-sm font-600" style={{ color: '#FFFFFF', fontFamily: 'Outfit' }}>
            Vista previa del reporte
          </div>
          <div className="text-[11px]" style={{ color: '#CBD5E1', fontFamily: 'Inter' }}>
            En el celular podés mantener presionada la imagen para guardarla.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={url}
            download={nombre}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-600"
            style={{ background: '#FFFFFF', color: '#1D4ED8', fontFamily: 'Inter' }}
          >
            <Download size={14} /> Descargar PNG
          </a>
          <button
            onClick={onCerrar}
            className="w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(255,255,255,0.15)', color: '#FFFFFF' }}
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <img
        src={url}
        alt="Vista previa del reporte"
        className="w-full max-w-[860px] rounded-lg"
        style={{ boxShadow: '0 20px 45px rgba(0,0,0,0.3)' }}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  )
}
