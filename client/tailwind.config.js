/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#071C17",
        canvas: "rgb(var(--background-rgb) / <alpha-value>)",
        sidebar: "rgb(var(--sidebar-rgb) / <alpha-value>)",
        surface: "rgb(var(--surface-rgb) / <alpha-value>)",
        "surface-elevated": "rgb(var(--surface-elevated-rgb) / <alpha-value>)",
        brand: "rgb(var(--primary-rgb) / <alpha-value>)",
        "brand-hover": "rgb(var(--primary-hover-rgb) / <alpha-value>)",
        accent: "rgb(var(--accent-rgb) / <alpha-value>)",
        ai: "rgb(var(--ai-accent-rgb) / <alpha-value>)",
        mint: "#10b981",
        champagne: {
          100: "#F7EEDB",
          200: "#EEDDB8",
          300: "#DCC18A",
          400: "#C9A96E",
          500: "#A47B20",
          600: "#806018",
        },
        violet: {
          50: "rgb(var(--surface-elevated-rgb) / <alpha-value>)",
          100: "rgb(var(--surface-elevated-rgb) / <alpha-value>)",
          200: "#B7D9C7",
          300: "#8FC5A8",
          400: "#5BAE80",
          500: "#278F5B",
          600: "rgb(var(--primary-rgb) / <alpha-value>)",
          700: "rgb(var(--primary-hover-rgb) / <alpha-value>)",
          800: "#07533D",
          900: "#073E30",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 10px 30px rgba(20, 37, 28, 0.055)",
      },
      borderRadius: {
        xl: "var(--radius-button)",
        "2xl": "var(--radius-card)",
      },
    },
  },
  plugins: [],
};
