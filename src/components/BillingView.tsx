import {Check, CreditCard, ExternalLink, ShieldAlert, Users} from 'lucide-react';
import {useState} from 'react';
import type {
  Agent,
  BillingInterval,
  PlanTierId,
  SubscriptionPlan,
  WorkspaceSubscription,
} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface BillingViewProps {
  plans: SubscriptionPlan[];
  subscription: WorkspaceSubscription;
  agents: Agent[];
  canEditSeats: boolean;
  canManageBilling: boolean;
  onCheckout: (planId: PlanTierId, interval: BillingInterval) => Promise<void>;
  onOpenPortal: () => Promise<void>;
  onToggleSeat: (agentId: string, activeSeat: boolean) => Promise<void>;
}

export function BillingView({
  plans,
  subscription,
  agents,
  canEditSeats,
  canManageBilling,
  onCheckout,
  onOpenPortal,
  onToggleSeat,
}: BillingViewProps) {
  const [interval, setInterval] = useState<BillingInterval>(subscription.interval || 'monthly');
  const [busyPlan, setBusyPlan] = useState<PlanTierId | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);

  const currentPlan = plans.find((p) => p.id === subscription.planId) || plans[1];
  const activeSeatCount = agents.filter((a) => a.activeSeat).length;
  const seatPct = Math.min(100, Math.round((activeSeatCount / currentPlan.maxActiveAgents) * 100));
  const ticketPct = Math.min(
    100,
    Math.round((subscription.monthlyTicketsUsed / currentPlan.maxMonthlyTickets) * 100),
  );

  async function handleSelectPlan(planId: PlanTierId) {
    setBusyPlan(planId);
    try {
      await onCheckout(planId, interval);
    } finally {
      setBusyPlan(null);
    }
  }

  async function handlePortal() {
    setPortalBusy(true);
    try {
      await onOpenPortal();
    } finally {
      setPortalBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Commercial · Whop Membership</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Subscription &amp; Billing
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage monthly or yearly plans via Whop Checkout and Membership Portal with enforced seat and ticket allowances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          <div className="ops-segmented">
            <button
              type="button"
              onClick={() => setInterval('monthly')}
              className={`ops-segmented-btn ${
                interval === 'monthly' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('yearly')}
              className={`ops-segmented-btn ${
                interval === 'yearly' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              Yearly (Save 20%)
            </button>
          </div>

          {canManageBilling && (
            <button
              type="button"
              disabled={portalBusy}
              onClick={handlePortal}
              className="ops-btn-secondary"
            >
              <CreditCard className="w-3.5 h-3.5" />
              {portalBusy ? 'Opening...' : 'Whop Billing Portal'}
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </button>
          )}
        </div>
      </div>

      {!canManageBilling && (
        <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Plan upgrades and Whop Billing Portal actions require billing approval permissions in the Permission Matrix.
          </span>
        </div>
      )}

      {/* Enforced Plan Usage Allowances */}
      <div className="surface-elevated rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Current Workspace Subscription</div>
            <div className="font-display text-base font-bold text-[#0B1120] mt-0.5">
              {currentPlan.name} Plan ·{' '}
              <span className="capitalize">{subscription.interval}</span> billing ·{' '}
              <span className="text-emerald-700 capitalize">{subscription.status}</span>
            </div>
          </div>
          <div className="text-xs font-mono text-slate-500">
            Whop Account: {subscription.whopMembershipId || subscription.whopCustomerId} · Billing Mode:{' '}
            <span className="uppercase font-semibold text-[#0B1120]">{subscription.whopMode}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0B1120]">Active Agent Seats</span>
              <span className="font-mono tabular-nums font-semibold text-[#0B1120]">
                {activeSeatCount} / {currentPlan.maxActiveAgents} seats used
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
              <div
                style={{width: `${seatPct}%`}}
                className={`h-full transition-all ${
                  seatPct >= 100 ? 'bg-red-600' : seatPct >= 80 ? 'bg-amber-600' : 'bg-blue-700'
                }`}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              OpslyDesk enforces seat limits server-side before activating additional agent seats.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0B1120]">Monthly Ticket Allowance</span>
              <span className="font-mono tabular-nums font-semibold text-[#0B1120]">
                {subscription.monthlyTicketsUsed} / {currentPlan.maxMonthlyTickets} tickets this period
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
              <div
                style={{width: `${ticketPct}%`}}
                className={`h-full transition-all ${
                  ticketPct >= 100 ? 'bg-red-600' : ticketPct >= 80 ? 'bg-amber-600' : 'bg-emerald-700'
                }`}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              New tickets, chat escalations, and inquiry conversions check monthly quota on creation.
            </p>
          </div>
        </div>
      </div>

      {/* Pricing Cards (Monthly / Yearly) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const isCurrent =
            subscription.planId === plan.id && subscription.interval === interval;
          const displayPrice =
            interval === 'yearly'
              ? Math.round(plan.yearlyPriceUsd / 12)
              : plan.monthlyPriceUsd;

          return (
            <div
              key={plan.id}
              className={`rounded-xl p-6 flex flex-col justify-between gap-5 border transition-shadow ${
                isCurrent
                  ? 'bg-[#0B1120] text-white border-[#0B1120] shadow-lg'
                  : 'surface-elevated text-[#0B1120]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className={`font-display text-base font-bold ${isCurrent ? 'text-white' : 'text-[#0B1120]'}`}>
                    {plan.name}
                  </h2>
                  {isCurrent && (
                    <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-blue-400">
                      Current Plan
                    </span>
                  )}
                </div>
                <p className={`text-xs mt-0.5 ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                  {plan.audience}
                </p>

                <div className="mt-4 flex items-baseline gap-1">
                  <span
                    className={`font-display text-3xl font-bold tracking-tight tabular-nums ${
                      isCurrent ? 'text-white' : 'text-[#0B1120]'
                    }`}
                  >
                    ${displayPrice}
                  </span>
                  <span className={`text-xs ${isCurrent ? 'text-slate-400' : 'text-slate-500'}`}>
                    / mo {interval === 'yearly' ? `($${plan.yearlyPriceUsd}/yr)` : ''}
                  </span>
                </div>

                <ul className={`mt-4 space-y-2 text-xs ${isCurrent ? 'text-slate-200' : 'text-slate-700'}`}>
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          isCurrent ? 'text-blue-400' : 'text-emerald-700'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={!canManageBilling || isCurrent || busyPlan === plan.id}
                onClick={() => handleSelectPlan(plan.id)}
                className={`w-full py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 ${
                  isCurrent
                    ? 'bg-slate-800 text-slate-300 border border-slate-700 cursor-default'
                    : 'bg-[#0B1120] text-white hover:bg-slate-800'
                }`}
              >
                {isCurrent
                  ? 'Active Subscription'
                  : busyPlan === plan.id
                    ? 'Starting Checkout...'
                    : `Checkout ${plan.name} (${interval})`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Agent Seat Management Table */}
      <div className="surface-elevated rounded-xl overflow-hidden bg-white">
        <div className="ops-panel-header">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-500" />
              Agent Seat Allocations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Activate or deactivate licensed responder seats against your {currentPlan.name} allowance ({activeSeatCount}/{currentPlan.maxActiveAgents})
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {agents.map((agent) => (
            <div key={agent.id} className="px-5 py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <AgentAvatar name={agent.name} src={agent.avatar} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{agent.name}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {agent.role} · {agent.team} · {agent.email}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!canEditSeats}
                onClick={() => onToggleSeat(agent.id, !agent.activeSeat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  agent.activeSeat
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {agent.activeSeat ? 'Seat Active' : 'Activate Seat'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
