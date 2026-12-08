import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', '"SF Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        brand: {
          50: '#f4f7f9', 100: '#e6ecf0', 200: '#cfd9e0', 300: '#a7b7c2', 400: '#8b9ca6',
          500: '#5e707b', 600: '#16242e', 700: '#0e171c', 800: '#0b141a', 900: '#081014', 950: '#050a0d',
        },
        ink: {
          50: '#f4f7f9', 100: '#e6ecf0', 200: '#d0d9df', 300: '#a7b7c2', 400: '#8b9ca6', 500: '#647580',
          600: '#495862', 700: '#2d3b44', 800: '#162229', 900: '#0e171c', 950: '#081014',
        },
      },
      borderRadius: {
        '3.5xl': '1.75rem',
        '4xl': '2rem',
      },
      boxShadow: {
        glass: '0 1px 2px 0 rgb(11 20 26 / 0.04)',
        'glass-dark': '0 1px 2px 0 rgb(0 0 0 / 0.35)',
        lift: '0 12px 32px -16px rgb(8 16 20 / 0.28)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'sheet-up': { from: { transform: 'translateY(14px)', opacity: '0' }, to: { transform: 'none', opacity: '1' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-up': 'fade-up .28s cubic-bezier(.22,1,.36,1) both',
        'fade-in': 'fade-in .22s ease-out both',
        'sheet-up': 'sheet-up .26s cubic-bezier(.22,1,.36,1) both',
        shimmer: 'shimmer 1.4s infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
