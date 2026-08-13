/**
 * WebSocket client for real-time triage feed.
 * Used by the command center dashboard.
 */
import { useEffect, useRef, useState } from 'react'

export type WSEvent = {
  type: 'triage_update' | 'alert' | 'pong'
  payload?: Record<string, unknown>
}

export function useTriageFeed(
  onEvent: (event: WSEvent) => void,
  enabled = true,
) {
  const wsRef = useRef<WebSocket | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!enabled) return

    const wsUrl = (import.meta.env.VITE_WS_URL ?? `ws://${window.location.host}`) + '/ws/triage-feed'
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      // Keepalive ping every 25 seconds
      const ping = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('ping') }, 25000)
      ws.onclose = () => { setConnected(false); clearInterval(ping) }
    }

    ws.onmessage = (e) => {
      try { onEvent(JSON.parse(e.data)) } catch { /* ignore parse errors */ }
    }

    ws.onerror = () => setConnected(false)

    return () => { ws.close() }
  }, [enabled])

  return { connected }
}
