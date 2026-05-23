import type { Config } from "tailwindcss";

/**
 * Tailwind CSS v3 theme extension for @mediloop/dashboard.
 * Spread into `theme.extend` — does not replace existing shadcn tokens.
 */
export const mediloopThemeExtend: NonNullable<Config["theme"]>["extend"] = {
  colors: {
    ml: {
      teal: {
        50: "rgb(var(--ml-teal-50) / <alpha-value>)",
        100: "rgb(var(--ml-teal-100) / <alpha-value>)",
        400: "rgb(var(--ml-teal-400) / <alpha-value>)",
        500: "rgb(var(--ml-teal-500) / <alpha-value>)",
        600: "rgb(var(--ml-teal-600) / <alpha-value>)",
        700: "rgb(var(--ml-teal-700) / <alpha-value>)",
      },
      cyan: {
        400: "rgb(var(--ml-cyan-400) / <alpha-value>)",
        500: "rgb(var(--ml-cyan-500) / <alpha-value>)",
        600: "rgb(var(--ml-cyan-600) / <alpha-value>)",
        700: "rgb(var(--ml-cyan-700) / <alpha-value>)",
      },
      violet: {
        500: "rgb(var(--ml-violet-500) / <alpha-value>)",
        600: "rgb(var(--ml-violet-600) / <alpha-value>)",
        700: "rgb(var(--ml-violet-700) / <alpha-value>)",
      },
      pink: {
        500: "rgb(var(--ml-pink-500) / <alpha-value>)",
        600: "rgb(var(--ml-pink-600) / <alpha-value>)",
      },
      navy: "rgb(var(--ml-navy) / <alpha-value>)",
      ink: "rgb(var(--ml-ink) / <alpha-value>)",
      gray: {
        50: "rgb(var(--ml-gray-50) / <alpha-value>)",
        100: "rgb(var(--ml-gray-100) / <alpha-value>)",
        200: "rgb(var(--ml-gray-200) / <alpha-value>)",
        300: "rgb(var(--ml-gray-300) / <alpha-value>)",
        400: "rgb(var(--ml-gray-400) / <alpha-value>)",
        500: "rgb(var(--ml-gray-500) / <alpha-value>)",
        600: "rgb(var(--ml-gray-600) / <alpha-value>)",
        700: "rgb(var(--ml-gray-700) / <alpha-value>)",
        800: "rgb(var(--ml-gray-800) / <alpha-value>)",
        900: "rgb(var(--ml-gray-900) / <alpha-value>)",
      },
      success: "rgb(var(--ml-status-success) / <alpha-value>)",
      warning: "rgb(var(--ml-status-warning) / <alpha-value>)",
      error: "rgb(var(--ml-status-error) / <alpha-value>)",
      info: "rgb(var(--ml-status-info) / <alpha-value>)",
      catalog: {
        price: "rgb(var(--ml-catalog-price) / <alpha-value>)",
        focus: "rgb(var(--ml-catalog-focus) / <alpha-value>)",
        hover: "rgb(var(--ml-catalog-hover) / <alpha-value>)",
      },
    },
  },
  boxShadow: {
    "ml-sm": "var(--ml-shadow-sm)",
    "ml-card": "var(--ml-shadow-card)",
    "ml-elevated": "var(--ml-shadow-elevated)",
    "ml-header": "var(--ml-shadow-header)",
    "ml-bubble": "var(--ml-shadow-bubble)",
    "ml-dropdown": "var(--ml-shadow-dropdown)",
    "ml-brand-glow": "var(--ml-shadow-brand-glow)",
  },
  borderRadius: {
    "ml-sm": "var(--ml-radius-sm)",
    "ml-md": "var(--ml-radius-md)",
    "ml-lg": "var(--ml-radius-lg)",
    "ml-xl": "var(--ml-radius-xl)",
    "ml-2xl": "var(--ml-radius-2xl)",
    "ml-3xl": "var(--ml-radius-3xl)",
    "ml-pill": "var(--ml-radius-pill)",
  },
  fontSize: {
    "ml-xs": "var(--ml-text-xs)",
    "ml-sm": "var(--ml-text-sm)",
    "ml-base": "var(--ml-text-base)",
    "ml-lg": "var(--ml-text-lg)",
    "ml-xl": "var(--ml-text-xl)",
    "ml-2xl": "var(--ml-text-2xl)",
    "ml-3xl": "var(--ml-text-3xl)",
    "ml-4xl": "var(--ml-text-4xl)",
  },
  backgroundImage: {
    "ml-gradient-brand": "var(--ml-gradient-brand)",
    "ml-gradient-hero-light": "var(--ml-gradient-hero-light)",
    "ml-gradient-marketplace": "var(--ml-gradient-marketplace)",
    "ml-gradient-feature-teal": "var(--ml-gradient-feature-teal)",
    "ml-gradient-feature-blue": "var(--ml-gradient-feature-blue)",
    "ml-gradient-feature-green": "var(--ml-gradient-feature-green)",
    "ml-gradient-feature-purple": "var(--ml-gradient-feature-purple)",
  },
};

/** Full partial preset for `presets: [...]` if desired. */
const mediloopDesignTokensPreset: Partial<Config> = {
  theme: {
    extend: mediloopThemeExtend,
  },
};

export default mediloopDesignTokensPreset;
