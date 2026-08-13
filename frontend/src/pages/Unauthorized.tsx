import { Link } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'

export default function UnauthorizedPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-4">
      <ShieldOff className="w-16 h-16 text-red-400" />
      <h1 className="text-2xl font-bold text-gray-900">Access Denied</h1>
      <p className="text-gray-500 max-w-sm">You do not have permission to access this page.</p>
      <Link to="/" className="text-blue-600 hover:underline">← Go home</Link>
    </div>
  )
}
