/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1d1d1f',
        clay: { DEFAULT: '#c4532f', dark: '#a8431f', soft: '#f6e3da' },
        paper: '#fbfaf7',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Apple SD Gothic Neo', 'Noto Sans KR', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
