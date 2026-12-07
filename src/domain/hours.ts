/**
 * Opening hours as data (the human-readable lines in locations.ts stay for display), so the
 * site can say "aberto agora" honestly. All times are Curitiba local time (UTC-3, no DST).
 */

export interface DayHours {
  /** "HH:MM", 24h. */
  readonly open: string;
  readonly close: string;
}

/** Index 0 = Sunday … 6 = Saturday (same as `Date#getDay`). `null` = closed all day. */
export type WeekHours = readonly [
  DayHours | null,
  DayHours | null,
  DayHours | null,
  DayHours | null,
  DayHours | null,
  DayHours | null,
  DayHours | null,
];

const range = (open: string, close: string): DayHours => ({ open, close });

export const UNIT_HOURS: Readonly<Record<string, WeekHours>> = Object.freeze({
  // Todos os dias, 11h às 21h
  batel: [range('11:00', '21:00'), range('11:00', '21:00'), range('11:00', '21:00'), range('11:00', '21:00'), range('11:00', '21:00'), range('11:00', '21:00'), range('11:00', '21:00')],
  // Segunda a sábado, 10h às 22h; domingo, 12h às 20h
  barigui: [range('12:00', '20:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00')],
  // Todos os dias, 10h às 22h
  mueller: [range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00'), range('10:00', '22:00')],
});

const WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;

export interface LocalTime {
  /** 0 = Sunday … 6 = Saturday. */
  readonly day: number;
  /** Minutes since local midnight. */
  readonly minutes: number;
}

const formatter =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
    : null;

export function localTime(date: Date): LocalTime {
  if (!formatter) return { day: date.getUTCDay(), minutes: date.getUTCHours() * 60 + date.getUTCMinutes() };
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return {
    day: WEEKDAY_INDEX[get('weekday')] ?? 0,
    minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')),
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

/** "22h" or "22h30". */
export function formatHour(hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

export interface OpenStatus {
  readonly open: boolean;
  /** Closing time of today's service, while open. */
  readonly closesAt?: string;
  /** Next opening, while closed. */
  readonly nextOpen?: { readonly dayOffset: number; readonly day: number; readonly time: string };
  /** Short sentence for pills and cards. */
  readonly label: string;
}

export function openStatus(week: WeekHours, now: LocalTime): OpenStatus {
  const today = week[now.day];
  if (today && now.minutes >= toMinutes(today.open) && now.minutes < toMinutes(today.close)) {
    return { open: true, closesAt: today.close, label: `Aberto até ${formatHour(today.close)}` };
  }
  for (let offset = 0; offset < 8; offset += 1) {
    const day = (now.day + offset) % 7;
    const hours = week[day];
    if (!hours) continue;
    if (offset === 0 && now.minutes >= toMinutes(hours.open)) continue; // already closed for today
    const nextOpen = { dayOffset: offset, day, time: hours.open };
    const when =
      offset === 0 ? 'hoje' : offset === 1 ? 'amanhã' : (WEEKDAY_NAMES[day] ?? '');
    return { open: false, nextOpen, label: `Fechado, abre ${when} às ${formatHour(hours.open)}` };
  }
  return { open: false, label: 'Fechado' };
}

/** Status of the whole network: open if any unit is, otherwise when the first one opens. */
export function networkStatus(now: LocalTime, units: Readonly<Record<string, WeekHours>> = UNIT_HOURS): OpenStatus {
  const statuses = Object.values(units).map((week) => openStatus(week, now));
  const open = statuses.filter((s) => s.open);
  if (open.length > 0) {
    const latest = open.reduce((a, b) => (toMinutes(b.closesAt!) > toMinutes(a.closesAt!) ? b : a));
    return latest;
  }
  const upcoming = statuses
    .filter((s) => s.nextOpen)
    .sort(
      (a, b) =>
        a.nextOpen!.dayOffset * 1440 + toMinutes(a.nextOpen!.time) -
        (b.nextOpen!.dayOffset * 1440 + toMinutes(b.nextOpen!.time))
    );
  return upcoming[0] ?? { open: false, label: 'Fechado' };
}
