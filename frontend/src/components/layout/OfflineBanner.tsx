import { useEffect } from 'react'
import { useAppStore } from '@/store/app'
import { WifiOff } from 'lucide-react'

export function OfflineBanner() {
  const { isOnline, setOnline, offlineQueue } = useAppStore()

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [setOnline])

  if (isOnline) return null

  return (
    <div className="bg-orange-500 text-white text-sm text-center px-4 py-2 flex items-center justify-center gap-2">
      <WifiOff className="w-4 h-4" />
      <span>You are offline. {offlineQueue.length > 0 && `${offlineQueue.length} item(s) will sync when reconnected.`}</span>
    </div>
  )
}
