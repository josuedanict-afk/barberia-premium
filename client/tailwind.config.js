/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        carbon: "#1A1A1A",
        whiskey: "#8B5A2B",
        gold: "#C9A96E",
        cream: "#F5F0E8"
      },
      fontFamily: {
        display: ["Bebas Neue", "sans-serif"],
        sans: ["Lato", "sans-serif"]
      }
    }
  },
  plugins: []
};
