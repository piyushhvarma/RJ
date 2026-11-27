import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

function toIstCalendarParts(input: string | Date): [number, number, number] {
  const d = typeof input === 'string' ? new Date(input) : input;
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  const [y, m, day] = iso.split('-').map(Number);
  return [y, m, day];
}

export function getExactCalendarDuration(
  startInput?: string | Date | null,
  endInput: string | Date = new Date(),
): { years: number; months: number; days: number } | null {
  if (!startInput) return null;
  const startDate = typeof startInput === 'string' ? new Date(startInput) : startInput;
  const endDate = typeof endInput === 'string' ? new Date(endInput) : endInput;
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;

  const [sy, sm, sd] = toIstCalendarParts(startDate);
  const [ey, em, ed] = toIstCalendarParts(endDate);

  let years = ey - sy;
  let months = em - sm;
  let days = ed - sd;

  if (days < 0) {
    months -= 1;
    // Days in the month preceding (ey, em) in UTC (1-based em: month em-1 is previous month, day 0 is its last day)
    const prevMonthDays = new Date(Date.UTC(ey, em - 1, 0)).getUTCDate();
    days += prevMonthDays;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years < 0) {
    return { years: 0, months: 0, days: 0 };
  }

  return { years, months, days };
}

export function formatExactLoanDuration(
  startInput?: string | Date | null,
  endInput: string | Date = new Date(),
): string {
  const res = getExactCalendarDuration(startInput, endInput);
  if (!res) return '—';

  const { years, months, days } = res;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  if (days > 0 || parts.length === 0) {
    parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  }
  return parts.join(' ');
}
