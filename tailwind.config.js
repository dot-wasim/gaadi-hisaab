/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Baloo 2"', 'system-ui', 'sans-serif'],
        body: ['Mukta', 'system-ui', 'sans-serif']
      },
      colors: {
        plate: '#f5c400',
        asphalt: '#202a30',
        good: '#0f7a4f',
        bad: '#b3261e'
      }
    }
  },
  plugins: []
};
