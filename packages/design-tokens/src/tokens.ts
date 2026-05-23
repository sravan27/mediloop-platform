/**
 * Canonical Mediloop design tokens (source of truth).
 * Website marketing UI is the visual reference; dashboard adopts gradually.
 */

export const mediloopColors = {
  brand: {
    teal: {
      50: "#f0fdfa",
      100: "#ccfbf1",
      400: "#2dd4bf",
      500: "#14b8a6",
      600: "#0d9488",
      700: "#0f766e",
    },
    cyan: {
      400: "#22d3ee",
      500: "#06b6d4",
      600: "#0891b2",
      700: "#0e7490",
    },
    violet: {
      500: "#8b5cf6",
      600: "#7c3aed",
      700: "#6d28d9",
    },
    pink: {
      500: "#ec4899",
      600: "#db2777",
    },
    navy: "#061a3a",
    ink: "#0f172a",
    white: "#ffffff",
  },
  neutral: {
    50: "#f9fafb",
    100: "#f3f4f6",
    200: "#e5e7eb",
    300: "#d1d5db",
    400: "#9ca3af",
    500: "#6b7280",
    600: "#4b5563",
    700: "#374151",
    800: "#1f2937",
    900: "#111827",
  },
  status: {
    success: "#009b73",
    successMuted: "#059669",
    warning: "#f59e0b",
    error: "#d4183d",
    info: "#06b6d4",
  },
  catalog: {
    price: "#0d9488",
    focusRing: "#14b8a6",
    hoverSurface: "#f0fdfa",
  },
} as const;

export const mediloopGradients = {
  brand: "linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)",
  brandHover: "linear-gradient(135deg, #0d9488 0%, #0891b2 100%)",
  heroLight: "linear-gradient(135deg, #f0fdfa 0%, #ecfeff 100%)",
  marketplace: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)",
  featureTeal: "linear-gradient(to bottom right, #2dd4bf, #06b6d4)",
  featureBlue: "linear-gradient(to bottom right, #60a5fa, #6366f1)",
  featureGreen: "linear-gradient(to bottom right, #34d399, #14b8a6)",
  featurePurple: "linear-gradient(to bottom right, #c084fc, #ec4899)",
  footer: "linear-gradient(to bottom right, #111827, #1f2937, #111827)",
} as const;

export const mediloopRadius = {
  sm: "0.375rem",
  md: "0.5rem",
  lg: "0.625rem",
  xl: "0.75rem",
  "2xl": "1rem",
  "3xl": "1.5rem",
  pill: "9999px",
} as const;

export const mediloopShadows = {
  sm: "0 1px 2px rgba(15, 23, 42, 0.05)",
  card: "0 10px 24px rgba(15, 23, 42, 0.06)",
  elevated: "0 16px 40px rgba(15, 23, 42, 0.08)",
  header: "0 10px 28px rgba(15, 23, 42, 0.06)",
  bubble: "0 10px 26px rgba(15, 23, 42, 0.07)",
  dropdown: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
  brandGlow: "0 12px 26px rgba(20, 184, 166, 0.28)",
} as const;

export const mediloopSpacing = {
  0: "0",
  1: "0.25rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  8: "2rem",
  10: "2.5rem",
  12: "3rem",
  16: "4rem",
  20: "5rem",
  24: "6rem",
} as const;

export const mediloopTypography = {
  fontFamily: {
    sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  fontSize: {
    xs: "0.75rem",
    sm: "0.875rem",
    base: "1rem",
    lg: "1.125rem",
    xl: "1.25rem",
    "2xl": "1.5rem",
    "3xl": "1.875rem",
    "4xl": "2.25rem",
    "5xl": "3rem",
    "6xl": "3.75rem",
  },
  fontWeight: {
    normal: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
  },
  lineHeight: {
    tight: "1.25",
    normal: "1.5",
    relaxed: "1.625",
  },
} as const;

export const mediloopButtons = {
  primary: {
    background: mediloopGradients.brand,
    backgroundHover: mediloopGradients.brandHover,
    text: mediloopColors.brand.white,
    radius: mediloopRadius.xl,
  },
  secondary: {
    background: mediloopColors.neutral[100],
    text: mediloopColors.brand.ink,
    radius: mediloopRadius.lg,
  },
  marketplace: {
    background: mediloopGradients.marketplace,
    text: mediloopColors.brand.white,
    radius: mediloopRadius.xl,
  },
} as const;

export const mediloopCards = {
  background: mediloopColors.brand.white,
  border: mediloopColors.neutral[200],
  radius: mediloopRadius["2xl"],
  shadow: mediloopShadows.card,
  shadowElevated: mediloopShadows.elevated,
} as const;

export const mediloopDesignTokens = {
  colors: mediloopColors,
  gradients: mediloopGradients,
  radius: mediloopRadius,
  shadows: mediloopShadows,
  spacing: mediloopSpacing,
  typography: mediloopTypography,
  buttons: mediloopButtons,
  cards: mediloopCards,
} as const;

export type MediloopDesignTokens = typeof mediloopDesignTokens;
