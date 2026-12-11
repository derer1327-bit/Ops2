import {addSlaMinutes, diffSlaMinutes, type BusinessCalendarConfig} from '../src/lib/slaCalendar.ts';
import type {
  BusinessCalendar,
  NotificationItem,
  SlaEventRecord,
  SlaPolicy,
  SlaState,
  Ticket,
  TicketPriority,
  WorkspacePayload,
} from '../src/types/opsly.ts';

export function resolvePolicyCalendar(
  ws: WorkspacePayload,
  policy?: SlaPolicy,
): BusinessCalendarConfig | undefined {
  if (!policy) return undefined;
  const cal: BusinessCalendar | undefined = (ws.businessCalendars || []).find(
    (c) => c.id === policy.calendarId || c.name === policy.businessCalendar,
  );
  if (!cal) {
    return policy.timezone ? {timezone: policy.timezone} : undefined;
  }
  return {
    timezone: policy.timezone || cal.timezone,
    workdays: cal.workdays,
    startHour: cal.startHour,
    endHour: cal.endHour,
    holidays: cal.holidays.map((h) => h.date),
  };
}

export function computeTicketDeadlines(
  ws: WorkspacePayload,
  priority: TicketPriority,
  fromDate = new Date(),
): {responseDueAt: string; resolutionDueAt: string} {
  const policy = ws.slaPolicies.find((p) => p.priority === priority);
  const responseMins = policy ? policy.firstResponseMinutes : 60;
  const resolutionMins = policy ? policy.resolutionMinutes : 1440;
  const workingHoursOnly = policy ? policy.workingHoursOnly : priority !== 'critical';
  const calConfig = resolvePolicyCalendar(ws, policy);

  return {
    responseDueAt: addSlaMinutes(fromDate, responseMins, workingHoursOnly, calConfig).toISOString(),
    resolutionDueAt: addSlaMinutes(fromDate, resolutionMins, workingHoursOnly, calConfig).toISOString(),
  };
}

export function evaluateTicketSlaState(
  ws: WorkspacePayload,
  ticket: Ticket,
  now = new Date(),
): SlaState {
  if (ticket.status === 'resolved' || ticket.status === 'closed' || ticket.status === 'cancelled') {
    return 'met';
  }
  const policy = ws.slaPolicies.find((p) => p.priority === ticket.priority);
  const pauseOnPending = policy?.pauseOnPending ?? true;
  if (ticket.status === 'waiting' && pauseOnPending) {
    return 'paused';
  }
  const workingHoursOnly = policy ? policy.workingHoursOnly : ticket.priority !== 'critical';
  const calConfig = resolvePolicyCalendar(ws, policy);
  const minsRemaining = diffSlaMinutes(now, new Date(ticket.slaDueAt), workingHoursOnly, calConfig);

  if (new Date(ticket.slaDueAt).getTime() < now.getTime() && minsRemaining <= 0) {
    return 'breached';
  }
  const targetMins = policy?.resolutionMinutes || (ticket.priority === 'critical' ? 240 : 480);
  const warnPct = policy?.warningThresholdPct ?? 75;
  const elapsedPct = ((targetMins - minsRemaining) / Math.max(1, targetMins)) * 100;
  if (minsRemaining <= 120 || elapsedPct >= warnPct) {
    return 'at_risk';
  }
  return 'on_track';
}

