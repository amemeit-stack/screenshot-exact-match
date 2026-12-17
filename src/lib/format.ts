import { parseD, type Unit } from "./planner";

export const WEEKDAYS = ["Neděle", "Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota"];

/** Místní datum YYYY-MM-DD jako „17. 12.“ */
export function fmtDate(s: string): string {
  const d = parseD(s);
  return `${d.getDate()}. ${d.getMonth() + 1}.`;
}

export function weekday(s: string): string {
  return WEEKDAYS[parseD(s).getDay()] ?? "";
}

export function kc(n: number): string {
  return `${Math.round(n).toLocaleString("cs-CZ")} Kč`;
}

export function price(n: number): string {
  return `${n.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kč`;
}

export function amount(n: number, unit: Unit | string): string {
  const v = unit === "ks" ? Math.round(n * 10) / 10 : Math.round(n);
  return `${v.toLocaleString("cs-CZ")} ${unit}`;
}
