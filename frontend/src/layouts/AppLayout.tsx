import { Outlet } from 'react-router-dom'
import { Navbar } from '@/components/layout/Navbar'
import { OfflineBanner } from '@/components/layout/OfflineBanner'

export function AppLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar />
      <OfflineBanner />
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
