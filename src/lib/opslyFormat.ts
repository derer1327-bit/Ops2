import type {
  IncidentLifecycleStatus,
  SlaPolicy,
  SlaState,
  Ticket,
  TicketKind,
  TicketPriority,
  TicketStatus,
} from '../types/opsly';
import {diffSlaMinutes, isWithinWorkingHours, type BusinessCalendarConfig} from './slaCalendar';

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const absMins = Math.round(Math.abs(diffMs) / 60000);
  if (absMins < 1) return 'just now';
  if (absMins < 60) return `${absMins}m ago`;
  const hours = Math.round(absMins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function computeSlaInfo(
  ticket: Ticket,
  policy?: SlaPolicy,
  calendarConfig?: BusinessCalendarConfig,
): {
  state: SlaState;
  label: string;
  countdown: string;
  isWorkingHoursClock: boolean;
  isPausedOffHours: boolean;
  calendarName: string;
  pctElapsed: number;
} {
  const workingHoursOnly = policy ? policy.workingHoursOnly : ticket.priority !== 'critical';
  const calendarName = policy
    ? policy.businessCalendar
    : workingHoursOnly
      ? 'Mon-Fri 08:00-18:00 UTC'
      : '24/7 Incident Coverage';

  if (ticket.status === 'resolved' || ticket.status === 'closed' || ticket.status === 'cancelled') {
    return {
      state: 'met',
      label: ticket.status === 'cancelled' ? 'Cancelled' : 'SLA Met',
      countdown: ticket.status === 'cancelled' ? 'Cancelled' : 'Completed',
      isWorkingHoursClock: workingHoursOnly,
      isPausedOffHours: false,
      calendarName,
      pctElapsed: 100,
    };
  }

  const pauseOnPending = policy?.pauseOnPending ?? true;
  if (ticket.status === 'waiting' && pauseOnPending) {
    return {
      state: 'paused',
      label: 'SLA Paused (Pending)',
      countdown: 'Paused · Pending',
      isWorkingHoursClock: workingHoursOnly,
      isPausedOffHours: true,
      calendarName,
      pctElapsed: 0,
    };
  }

  const now = new Date();
  const due = new Date(ticket.slaDueAt);
  const totalMins = diffSlaMinutes(now, due, workingHoursOnly, calendarConfig);
  const targetMins = policy?.resolutionMinutes || (ticket.priority === 'critical' ? 240 : 480);
  const warningThresholdPct = policy?.warningThresholdPct ?? 75;
  const elapsedPct = Math.max(
    0,
    Math.min(100, Math.round(((targetMins - totalMins) / Math.max(1, targetMins)) * 100)),
  );
  const isPausedOffHours = workingHoursOnly && !isWithinWorkingHours(now, calendarConfig);

  const absMins = Math.abs(totalMins);
  const hrs = Math.floor(absMins / 60);
  const mins = absMins % 60;
  const formatted = hrs > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;

  if (due.getTime() < now.getTime() && totalMins <= 0) {
    return {
      state: 'breached',
      label: 'SLA Breached',
      countdown: `-${formatted}${workingHoursOnly ? ' work' : ''}`,
      isWorkingHoursClock: workingHoursOnly,
      isPausedOffHours,
      calendarName,
      pctElapsed: 100,
    };
  }

  if (totalMins <= 120 || elapsedPct >= warningThresholdPct) {
    return {
      state: 'at_risk',
      label: isPausedOffHours ? 'Paused (At Risk)' : 'At Risk',
      countdown: isPausedOffHours ? `${formatted} (Paused)` : `${formatted} left`,
      isWorkingHoursClock: workingHoursOnly,
      isPausedOffHours,
      calendarName,
      pctElapsed: elapsedPct,
    };
  }

  return {
    state: 'on_track',
    label: isPausedOffHours ? 'Paused (Off-Hours)' : 'On Track',
    countdown: isPausedOffHours ? `${formatted} (Paused)` : `${formatted} left`,
    isWorkingHoursClock: workingHoursOnly,
    isPausedOffHours,
    calendarName,
    pctElapsed: elapsedPct,
  };
}

export function statusLabel(status: TicketStatus, lifecycle?: IncidentLifecycleStatus): string {
  if (lifecycle) return lifecycle;
  switch (status) {
    case 'open':
      return 'Open';
    case 'in_progress':
      return 'In Progress';
    case 'waiting':
      return 'Pending';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function priorityLabel(priority: TicketPriority): string {
  switch (priority) {
    case 'critical':
      return 'P1 · Critical';
    case 'high':
      return 'P2 · High';
    case 'medium':
      return 'P3 · Medium';
    case 'low':
      return 'P4 · Low';
  }
}

export function kindLabel(kind: TicketKind): string {
  switch (kind) {
    case 'incident':
      return 'Incident';
    case 'request':
      return 'Request';
    case 'problem':
      return 'Problem';
    case 'change':
      return 'Change';
    case 'inquiry':
      return 'Inquiry';
  }
}
