import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#FFFFFF",
        surface: "#F8F9FA",
        foreground: "#000000",
        primary: {
          DEFAULT: "#1e96fc",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#008000",
          foreground: "#FFFFFF",
        },
        danger: {
          DEFAULT: "#c00c0c",
          foreground: "#FFFFFF",
        },
        border: "#E5E7EB",
        input: "#D1D5DB",
        ring: "#1e96fc",
      },
      borderRadius: {
        lg: "1rem",
        md: "0.75rem",
        sm: "0.5rem",
      },
    },
  },
  plugins: [],
};

export default config;
