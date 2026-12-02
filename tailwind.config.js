/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "SF Pro Display", "Segoe UI", "Helvetica Neue", "sans-serif"],
        display: ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "SF Pro Text", "Segoe UI", "Helvetica Neue", "sans-serif"],
        mono: ["ui-monospace", "SF Mono", "Menlo", "Consolas", "monospace"],
      },
      colors: {
        brand: {
          50: "#f0f7f2",
          100: "#d9ebde",
          200: "#b3d7bd",
          300: "#86bd95",
          400: "#5aa072",
          500: "#1f6b3e",
          600: "#195730",
          700: "#134326",
          800: "#0d301a",
          900: "#061c0e",
        },
      },
    },
  },
  plugins: [],
}
