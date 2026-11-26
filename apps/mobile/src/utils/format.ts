const pad = (n: number) => String(n).padStart(2, '0');

export function formatDate(iso: string) {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${formatDate(iso)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Polish plural: 1 pieczątka, 2-4 pieczątki, 5+ pieczątek (12-14 too) */
export function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) {
    return one;
  }
  const d = n % 10;
  const dd = n % 100;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}

export const stampsWord = (n: number) => plural(n, 'pieczątka', 'pieczątki', 'pieczątek');
