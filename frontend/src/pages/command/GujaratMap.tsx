import { useEffect, useRef } from 'react'
import { PHCS, PATIENTS, TRIAGE_SESSIONS } from '@/lib/mockData'
import { severityDot } from '@/lib/ui'
import 'leaflet/dist/leaflet.css'

const GUJARAT_CENTER: [number, number] = [22.3, 72.5]

export default function GujaratMap() {
  const mapRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    import('leaflet').then(L => {
      // Fix marker icons
      delete (L.Icon.Default.prototype as any)._getIconUrl
      L.Icon.Default.mergeOptions({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      })

      const map = L.map(containerRef.current!).setView(GUJARAT_CENTER, 7)
      mapRef.current = map

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 18,
      }).addTo(map)

      // PHC markers
      PHCS.forEach(phc => {
        const color = phc.alertCount > 3 ? '#ef4444' : phc.alertCount > 0 ? '#f59e0b' : '#10b981'
        const icon = L.divIcon({
          className: '',
          html: `
            <div style="
              background:${color};width:14px;height:14px;border-radius:50%;
              border:2.5px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.35);
              ${phc.alertCount > 3 ? 'animation:pulse 1.5s ease-in-out infinite' : ''}
            "></div>`,
          iconSize: [14, 14], iconAnchor: [7, 7],
        })
        L.marker([phc.lat, phc.lng], { icon })
          .addTo(map)
          .bindPopup(`
            <div style="font-family:Inter,sans-serif;min-width:160px">
              <p style="font-weight:700;margin-bottom:4px">${phc.name}</p>
              <p style="color:#6b7280;font-size:12px;margin-bottom:4px">${phc.district} District</p>
              <div style="display:flex;gap:8px;font-size:12px">
                <span>👨‍⚕️ ${phc.doctors} doctors</span>
                <span>👩‍⚕️ ${phc.nurses} nurses</span>
              </div>
              ${phc.alertCount > 0 ? `<p style="color:#ef4444;font-size:12px;margin-top:4px;font-weight:600">⚠️ ${phc.alertCount} active alerts</p>` : ''}
              <p style="color:${phc.active ? '#10b981' : '#ef4444'};font-size:12px;margin-top:4px">
                ● ${phc.active ? 'Active' : 'Offline'}
              </p>
            </div>
          `)
      })
    })

    return () => { mapRef.current?.remove(); mapRef.current = null }
  }, [])

  const alertCount = PHCS.reduce((s, p) => s + p.alertCount, 0)
  const redPHCs = PHCS.filter(p => p.alertCount > 3).length

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div>
            <h1 className="text-xl font-bold">Gujarat PHC Map</h1>
            <p className="text-slate-400 text-sm">{PHCS.length} Primary Health Centres · Powered by OpenStreetMap</p>
          </div>
          <div className="flex items-center gap-4 text-sm">
            {[
              { color: 'bg-green-500', label: 'Normal' },
              { color: 'bg-amber-500', label: 'Alert' },
              { color: 'bg-red-500', label: 'Critical' },
            ].map(({ color, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <span className={`w-3 h-3 rounded-full ${color}`} />
                <span className="text-slate-400">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Map fills screen */}
      <div ref={containerRef} className="flex-1 min-h-[500px]" />

      {/* Bottom stats */}
      <div className="border-t border-slate-800 grid grid-cols-3 divide-x divide-slate-800">
        {[
          { label: 'Active PHCs', value: PHCS.filter(p => p.active).length },
          { label: 'Total Alerts', value: alertCount },
          { label: 'Critical PHCs', value: redPHCs },
        ].map(({ label, value }) => (
          <div key={label} className="p-4 text-center">
            <p className="text-2xl font-black text-white">{value}</p>
            <p className="text-slate-400 text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
