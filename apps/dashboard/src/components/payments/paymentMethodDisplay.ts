import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";

export function brandLabel(brand: string | null): string {
  if (!brand) return "Card";
  const normalized = brand.toLowerCase();
  if (normalized === "visa") return "Visa";
  if (normalized === "mastercard") return "Mastercard";
  if (normalized === "amex" || normalized === "american express") return "Amex";
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

export function formatExpiry(
  expMonth: number | null,
  expYear: number | null,
): string {
  const month = expMonth != null ? String(expMonth).padStart(2, "0") : "??";
  const year = expYear != null ? String(expYear).slice(-2) : "??";
  return `${month}/${year}`;
}

export function maskedPan(last4: string | null): string {
  const digits = last4?.trim() || "????";
  return `•••• •••• •••• ${digits}`;
}

export type CardBrandStyle = {
  gradient: string;
  accent: string;
  chip: string;
  logoClass: string;
};

export function cardBrandStyle(brand: string | null): CardBrandStyle {
  const normalized = brand?.toLowerCase() ?? "";
  if (normalized === "visa") {
    return {
      gradient: "from-[#1a1f71] via-[#2d4db5] to-[#4f8cff]",
      accent: "text-white/90",
      chip: "bg-amber-200/90",
      logoClass: "font-bold italic tracking-tight",
    };
  }
  if (normalized === "mastercard") {
    return {
      gradient: "from-[#eb001b] via-[#f79e1b] to-[#ff5f00]",
      accent: "text-white/90",
      chip: "bg-amber-100/90",
      logoClass: "font-semibold tracking-wide",
    };
  }
  if (normalized === "amex" || normalized === "american express") {
    return {
      gradient: "from-[#006fcf] via-[#009cde] to-[#00c4ff]",
      accent: "text-white/90",
      chip: "bg-slate-100/90",
      logoClass: "font-bold tracking-wider",
    };
  }
  return {
    gradient: "from-violet-600 via-purple-600 to-indigo-700",
    accent: "text-white/90",
    chip: "bg-amber-200/90",
    logoClass: "font-semibold",
  };
}

export function cardholderName(
  method: PatientPaymentMethod,
  fallback: string,
): string {
  return (method.billingName?.trim() || fallback).toUpperCase();
}
