export interface BusinessCalendarConfig {
  timezone?: string;
  workdays?: number[]; // 0=Sun..6=Sat, default [1,2,3,4,5]
  startHour?: number; // default 8
  endHour?: number; // default 18
  holidays?: string[]; // YYYY-MM-DD in calendar timezone or UTC
}

function getZonedParts(date: Date, timezone?: string): {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  dateStr: string;
} {
  if (!timezone || timezone === 'UTC') {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    return {
      year,
      month,
      day,
      weekday: date.getUTCDay(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);
    const minute = Number(map.minute);
    return {
      year,
      month,
      day,
      weekday: weekdayMap[map.weekday] ?? date.getUTCDay(),
      hour,
      minute,
      dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  } catch {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    return {
      year,
      month,
      day,
      weekday: date.getUTCDay(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      dateStr: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }
}

export function isWithinWorkingHours(date: Date, config?: BusinessCalendarConfig): boolean {
  const workdays = config?.workdays ?? [1, 2, 3, 4, 5];
  const startHour = config?.startHour ?? 8;
  const endHour = config?.endHour ?? 18;
  const holidays = config?.holidays ?? [];
  const p = getZonedParts(date, config?.timezone);

  if (!workdays.includes(p.weekday)) return false;
  if (holidays.includes(p.dateStr)) return false;
  const hourFloat = p.hour + p.minute / 60;
  return hourFloat >= startHour && hourFloat < endHour;
}

/**
 * Adds `minutes` to `start`, counting only business calendar minutes (timezone + holidays aware)
 * when `workingHoursOnly` is true. Always operates in UTC timestamps.
 */
export function addSlaMinutes(
  start: Date,
  minutes: number,
  workingHoursOnly: boolean,
  config?: BusinessCalendarConfig,
): Date {
  if (!workingHoursOnly) {
    return new Date(start.getTime() + minutes * 60 * 1000);
  }

  let remaining = Math.max(1, Math.round(minutes));
  const cursor = new Date(start.getTime());
  cursor.setUTCSeconds(0, 0);

  const hasCustomConfig = Boolean(
    config &&
      (config.timezone ||
        config.holidays?.length ||
        config.workdays ||
        config.startHour !== undefined ||
        config.endHour !== undefined),
  );

  if (!hasCustomConfig) {
    const WORK_START_HOUR = 8;
    const WORK_END_HOUR = 18;
    let safety = 0;
    while (remaining > 0 && safety < 60 * 24 * 30) {
      safety += 1;
      const day = cursor.getUTCDay();
      const hour = cursor.getUTCHours();

      if (day === 0 || day === 6) {
        const daysToAdd = day === 6 ? 2 : 1;
        cursor.setUTCDate(cursor.getUTCDate() + daysToAdd);
        cursor.setUTCHours(WORK_START_HOUR, 0, 0, 0);
        continue;
      }

      if (hour < WORK_START_HOUR) {
        cursor.setUTCHours(WORK_START_HOUR, 0, 0, 0);
        continue;
      }

      if (hour >= WORK_END_HOUR) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        cursor.setUTCHours(WORK_START_HOUR, 0, 0, 0);
        continue;
      }

      const endOfWorkday = new Date(cursor.getTime());
      endOfWorkday.setUTCHours(WORK_END_HOUR, 0, 0, 0);
      const minsLeftToday = Math.floor((endOfWorkday.getTime() - cursor.getTime()) / 60000);

      if (remaining <= minsLeftToday) {
        cursor.setTime(cursor.getTime() + remaining * 60000);
        remaining = 0;
      } else {
        remaining -= minsLeftToday;
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        cursor.setUTCHours(WORK_START_HOUR, 0, 0, 0);
      }
    }
    return cursor;
  }

  // Timezone + Holiday-aware minute/step advancement (15-min or 1-min steps)
  let safety = 0;
  const maxSteps = 60 * 24 * 60;
  while (remaining > 0 && safety < maxSteps) {
    safety += 1;
    if (isWithinWorkingHours(cursor, config)) {
      const step = remaining >= 15 && isWithinWorkingHours(new Date(cursor.getTime() + 14 * 60000), config) ? 15 : 1;
      cursor.setTime(cursor.getTime() + step * 60000);
      remaining -= step;
    } else {
      cursor.setTime(cursor.getTime() + 15 * 60000);
    }
  }
  return cursor;
}

/**
 * Counts working minutes between `from` and `to` (negative if `to` < `from`).
 */
export function diffSlaMinutes(
  from: Date,
  to: Date,
  workingHoursOnly: boolean,
  config?: BusinessCalendarConfig,
): number {
  if (!workingHoursOnly) {
    return Math.round((to.getTime() - from.getTime()) / 60000);
  }

  const sign = to.getTime() >= from.getTime() ? 1 : -1;
  const start = new Date(Math.min(from.getTime(), to.getTime()));
  const end = new Date(Math.max(from.getTime(), to.getTime()));

  const hasCustomConfig = Boolean(
    config &&
      (config.timezone ||
        config.holidays?.length ||
        config.workdays ||
        config.startHour !== undefined ||
        config.endHour !== undefined),
  );

  if (!hasCustomConfig) {
    const WORK_START_HOUR = 8;
    const WORK_END_HOUR = 18;
    let totalMins = 0;
    const cursor = new Date(start.getTime());
    let safety = 0;

    while (cursor.getTime() < end.getTime() && safety < 90) {
      safety += 1;
      const day = cursor.getUTCDay();
      if (day === 0 || day === 6) {
        const daysToAdd = day === 6 ? 2 : 1;
        cursor.setUTCDate(cursor.getUTCDate() + daysToAdd);
        cursor.setUTCHours(WORK_START_HOUR, 0, 0, 0);
        continue;
      }

      const workStart = new Date(cursor.getTime());
      workStart.setUTCHours(WORK_START_HOUR, 0, 0, 0);
      const workEnd = new Date(cursor.getTime());
      workEnd.setUTCHours(WORK_END_HOUR, 0, 0, 0);

      const windowStart = Math.max(cursor.getTime(), workStart.getTime());
      const windowEnd = Math.min(end.getTime(), workEnd.getTime());

      if (windowEnd > windowStart) {
        totalMins += Math.round((windowEnd - windowStart) / 60000);
      }

      cursor.setUTCDate(cursor.getUTCDate() + 1);
      cursor.setUTCHours(WORK_START_HOUR, 0, 0, 0);
    }

    return sign * totalMins;
  }

  let totalMins = 0;
  const cursor = new Date(start.getTime());
  const stepMs = 5 * 60000;
  let safety = 0;
  while (cursor.getTime() < end.getTime() && safety < 20000) {
    safety += 1;
    if (isWithinWorkingHours(cursor, config)) {
      const inc = Math.min(5, Math.round((end.getTime() - cursor.getTime()) / 60000));
      totalMins += inc;
    }
    cursor.setTime(cursor.getTime() + stepMs);
  }
  return sign * totalMins;
}
