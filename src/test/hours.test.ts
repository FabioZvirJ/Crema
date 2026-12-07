import { describe, expect, it } from 'vitest';
import {
  UNIT_HOURS,
  formatHour,
  localTime,
  networkStatus,
  openStatus,
  type WeekHours,
} from '@/domain/hours';

const day = { open: '11:00', close: '22:00' };
/** Closed on Sunday and Monday. */
const TUESDAY_TO_SATURDAY: WeekHours = [null, null, day, day, day, day, day];

/** Builds a Date for a Curitiba wall-clock moment (UTC-3, no DST). 2026-12-07 is a Monday. */
function curitiba(day: 'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab', hhmm: string): Date {
  const dayOfMonth = { seg: 7, ter: 8, qua: 9, qui: 10, sex: 11, sab: 12, dom: 13 }[day];
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2026, 11, dayOfMonth, h! + 3, m!));
}

describe('localTime', () => {
  it('reads weekday and minutes in Curitiba time, not the machine zone', () => {
    expect(localTime(curitiba('ter', '11:30'))).toEqual({ day: 2, minutes: 11 * 60 + 30 });
    // 01:00 UTC on Wednesday is still Tuesday night in Curitiba
    expect(localTime(new Date(Date.UTC(2026, 11, 9, 1, 0)))).toEqual({ day: 2, minutes: 22 * 60 });
  });
});

describe('formatHour', () => {
  it('drops the minutes when they are zero', () => {
    expect(formatHour('22:00')).toBe('22h');
    expect(formatHour('08:30')).toBe('8h30');
  });
});

describe('openStatus', () => {
  const week = TUESDAY_TO_SATURDAY;

  it('is open during service and says when it closes', () => {
    const status = openStatus(week, localTime(curitiba('qua', '15:00')));
    expect(status.open).toBe(true);
    expect(status.label).toBe('Aberto até 22h');
  });

  it('opens exactly on the opening minute and closes exactly on the closing minute', () => {
    expect(openStatus(week, localTime(curitiba('qua', '11:00'))).open).toBe(true);
    expect(openStatus(week, localTime(curitiba('qua', '10:59'))).open).toBe(false);
    expect(openStatus(week, localTime(curitiba('qua', '21:59'))).open).toBe(true);
    expect(openStatus(week, localTime(curitiba('qua', '22:00'))).open).toBe(false);
  });

  it('says "hoje" before opening, and "amanhã" after closing', () => {
    expect(openStatus(week, localTime(curitiba('qua', '09:00'))).label).toBe('Fechado, abre hoje às 11h');
    expect(openStatus(week, localTime(curitiba('qua', '23:00'))).label).toBe('Fechado, abre amanhã às 11h');
  });

  it('skips closed days', () => {
    expect(openStatus(week, localTime(curitiba('sab', '23:00'))).label).toBe('Fechado, abre terça às 11h');
    expect(openStatus(week, localTime(curitiba('seg', '12:00'))).open).toBe(false);
  });

  it('uses the Sunday hours of Barigui (12h às 20h)', () => {
    const barigui = UNIT_HOURS.barigui!;
    expect(openStatus(barigui, localTime(curitiba('dom', '11:00'))).open).toBe(false);
    expect(openStatus(barigui, localTime(curitiba('dom', '12:00'))).label).toBe('Aberto até 20h');
    expect(openStatus(barigui, localTime(curitiba('dom', '20:00'))).open).toBe(false);
  });
});

describe('networkStatus', () => {
  it('is open while any unit is, using the latest closing time', () => {
    // Sunday 20:30: Batel open until 21h, Barigui closed (20h), Mueller open until 22h
    const status = networkStatus(localTime(curitiba('dom', '20:30')));
    expect(status.open).toBe(true);
    expect(status.label).toBe('Aberto até 22h');
  });

  it('reports the first unit to open when everything is closed', () => {
    const status = networkStatus(localTime(curitiba('seg', '23:30')));
    expect(status.open).toBe(false);
    expect(status.label).toBe('Fechado, abre amanhã às 10h');
  });
});
