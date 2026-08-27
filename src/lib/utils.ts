import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(amount: number | null | undefined, currency = "USD"): string {
  const value = Number(amount ?? 0);
  const symbols: Record<string, string> = { USD: "$", EUR: "€", KZT: "₸", RUB: "₽" };
  const symbol = symbols[currency] ?? "";
  const formatted = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
  return symbol ? `${symbol}${formatted}` : `${formatted} ${currency}`;
}

export function formatRange(
  min: number | null | undefined,
  max: number | null | undefined,
  currency = "USD",
): string {
  if (!min && !max) return "Budget not set";
  if (!min || min === max) return formatMoney(max, currency);
  if (!max) return `from ${formatMoney(min, currency)}`;
  return `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
}

export function timeAgo(input: string | Date | null | undefined): string {
  if (!input) return "";
  const date = typeof input === "string" ? new Date(input) : input;
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

export function formatDate(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Days remaining until a deadline; negative when overdue. */
export function daysUntil(input: string | null | undefined): number | null {
  if (!input) return null;
  const target = new Date(input);
  const today = new Date();
  target.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Deterministic avatar tint so users are recognisable without photos. */
export function avatarTint(seed: string | null | undefined): string {
  const palette = [
    "bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500",
    "bg-sky-500", "bg-violet-500", "bg-teal-500", "bg-orange-500",
  ];
  let hash = 0;
  for (const char of seed ?? "") hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  return palette[hash % palette.length]!;
}

export function truncate(text: string | null | undefined, length = 160): string {
  if (!text) return "";
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}
