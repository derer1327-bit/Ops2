import {ArrowRight, Check, ShieldCheck} from 'lucide-react';
import {useState} from 'react';
import {PanelSwap, RevealSection, StaggerCard, StaggerGrid} from '../../components/MotionPrimitives';
import type {AppRoute} from '../../lib/router';
import type {BillingInterval, PlanTierId, SubscriptionPlan} from '../../types/opsly';
import {COMPARISON_ROWS} from './marketingData';

interface PricingPageProps {
  plans: SubscriptionPlan[];
  onNavigate: (route: AppRoute) => void;
}

export function PricingPage({plans, onNavigate}: PricingPageProps) {
  const [interval, setInterval] = useState<BillingInterval>('monthly');

  return (
    <>
      <section className="bg-arch-grid border-b border-slate-200/85">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="ops-eyebrow">
                Subscription &amp; Billing
              </div>
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1120] leading-[1.08]"
                style={{textWrap: 'balance'}}
              >
                Transparent seat and ticket allowances.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Enforced per organization workspace with Whop Checkout and self-service Whop
                membership billing management.
              </p>
            </div>

            <div className="ops-segmented self-start sm:self-auto" role="group" aria-label="Billing interval">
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
                Yearly (Save 17%)
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 space-y-12">
        <PanelSwap panelKey={interval}>
          <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const price = interval === 'yearly' ? plan.yearlyPriceUsd : plan.monthlyPriceUsd;
              const featured = plan.id === 'growth';
              const yearlySaving = Math.max(0, plan.monthlyPriceUsd * 12 - plan.yearlyPriceUsd);
              return (
                <StaggerCard
                  key={plan.id}
                  className={`rounded-xl p-7 flex flex-col justify-between transition-shadow card-interactive ${
                    featured ? 'surface-obsidian text-white' : 'surface-elevated text-[#0B1120]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-base font-bold">{plan.name}</h2>
                      {featured && (
                        <span className="font-mono text-[11px] font-semibold text-blue-300">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-1 ${featured ? 'text-slate-400' : 'text-slate-500'}`}>
                      {plan.audience}
                    </p>

                    <div className="mt-5 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-extrabold font-mono tabular-nums tracking-tight">
                        ${price}
                      </span>
                      <span className={`text-xs ${featured ? 'text-slate-400' : 'text-slate-500'}`}>
                        / {interval === 'yearly' ? 'year' : 'month'}
                      </span>
                    </div>

                    {interval === 'yearly' && yearlySaving > 0 && (
                      <div
                        className={`mt-1 text-[11px] font-mono tabular-nums ${
                          featured ? 'text-emerald-300' : 'text-emerald-700'
                        }`}
                      >
                        Saves ${yearlySaving.toLocaleString()}/year vs monthly billing
                      </div>
                    )}

                    <div
                      className={`mt-5 py-3.5 border-t border-b space-y-1 text-xs font-mono tabular-nums ${
                        featured
                          ? 'border-white/10 text-slate-200'
                          : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>Up to {plan.maxActiveAgents} active agent seats</div>
                      <div>Up to {plan.maxMonthlyTickets.toLocaleString()} tickets / month</div>
                    </div>

                    <ul
                      className={`mt-5 space-y-2.5 text-xs ${
                        featured ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check
                            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                              featured ? 'text-blue-400' : 'text-emerald-700'
                            }`}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({area: 'auth', mode: 'register', planId: plan.id as PlanTierId})
                    }
                    className={`mt-7 w-full py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      featured
                        ? 'bg-blue-600 text-white hover:bg-blue-500'
                        : 'bg-[#0B1120] text-white hover:bg-slate-800'
                    }`}
                  >
                    <span>Start with {plan.name}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </StaggerCard>
              );
            })}
          </StaggerGrid>
        </PanelSwap>

        {/* Allowance Comparison Matrix */}
        <div className="surface-elevated rounded-xl overflow-hidden">
          <div className="ops-panel-header">
            <h2 className="text-sm font-bold text-[#0B1120]">Plan Allowance Comparison</h2>
            <span className="font-mono text-[11px] text-slate-500">Enforced Per Tenant</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="ops-table-head">
                <tr>
                  <th className="py-3.5 px-6 font-semibold">Capability / Quota</th>
                  <th className="py-3.5 px-4 font-semibold">Starter</th>
                  <th className="py-3.5 px-4 font-semibold text-blue-700">Growth</th>
                  <th className="py-3.5 px-6 font-semibold">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-slate-700 bg-white">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-[#0B1120]">{row.label}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums">{row.starter}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-blue-700 font-semibold">
                      {row.growth}
                    </td>
                    <td className="py-3.5 px-6 font-mono tabular-nums">{row.enterprise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <RevealSection className="surface-elevated rounded-xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <div className="text-sm font-bold text-[#0B1120]">
                Hard quota enforcement with zero surprise overage charges
              </div>
              <p className="text-xs text-slate-600">
                Active seat counts and monthly ticket allowances are verified server-side inside
                your workspace Billing console, synced via verified Whop webhooks.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({area: 'public', page: 'docs'})}
            className="ops-btn-secondary shrink-0"
          >
            Read Billing Docs
          </button>
        </RevealSection>
      </section>
    </>
  );
}
