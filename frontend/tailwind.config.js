/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        saffron: '#FF7A1A',
        indigo: '#2B2D6E',
        teal: '#14B8A6',
        cream: '#FFF8EF',
      },
      fontFamily: {
        heading: ['Baloo 2', 'Noto Sans Devanagari', 'sans-serif'],
        body: ['Inter', 'Noto Sans Devanagari', 'sans-serif'],
      },
      boxShadow: { card: '0 16px 48px rgba(43, 45, 110, 0.08)' },
      borderRadius: { '4xl': '2rem' },
    },
  },
  plugins: [],
};
