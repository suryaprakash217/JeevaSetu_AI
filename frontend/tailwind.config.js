/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans Gujarati', 'system-ui', 'sans-serif'],
        gujarati: ['Noto Sans Gujarati', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50:  '#eff6ff',
          100: '#dbeafe',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          900: '#1e3a8a',
        },
        severity: {
          'green-bg': '#f0fdf4',
          'yellow-bg': '#fffbeb',
          'red-bg':    '#fef2f2',
        },
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.5rem' },
      boxShadow: {
        card: '0 1px 3px 0 rgb(0 0 0 / .06), 0 1px 2px -1px rgb(0 0 0 / .04)',
        'card-md': '0 4px 12px -2px rgb(0 0 0 / .08), 0 2px 4px -2px rgb(0 0 0 / .04)',
        glow: '0 0 0 4px rgb(59 130 246 / .15)',
        'glow-red': '0 0 0 4px rgb(239 68 68 / .15)',
      },
      animation: {
        'fade-in':    'fadeIn .35s ease both',
        'slide-up':   'slideUp .35s cubic-bezier(.16,1,.3,1) both',
        'pulse-ring': 'pulseRing 1.8s ease-in-out infinite',
        'breath':     'breath 3s ease-in-out infinite',
        'spin-slow':  'spin 3s linear infinite',
      },
      keyframes: {
        fadeIn:    { from: { opacity: '0' }, to: { opacity: '1' } },
        slideUp:   { from: { opacity: '0', transform: 'translateY(16px)' }, to: { opacity: '1', transform: 'none' } },
        pulseRing: {
          '0%':   { boxShadow: '0 0 0 0 rgba(239,68,68,.7)' },
          '70%':  { boxShadow: '0 0 0 12px rgba(239,68,68,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(239,68,68,0)' },
        },
        breath: {
          '0%, 100%': { transform: 'scale(1)',    opacity: '.85' },
          '50%':      { transform: 'scale(1.05)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
}
