import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primario: {
          DEFAULT: "var(--color-primario)",
          hex: "#084C83",
        },
        acento: {
          DEFAULT: "var(--color-acento)",
          hex: "#F5A623",
        },
        peligro: {
          DEFAULT: "var(--color-peligro)",
          hex: "#BA2D33",
        },
        fondo: "var(--color-fondo)",
        tarjeta: "var(--color-tarjeta)",
      },
    },
  },
  plugins: [],
};

export default config;
