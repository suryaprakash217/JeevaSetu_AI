/**
 * PHC map component using Leaflet + OpenStreetMap.
 * No API key required — OpenStreetMap tiles are free.
 */
import { useEffect } from 'react'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'

// Fix default marker icon paths broken by Vite bundling
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow })

export interface PHCMarker {
  id: string
  name: string
  lat: number
  lng: number
  district: string
  alertCount?: number
}

interface PHCMapProps {
  markers: PHCMarker[]
  center?: [number, number]
  zoom?: number
  className?: string
}

const GUJARAT_CENTER: [number, number] = [22.2587, 71.1924]

export function PHCMap({ markers, center = GUJARAT_CENTER, zoom = 7, className = '' }: PHCMapProps) {
  useEffect(() => {
    const mapId = 'phc-leaflet-map'
    const container = document.getElementById(mapId)
    if (!container) return

    // Prevent double-init
    if ((container as any)._leaflet_id) return

    const map = L.map(mapId).setView(center, zoom)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(map)

    markers.forEach(({ lat, lng, name, district, alertCount }) => {
      const color = alertCount && alertCount > 0 ? 'red' : 'blue'
      const icon = L.divIcon({
        className: '',
        html: `<div style="background:${color === 'red' ? '#dc2626' : '#2563eb'};width:12px;height:12px;border-radius:50%;border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,0.4)"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      })
      L.marker([lat, lng], { icon })
        .addTo(map)
        .bindPopup(`<strong>${name}</strong><br>${district}${alertCount ? `<br>⚠️ ${alertCount} alert(s)` : ''}`)
    })

    return () => { map.remove() }
  }, [markers, center, zoom])

  return <div id="phc-leaflet-map" className={`w-full h-72 rounded-xl z-0 ${className}`} />
}
