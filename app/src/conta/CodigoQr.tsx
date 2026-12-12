// QR code desenhado em SVG a partir da matriz do uqr, sem HTML injetado.
import { useMemo } from 'react'
import { encode } from 'uqr'

export function CodigoQr({ texto, rotulo }: { texto: string; rotulo: string }) {
  const { data, size } = useMemo(() => encode(texto, { ecc: 'M' }), [texto])
  const quadrados = data.flatMap((linha, y) => linha.map((ligado, x) => (ligado ? `M${x} ${y}h1v1h-1z` : ''))).join('')
  return (
    <svg role="img" aria-label={rotulo} viewBox={`0 0 ${size} ${size}`} className="mx-auto size-48 rounded-md bg-white p-2" shapeRendering="crispEdges">
      <path d={quadrados} fill="#000" />
    </svg>
  )
}
