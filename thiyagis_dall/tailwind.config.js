/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fredoka"', '"Nunito"', 'system-ui', 'sans-serif'],
        sans: ['"Nunito"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
      colors: {
        forest: {
          50: '#f3f8ef',
          100: '#e2eed8',
          300: '#a9cc8d',
          500: '#648f48',
          700: '#355427',
          900: '#162411',
          950: '#0b1409',
        },
        maroon: {
          500: '#8a2b3c',
          600: '#6e1e2b',
          700: '#531520',
        },
        sunbeam: {
          200: '#ffeec2',
          300: '#ffdf8c',
          400: '#f8c555',
          500: '#e5a32a',
        },
      },
      boxShadow: {
        glass: '0 12px 40px rgba(8, 18, 8, 0.36), inset 0 1px 0 rgba(255, 250, 232, 0.16)',
        'mic-glow': '0 0 0 8px rgba(248, 197, 85, 0.16), 0 12px 32px rgba(10, 24, 10, 0.45)',
      },
    },
  },
  plugins: [],
};
