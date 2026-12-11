import assert from 'node:assert/strict';
import test from 'node:test';
import {selectApprovedKnowledgeArticles} from '../server/geminiRag.ts';
import {
  applyTicketPauseResume,
  computeTicketDeadlines,
  evaluateTicketSlaState,
  runWorkspaceSlaEvaluation,
} from '../server/slaEngine.ts';
import {createInitialWorkspace} from '../server/seedData.ts';
import {
  buildEnterprisePermissionMatrix,
  calculateItilPriority,
  canAccessAsset,
  canAccessCatalogRequest,
  canAccessTicket,
  normalizeEnterpriseRole,
} from '../src/lib/rbac.ts';
import {addSlaMinutes, diffSlaMinutes} from '../src/lib/slaCalendar.ts';
import type {KnowledgeArticle} from '../src/types/opsly.ts';

test('ITIL priority matrix computes priority from Impact x Urgency', () => {
  assert.equal(calculateItilPriority('enterprise', 'critical'), 'critical');
  assert.equal(calculateItilPriority('enterprise', 'high'), 'critical');
  assert.equal(calculateItilPriority('enterprise', 'medium'), 'high');
  assert.equal(calculateItilPriority('department', 'high'), 'high');
  assert.equal(calculateItilPriority('user', 'critical'), 'high');
  assert.equal(calculateItilPriority('user', 'medium'), 'medium');
  assert.equal(calculateItilPriority('user', 'low'), 'low');
});

test('SLA business calendar respects weekends, holidays, and timezones', () => {
  const calendar = {
    timezone: 'UTC',
    workdays: [1, 2, 3, 4, 5],
    startHour: 8,
    endHour: 18,
    holidays: ['2026-12-25'],
  };

  // Start Thursday Dec 24, 2026 at 17:30 UTC; adding 60 working mins must skip Dec 25 (holiday) and Sat/Sun
  const start = new Date('2026-12-24T17:30:00.000Z');
  const due = addSlaMinutes(start, 60, true, calendar);

  // 30 mins on Dec 24 (17:30 -> 18:00), skip Dec 25 (holiday), Dec 26 (Sat), Dec 27 (Sun), resume Mon Dec 28 08:00 -> 08:30
  assert.equal(due.toISOString(), '2026-12-28T08:30:00.000Z');

  const elapsed = diffSlaMinutes(start, due, true, calendar);
  assert.ok(elapsed >= 55 && elapsed <= 65, `expected ~60 working mins, got ${elapsed}`);
});

test('SLA engine handles pause/resume credit and breach escalation', () => {
  const ws = createInitialWorkspace();
  const sampleTicket = ws.tickets.find(
    (t) => (t.status === 'open' || t.status === 'in_progress') && t.priority !== 'critical',
  )!;
  assert.ok(sampleTicket, 'Seed workspace should contain an active non-critical ticket');

  const deadlines = computeTicketDeadlines(ws, 'high', new Date('2026-06-01T10:00:00.000Z'));
  assert.ok(new Date(deadlines.resolutionDueAt).getTime() > new Date(deadlines.responseDueAt).getTime());

  const originalDue = sampleTicket.slaDueAt;
  const pauseStart = new Date('2026-06-01T10:00:00.000Z');
  const pauseEnd = new Date('2026-06-01T11:30:00.000Z'); // 90 mins paused

  applyTicketPauseResume(ws, sampleTicket, sampleTicket.status, 'waiting', pauseStart);
  sampleTicket.status = 'waiting';
  assert.equal(evaluateTicketSlaState(ws, sampleTicket, pauseEnd), 'paused');

  applyTicketPauseResume(ws, sampleTicket, 'waiting', 'in_progress', pauseEnd);
  sampleTicket.status = 'in_progress';
  assert.equal(sampleTicket.slaPausedMinutes, 90);
  assert.equal(
    new Date(sampleTicket.slaDueAt).getTime() - new Date(originalDue).getTime(),
    90 * 60 * 1000,
  );

  // Critical P1 with pauseOnPending=false stays active even if waiting
  const critTicket = ws.tickets.find((t) => t.priority === 'critical');
  if (critTicket) {
    critTicket.status = 'waiting';
    critTicket.slaDueAt = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
    assert.notEqual(evaluateTicketSlaState(ws, critTicket, new Date()), 'paused');
  }

  // Force overdue check
  sampleTicket.slaDueAt = new Date(Date.now() - 3600 * 1000).toISOString();
  sampleTicket.slaFlag = 'on_track';
  const summary = runWorkspaceSlaEvaluation(ws, new Date());
  assert.equal(sampleTicket.slaFlag, 'breached');
  assert.ok(summary.breachedCount >= 1);
  assert.ok(summary.updatedCount >= 1);
});

