import { useEffect, useRef } from 'react'
import { PATIENTS, TRIAGE_SESSIONS, PHCS } from '@/lib/mockData'
import 'leaflet/dist/leaflet.css'

const PATIENT_COORDS: Record<string, [number, number]> = {
  'pt-1':  [21.12, 73.49], 'pt-2':  [21.30, 73.60], 'pt-3':  [21.17, 73.57],
  'pt-4':  [21.89, 73.59], 'pt-5':  [22.82, 74.01], 'pt-6':  [22.93, 74.17],
  'pt-7':  [22.31, 74.01], 'pt-8':  [22.71, 73.91], 'pt-9':  [22.93, 74.25],
  'pt-10': [22.42, 73.93], 'pt-11': [20.74, 73.40], 'pt-12': [21.87, 73.50],
}

const SEV_COLOR = { red: '#ef4444', yellow: '#f59e0b', green: '#10b981' }

export default function PatientRiskMap() {
  const mapRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    import('leaflet').then(L => {
      delete (L.Icon.Default.prototype as any)._getIconUrl
      L.Icon.Default.mergeOptions({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      })

      const map = L.map(containerRef.current!).setView([22, 73.5], 7)
      mapRef.current = map

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
      }).addTo(map)

      // Patient risk markers
      PATIENTS.forEach(p => {
        const coords = PATIENT_COORDS[p.id]
        if (!coords) return
        const color = SEV_COLOR[p.severity]
        const size = p.severity === 'red' ? 18 : p.severity === 'yellow' ? 14 : 10
        const icon = L.divIcon({
          className: '',
          html: `<div style="
            background:${color};width:${size}px;height:${size}px;border-radius:50%;
            border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,.3);
            ${p.severity === 'red' ? 'animation:pulse 1.5s infinite' : ''}
          "></div>`,
          iconSize: [size, size], iconAnchor: [size / 2, size / 2],
        })
        L.marker(coords, { icon }).addTo(map).bindPopup(`
          <div style="font-family:Inter,sans-serif;min-width:150px">
            <p style="font-weight:700;margin-bottom:3px">${p.name}</p>
            <p style="color:#6b7280;font-size:12px">${p.village}, ${p.district}</p>
            <p style="color:${color};font-weight:600;font-size:12px;margin-top:4px">
              ● ${p.severity.charAt(0).toUpperCase() + p.severity.slice(1)} Risk
            </p>
            ${p.chronicConditions.length ? `<p style="font-size:12px;margin-top:3px">${p.chronicConditions.join(', ')}</p>` : ''}
          </div>
        `)
      })

      // PHC ghost markers
      PHCS.forEach(phc => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:#3b82f6;width:8px;height:8px;border-radius:2px;opacity:.5;"></div>`,
          iconSize: [8, 8], iconAnchor: [4, 4],
        })
        L.marker([phc.lat, phc.lng], { icon }).addTo(map)
      })
    })

    return () => { mapRef.current?.remove(); mapRef.current = null }
  }, [])

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Patient Risk Map</h1>
            <p className="text-slate-400 text-sm">Colour-coded by triage severity · {PATIENTS.length} patients</p>
          </div>
          <div className="flex items-center gap-4 text-sm">
            {(['red', 'yellow', 'green'] as const).map(s => (
              <div key={s} className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full" style={{ background: SEV_COLOR[s] }} />
                <span className="text-slate-400 capitalize">{s}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div ref={containerRef} className="flex-1 min-h-[500px]" />
      <div className="border-t border-slate-800 grid grid-cols-3 divide-x divide-slate-800">
        {[
          { label: 'High Risk', value: PATIENTS.filter(p => p.severity === 'red').length, color: 'text-red-400' },
          { label: 'Moderate Risk', value: PATIENTS.filter(p => p.severity === 'yellow').length, color: 'text-amber-400' },
          { label: 'Low Risk', value: PATIENTS.filter(p => p.severity === 'green').length, color: 'text-green-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="p-4 text-center">
            <p className={`text-2xl font-black ${color}`}>{value}</p>
            <p className="text-slate-400 text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
