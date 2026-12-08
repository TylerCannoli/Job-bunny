/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        graphite: { 950: "#0b0f14", 900: "#11161d", 800: "#1a212b", 700: "#242d39", 600: "#2f3a49", 500: "#4a5568" },
        bunny: { cyan: "#38e8ff", blue: "#2a9df4", glow: "#7cf4ff" },
      },
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
      boxShadow: { glow: "0 0 18px rgba(56,232,255,.45)" },
    },
  },
  plugins: [],
};