export function applyTicketPauseResume(
  ws: WorkspacePayload,
  ticket: Ticket,
  prevStatus: Ticket['status'],
  nextStatus: Ticket['status'],
  now = new Date(),
): void {
  const policy = ws.slaPolicies.find((p) => p.priority === ticket.priority);
  const pauseOnPending = policy?.pauseOnPending ?? true;
  if (!pauseOnPending) return;

  if (prevStatus !== 'waiting' && nextStatus === 'waiting') {
    ticket.slaPausedAt = now.toISOString();
    ws.slaEvents = ws.slaEvents || [];
    ws.slaEvents.unshift({
      id: `SLAE-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      ticketId: ticket.id,
      eventType: 'paused',
      timestamp: now.toISOString(),
      detail: `SLA clock paused while ${ticket.ticketNumber || ticket.id} is Pending.`,
    });
  } else if (prevStatus === 'waiting' && nextStatus !== 'waiting' && ticket.slaPausedAt) {
    const pausedMs = Math.max(0, now.getTime() - new Date(ticket.slaPausedAt).getTime());
    const pausedMins = Math.round(pausedMs / 60000);
    ticket.slaPausedMinutes = (ticket.slaPausedMinutes || 0) + pausedMins;
    ticket.slaDueAt = new Date(new Date(ticket.slaDueAt).getTime() + pausedMs).toISOString();
    ticket.slaPausedAt = null;
    ws.slaEvents = ws.slaEvents || [];
    ws.slaEvents.unshift({
      id: `SLAE-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      ticketId: ticket.id,
      eventType: 'resumed',
      timestamp: now.toISOString(),
      detail: `SLA clock resumed (+${pausedMins}m pause credit applied).`,
    });
  }
}

export function runWorkspaceSlaEvaluation(
  ws: WorkspacePayload,
  now = new Date(),
): {updatedCount: number; breachedCount: number; atRiskCount: number; pausedCount: number} {
  let updatedCount = 0;
  let breachedCount = 0;
  let atRiskCount = 0;
  let pausedCount = 0;

  if (!ws.slaEvents) ws.slaEvents = [];
  if (!ws.notifications) ws.notifications = [];

  for (const ticket of ws.tickets) {
    const prevFlag = ticket.slaFlag;
    const nextFlag = evaluateTicketSlaState(ws, ticket, now);

    if (nextFlag !== prevFlag) {
      ticket.slaFlag = nextFlag;
      updatedCount += 1;

      const eventType: SlaEventRecord['eventType'] =
        nextFlag === 'breached'
          ? 'breached'
          : nextFlag === 'at_risk'
            ? 'warning'
            : nextFlag === 'paused'
              ? 'paused'
              : nextFlag === 'met'
                ? 'met'
                : 'started';

      ws.slaEvents.unshift({
        id: `SLAE-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        ticketId: ticket.id,
        eventType,
        timestamp: now.toISOString(),
        detail: `${ticket.ticketNumber || ticket.id} transitioned from ${prevFlag} to ${nextFlag}.`,
      });

      if (nextFlag === 'breached' || nextFlag === 'at_risk') {
        const assignee = ws.agents.find((a) => a.id === ticket.assigneeId);
        const recipientEmail = assignee?.email || ws.agents[0]?.email || ticket.requesterEmail;
        const notif: NotificationItem = {
          id: `NTF-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          recipientEmail,
          type: 'sla_warning',
          title:
            nextFlag === 'breached'
              ? `SLA Breached: ${ticket.ticketNumber || ticket.id}`
              : `SLA Warning: ${ticket.ticketNumber || ticket.id}`,
          message: `${ticket.subject} (${ticket.priority.toUpperCase()}) requires immediate attention.`,
          entityModule: 'tickets',
          entityId: ticket.id,
          read: false,
          createdAt: now.toISOString(),
          channels: ['in_app', 'email'],
        };
        ws.notifications.unshift(notif);
        if (nextFlag === 'breached' && !ticket.escalated) {
          ticket.escalated = true;
          ticket.escalationLevel = Math.max(1, ticket.escalationLevel || 0);
        }
      }
    }

    if (ticket.status !== 'resolved' && ticket.status !== 'closed' && ticket.status !== 'cancelled') {
      if (ticket.slaFlag === 'breached') breachedCount += 1;
      if (ticket.slaFlag === 'at_risk') atRiskCount += 1;
      if (ticket.slaFlag === 'paused') pausedCount += 1;
    }
  }

  ws.slaEvents = ws.slaEvents.slice(0, 250);
  ws.notifications = ws.notifications.slice(0, 250);

  return {updatedCount, breachedCount, atRiskCount, pausedCount};
}
