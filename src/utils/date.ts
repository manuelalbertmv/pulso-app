/**
 * Utilidades de fechas y horas en español para PULSO.
 * Todas las operaciones respetan la zona horaria local del dispositivo.
 */

const SPANISH_WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SPANISH_WEEKDAYS_FULL = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];
const SPANISH_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function toLocalDateIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateIso(dateIso: string): Date {
  const clean = dateIso.slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function parseTimeHHMM(timeStr: string): { hours: number; minutes: number } {
  const [hRaw, mRaw] = timeStr.split(':');
  const hours = Math.min(23, Math.max(0, Number(hRaw) || 0));
  const minutes = Math.min(59, Math.max(0, Number(mRaw) || 0));
  return { hours, minutes };
}

export function formatTimeHHMM(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatDateSpanishLong(date: Date = new Date()): string {
  const weekday = SPANISH_WEEKDAYS_FULL[date.getDay()];
  const day = date.getDate();
  const month = SPANISH_MONTHS[date.getMonth()];
  return `${weekday}, ${day} de ${month}`;
}

export function formatDateSpanishShort(dateIso: string | null): string {
  if (!dateIso) return 'Sin fecha';
  const target = parseLocalDateIso(dateIso);
  const todayIso = toLocalDateIso();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const normalized = toLocalDateIso(target);
  if (normalized === todayIso) return 'Hoy';
  if (normalized === toLocalDateIso(tomorrow)) return 'Mañana';
  if (normalized === toLocalDateIso(yesterday)) return 'Ayer';

  const day = target.getDate();
  const monthShort = SPANISH_MONTHS[target.getMonth()].slice(0, 3);
  return `${day} ${monthShort}`;
}

export function getSpanishGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export function isOverdue(
  dueDate: string | null,
  status: string,
  now: Date = new Date(),
  scheduledTime?: string | null
): boolean {
  if (!dueDate) return false;
  if (status === 'completed' || status === 'cancelled') return false;

  const target = parseLocalDateIso(dueDate);
  if (scheduledTime) {
    const { hours, minutes } = parseTimeHHMM(scheduledTime);
    target.setHours(hours, minutes, 0, 0);
    return target.getTime() < now.getTime();
  }

  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );
  return target.getTime() < todayStart.getTime();
}

export function isDueToday(dueDate: string | null, now: Date = new Date()): boolean {
  if (!dueDate) return false;
  return dueDate.slice(0, 10) === toLocalDateIso(now);
}

export function getWeekdayShortSpanish(dayIndex: number): string {
  return SPANISH_WEEKDAYS_SHORT[dayIndex] ?? '';
}

export function getMonthTitleSpanish(year: number, monthIndex: number): string {
  const month = SPANISH_MONTHS[monthIndex] ?? '';
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

export function getStartOfWeek(date: Date = new Date()): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Semana inicia lunes (1)
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getMonthCalendarMatrix(year: number, monthIndex: number): Date[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startDayOfWeek = firstDay.getDay(); // 0=Dom..6=Sab
  const offset = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1; // Lunes = 0
  const start = addDays(firstDay, -offset);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    cells.push(addDays(start, i));
  }
  return cells;
}

export function formatIsoTimeLocal(iso: string): string {
  const d = new Date(iso);
  return formatTimeHHMM(d.getHours(), d.getMinutes());
}
