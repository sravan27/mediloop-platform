
import { type Config } from "tailwindcss";
import { mediloopThemeExtend } from "@mediloop/design-tokens/tailwind/preset-v3";

export default {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
    '../../packages/catalog-ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      ...(mediloopThemeExtend ?? {}),
      colors: {
        ...(mediloopThemeExtend?.colors ?? {}),
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        mediloop: {
          /** Messages demo brand violet (#5B21FF). */
          purple: "#5B21FF",
          green: "#009B73",
          navy: "#061A3A",
          ink: "#0f172a",
        },
      },
      boxShadow: {
        "mediloop-float": "0 10px 24px rgba(15, 23, 42, 0.06)",
        "mediloop-elevated": "0 16px 40px rgba(15, 23, 42, 0.08)",
        "mediloop-header": "0 10px 28px rgba(15, 23, 42, 0.06)",
        "mediloop-bubble": "0 10px 26px rgba(15, 23, 42, 0.07)",
        "mediloop-chrome": "0 10px 26px rgba(15, 23, 42, 0.06)",
        "mediloop-input-bar": "0 16px 38px rgba(15, 23, 42, 0.10)",
        "mediloop-send": "0 12px 26px rgba(91, 33, 255, 0.28)",
        "mediloop-compose": "0 14px 32px rgba(91, 33, 255, 0.28)",
        /** Messages demo card shadow */
        "mediloop-demo-lg": "0 16px 40px rgba(15, 23, 42, 0.08)",
        "mediloop-demo-search": "0 8px 24px rgba(15, 23, 42, 0.06)",
        "mediloop-tab-active": "0 8px 22px rgba(15, 23, 42, 0.08)",
        "mediloop-active-thread": "inset 4px 0 0 #5B21FF",
      },
      borderRadius: {
        ...(mediloopThemeExtend?.borderRadius ?? {}),
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