test('11-role RBAC enforces resource-level isolation and auditor read-only gates', () => {
  const matrix = buildEnterprisePermissionMatrix();
  assert.equal(matrix.super_admin.admin.edit, true);
  assert.equal(matrix.auditor.governance.view, true);
  assert.equal(matrix.auditor.governance.edit, false);
  assert.equal(matrix.auditor.tickets.create, false);
  assert.equal(matrix.employee.portal.create, true);
  assert.equal(matrix.employee.admin.view, false);
  assert.equal(normalizeEnterpriseRole('agent'), 'service_desk_agent');
  assert.equal(normalizeEnterpriseRole('viewer'), 'employee');

  const ws = createInitialWorkspace();
  const ticketA = ws.tickets[0];
  const ticketB = ws.tickets.find((t) => t.requesterEmail !== ticketA.requesterEmail) || ticketA;

  // Employee can only access own/watched tickets
  assert.equal(canAccessTicket('employee', ticketA.requesterEmail, undefined, undefined, ticketA), true);
  if (ticketB.requesterEmail !== ticketA.requesterEmail) {
    assert.equal(
      canAccessTicket('employee', 'unrelated.employee@acme.test', undefined, undefined, ticketB),
      false,
    );
  }
  // Auditor and IT Manager can inspect all tickets
  assert.equal(canAccessTicket('auditor', 'auditor@acme.test', undefined, undefined, ticketB), true);
  assert.equal(canAccessTicket('it_manager', 'manager@acme.test', undefined, undefined, ticketB), true);

  // Employee asset scoping
  const assignedAsset = {
    ...ws.assets[0],
    ownerName: 'Alice Worker',
    assignedToEmail: 'alice@acme.test',
  };
  assert.equal(canAccessAsset('employee', 'alice@acme.test', 'Alice Worker', assignedAsset), true);
  assert.equal(canAccessAsset('employee', 'bob@acme.test', 'Bob Worker', assignedAsset), false);
  assert.equal(canAccessAsset('asset_manager', 'asset@acme.test', 'Asset Mgr', assignedAsset), true);

  // Catalog request scoping
  const req = {
    ...ws.catalogRequests[0],
    requesterEmail: 'alice@acme.test',
  };
  assert.equal(canAccessCatalogRequest('employee', 'alice@acme.test', req), true);
  assert.equal(canAccessCatalogRequest('employee', 'bob@acme.test', req), false);
  assert.equal(canAccessCatalogRequest('approver', 'approver@acme.test', req), true);
});

test('Gemini RAG article selector enforces approved and non-expired KB isolation', () => {
  const now = Date.now();
  const articles: KnowledgeArticle[] = [
    {
      id: 'KB-APPROVED',
      title: 'Wi-Fi 802.1X Certificate Troubleshooting',
      category: 'Network',
      tags: ['wifi', 'laptop'],
      summary: 'Reconnect corporate laptop to Wi-Fi SSID',
      content: 'Forget SSID and renew certificate',
      status: 'approved',
      version: 2,
      updatedAt: new Date(now).toISOString(),
      authorName: 'NetOps',
      helpfulCount: 10,
    },
    {
      id: 'KB-DRAFT',
      title: 'Wi-Fi Internal Secret Key Rotation',
      category: 'Security',
      tags: ['wifi'],
      summary: 'Draft internal admin note',
      content: 'Secret credentials note',
      status: 'draft',
      version: 1,
      updatedAt: new Date(now).toISOString(),
      authorName: 'SecOps',
      helpfulCount: 99,
    },
    {
      id: 'KB-EXPIRED',
      title: 'Legacy Wi-Fi Proxy Config',
      category: 'Network',
      tags: ['wifi'],
      summary: 'Deprecated config',
      content: 'Old proxy URL',
      status: 'approved',
      expiresAt: new Date(now - 86400 * 1000).toISOString(),
      version: 1,
      updatedAt: new Date(now).toISOString(),
      authorName: 'NetOps',
      helpfulCount: 50,
    },
  ];

  const selected = selectApprovedKnowledgeArticles(articles, 'laptop wifi certificate', 5);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].id, 'KB-APPROVED');
});
