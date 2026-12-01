import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        admin: {
          primary: "rgb(var(--palette-admin-primary-rgb) / <alpha-value>)",
          "primary-hover": "var(--palette-admin-primary-hover)",
          "primary-soft": "rgb(var(--palette-admin-primary-soft-rgb) / <alpha-value>)",
          secondary: "rgb(var(--palette-admin-secondary-rgb) / <alpha-value>)",
          "secondary-hover": "var(--palette-admin-secondary-hover)",
          "secondary-soft": "rgb(var(--palette-admin-secondary-soft-rgb) / <alpha-value>)",
          tertiary: "rgb(var(--palette-admin-tertiary-rgb) / <alpha-value>)",
          "tertiary-hover": "var(--palette-admin-tertiary-hover)",
          "tertiary-soft": "rgb(var(--palette-admin-tertiary-soft-rgb) / <alpha-value>)",
          neutral: "rgb(var(--palette-admin-neutral-rgb) / <alpha-value>)",
          "neutral-muted": "rgb(var(--palette-admin-neutral-muted-rgb) / <alpha-value>)",
          surface: "rgb(var(--palette-admin-surface-rgb) / <alpha-value>)",
          border: "var(--palette-admin-border)",
          "border-soft": "var(--palette-admin-border-soft)",
          text: "var(--palette-admin-text)",
          "text-muted": "var(--palette-admin-text-muted)",
          success: "var(--palette-admin-success)",
          "success-hover": "var(--palette-admin-success-hover)",
          whatsapp: "var(--palette-admin-whatsapp)",
          "whatsapp-hover": "var(--palette-admin-whatsapp-hover)",
        },
        forest: { 50: "#eff8f2", 100: "#d9eee0", 600: "#21804a", 700: "#17633a", 900: "#123d29" },
        cream: "#fbfaf6"
      },
      boxShadow: {
        soft: "0 16px 50px rgba(34, 57, 43, .08)",
        "admin-login": "0 20px 56px rgb(var(--palette-admin-tertiary-rgb) / 0.15)",
        "admin-login-icon": "0 22px 55px rgb(var(--palette-admin-tertiary-rgb) / 0.12)",
      }
    }
  },
  plugins: []
};

export default config;
