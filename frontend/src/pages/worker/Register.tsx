import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '@/lib/api'
import { ArrowLeft, Check, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'

const CHRONIC_OPTIONS = ['Diabetes', 'Hypertension', 'TB', 'Anaemia', 'Asthma', 'Malnutrition', 'Malaria (recurrent)', 'Heart Disease']

const schema = z.object({
  name: z.string().min(1, 'Name required'),
  name_gu: z.string().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  phone: z.string().optional(),
  village: z.string().min(1, 'Village required'),
  district: z.string().optional(),
  language_pref: z.enum(['gu', 'hi', 'en']).default('gu'),
  chronic_conditions: z.array(z.string()).default([]),
})
type FormData = z.infer<typeof schema>

export default function WorkerRegister() {
  const navigate = useNavigate()
  const [done, setDone] = useState(false)
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { chronic_conditions: [], language_pref: 'gu' },
  })
  const conditions = watch('chronic_conditions') ?? []

  function toggle(c: string) {
    setValue('chronic_conditions', conditions.includes(c) ? conditions.filter(x => x !== c) : [...conditions, c])
  }

  async function onSubmit(data: FormData) {
    await api.post('/patients/', data)
    setDone(true)
    setTimeout(() => navigate('/worker'), 2000)
  }

  if (done) return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
        <Check className="w-8 h-8 text-green-600" />
      </div>
      <h2 className="text-xl font-semibold">Patient Registered!</h2>
      <Link to="/worker" className="text-blue-600 hover:underline text-sm">← Back to dashboard</Link>
    </div>
  )

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/worker" className="p-2 rounded-lg hover:bg-gray-100 tap-target"><ArrowLeft className="w-5 h-5" /></Link>
        <h1 className="text-xl font-bold text-gray-900">Register New Patient</h1>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[
            { id: 'name', label: 'Full Name *', placeholder: "Patient's name", error: errors.name },
            { id: 'name_gu', label: 'Name in Gujarati', placeholder: 'ગુજરાતીમાં નામ', error: undefined },
            { id: 'phone', label: 'Phone', placeholder: '+91 XXXXX XXXXX', error: undefined },
            { id: 'village', label: 'Village *', placeholder: 'Village name', error: errors.village },
            { id: 'district', label: 'District', placeholder: 'District', error: undefined },
          ].map(({ id, label, placeholder, error }) => (
            <div key={id}>
              <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
              <input {...register(id as any)} placeholder={placeholder}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400" />
              {error && <p className="text-xs text-red-500 mt-1">{error.message}</p>}
            </div>
          ))}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
            <select {...register('gender')} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="">Select</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Language Preference</label>
            <select {...register('language_pref')} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="gu">ગુજરાતી</option>
              <option value="hi">हिन्दी</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Chronic Conditions</label>
          <div className="flex flex-wrap gap-2">
            {CHRONIC_OPTIONS.map((c) => (
              <button key={c} type="button" onClick={() => toggle(c)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-colors tap-target ${conditions.includes(c) ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-blue-400'}`}>
                {c}
              </button>
            ))}
          </div>
        </div>

        <button type="submit" disabled={isSubmitting}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-semibold py-3.5 rounded-xl transition-colors tap-target flex items-center justify-center gap-2">
          {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
          {isSubmitting ? 'Registering…' : 'Register Patient'}
        </button>
      </form>
    </div>
  )
}
