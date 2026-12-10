/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        carbon: "#1A1A1A",
        whiskey: "#8B5A2B",
        gold: "#C9A96E",
        cream: "#F5F0E8",
        background: "rgb(var(--color-bg) / <alpha-value>)",
        foreground: "rgb(var(--color-text) / <alpha-value>)",
        card: "rgb(var(--color-card) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",
        accent: "rgb(var(--color-accent) / <alpha-value>)",
        line: "rgb(var(--color-border) / <alpha-value>)",
        positive: "rgb(var(--color-positive) / <alpha-value>)",
        negative: "rgb(var(--color-negative) / <alpha-value>)",
        "photo-surface": "#1A1A1A",
        "photo-foreground": "#F5F0E8",
        "admin-bg": "rgb(var(--color-bg) / <alpha-value>)",
        "admin-text": "rgb(var(--color-text) / <alpha-value>)",
        "admin-card": "rgb(var(--color-card) / <alpha-value>)",
        "admin-muted": "rgb(var(--color-muted) / <alpha-value>)",
        "admin-border": "rgb(var(--color-border) / <alpha-value>)",
        "admin-accent": "rgb(var(--color-accent) / <alpha-value>)",
        "admin-positive": "rgb(var(--color-positive) / <alpha-value>)",
        "admin-negative": "rgb(var(--color-negative) / <alpha-value>)"
      },
      fontFamily: {
        display: ["Bebas Neue", "sans-serif"],
        sans: ["Lato", "sans-serif"]
      }
    }
  },
  plugins: []
};
