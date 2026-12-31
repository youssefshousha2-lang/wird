/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        wird: {
          bg: 'var(--wird-bg)',
          surface: 'var(--wird-surface)',
          surfaceAlt: 'var(--wird-surface-alt)',
          border: 'var(--wird-border)',
          text: 'var(--wird-text)',
          muted: 'var(--wird-muted)',
          emerald: 'var(--wird-emerald)',
          emeraldHover: 'var(--wird-emerald-hover)',
          emeraldSoft: 'var(--wird-emerald-soft)',
          gold: 'var(--wird-gold)',
          goldSoft: 'var(--wird-gold-soft)',
          danger: 'var(--wird-danger)',
          dangerSoft: 'var(--wird-danger-soft)',
          amber: 'var(--wird-amber)',
          amberSoft: 'var(--wird-amber-soft)',
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', '"Noto Sans Arabic"', 'Tahoma', 'sans-serif'],
        quran: ['"Amiri Quran"', '"Amiri"', '"Noto Naskh Arabic"', 'serif'],
        naskh: ['"Noto Naskh Arabic"', '"Amiri"', 'serif'],
      },
      boxShadow: {
        calm: '0 1px 2px rgba(15, 76, 58, 0.04), 0 8px 24px rgba(15, 76, 58, 0.05)',
        elevated: '0 2px 6px rgba(15, 76, 58, 0.06), 0 16px 40px rgba(15, 76, 58, 0.08)',
      },
    },
  },
  plugins: [],
};
