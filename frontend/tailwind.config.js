/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          950: "#0d0d10",
          900: "#131316",
          800: "#1a1a1f",
          700: "#232329",
          600: "#2e2e36",
        },
        accent: {
          500: "#f08a67",
          600: "#dc6544",
        },
      },
    },
  },
  plugins: [],
};
