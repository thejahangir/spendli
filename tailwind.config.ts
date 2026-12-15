import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#FFFFFF",
        surface: "#F8F9FA",
        foreground: "#000000",
        primary: {
          DEFAULT: "#390099",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#9e0059",
          foreground: "#FFFFFF",
        },
        danger: {
          DEFAULT: "#ff0054",
          foreground: "#FFFFFF",
        },
        border: "#E5E7EB",
        input: "#D1D5DB",
        ring: "#390099",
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
