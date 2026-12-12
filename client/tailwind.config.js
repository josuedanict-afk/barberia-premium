const semantic = (token, fallback) => {
  const color = fallback ? `var(--${token}, rgb(var(--color-${fallback})))` : `var(--${token})`;
  return `color-mix(in srgb, ${color} calc(<alpha-value> * 100%), transparent)`;
};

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
        background: semantic("background", "bg"),
        foreground: semantic("foreground", "text"),
        card: semantic("card", "card"),
        surface: semantic("surface", "surface"),
        muted: semantic("muted", "muted"),
        accent: semantic("accent", "accent"),
        border: semantic("border", "border"),
        "accent-gold": semantic("accent-gold"),
        "accent-whiskey": semantic("accent-whiskey"),
        "accent-oxblood": semantic("accent-oxblood"),
        "accent-sage": semantic("accent-sage"),
        "accent-terracotta": semantic("accent-terracotta"),
        "on-gold": semantic("on-gold"),
        line: "rgb(var(--color-border) / <alpha-value>)",
        positive: semantic("positive", "positive"),
        negative: semantic("negative", "negative"),
        "photo-surface": semantic("photo-surface"),
        "photo-foreground": semantic("photo-foreground"),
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
        sans: ["Lato", "sans-serif"],
        editorial: ["Playfair Display", "Georgia", "serif"]
      }
    }
  },
  plugins: []
};
