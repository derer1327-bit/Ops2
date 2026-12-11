import {ArrowRight, Check} from 'lucide-react';
import {useState} from 'react';
import {PanelSwap, RevealSection} from '../../components/MotionPrimitives';
import type {AppRoute} from '../../lib/router';
import {CAPABILITIES} from './marketingData';

interface CapabilitiesPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function CapabilitiesPage({onNavigate}: CapabilitiesPageProps) {
  const [teamImgFailed, setTeamImgFailed] = useState(false);
  const [selectedCapability, setSelectedCapability] = useState<string>(CAPABILITIES[0].num);
  const activeCap = CAPABILITIES.find((c) => c.num === selectedCapability) || CAPABILITIES[0];

  return (
    <>
      <section className="bg-arch-grid border-b border-slate-200/85">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-4">
              <div className="ops-eyebrow">
                Capabilities · 23 Enterprise ITSM Modules
              </div>
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1120] leading-[1.08]"
                style={{textWrap: 'balance'}}
              >
                Operational depth from employee intake to SLA &amp; asset governance.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                Select any capability module below to inspect how OpslyDesk structures incidents, IT
                Support AI, multi-stage approvals, QR asset tracking, CMDB dependencies, and
                business-hours SLAs inside one tenant-isolated workspace.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
                  className="ops-btn-primary px-4.5 py-2.5"
                >
                  <span>Create Organization Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({area: 'public', page: 'pricing'})}
                  className="ops-btn-secondary px-4.5 py-2.5"
                >
                  View Plan Allowances
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="surface-obsidian rounded-xl overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-300">
                  <span>OpslyDesk Workspace Architecture</span>
                  <span className="text-blue-300 tabular-nums">23 Governed Modules</span>
                </div>
                <div className="relative aspect-[16/10] overflow-hidden">
                  {!teamImgFailed ? (
                    <img
                      src="/src/assets/images/team_operations_hub_1796461372959.jpg"
                      alt="IT engineers reviewing service dependencies"
                      referrerPolicy="no-referrer"
                      onError={() => setTeamImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 p-6">
                      Cross-department IT triage and dependency analysis
                    </div>
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/30 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 flex items-center justify-between gap-4 text-[11px] font-mono text-slate-200">
                    <span>Incidents · Catalog · CMDB · AI RAG</span>
                    <span className="text-emerald-300">Server-Verified RBAC</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 space-y-12">
        {/* Interactive Module Explorer */}
        <div className="surface-elevated rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-e border-slate-200 divide-y divide-slate-200/80 bg-[#F8FAFC]">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              const active = cap.num === activeCap.num;
              return (
                <button
                  key={cap.num}
                  type="button"
                  onClick={() => setSelectedCapability(cap.num)}
                  className={`w-full text-start px-5 py-4 flex items-start gap-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#0B1120] text-white' : 'hover:bg-white text-[#0B1120]'
                  }`}
                >
                  <span
                    className={`font-mono text-xs pt-0.5 tabular-nums ${
                      active ? 'text-blue-400' : 'text-slate-400'
                    }`}
                  >
                    {cap.num}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                      <span>{cap.title}</span>
                    </div>
                    <div
                      className={`text-xs mt-1 line-clamp-2 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {cap.summary}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 p-7 lg:p-10 flex flex-col justify-between space-y-6 bg-white">
            <PanelSwap panelKey={activeCap.num} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                  Module {activeCap.num} · Route: /app/{activeCap.slug}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Tenant-Scoped · Audit Logged
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#0B1120] tracking-tight">
                {activeCap.title}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{activeCap.summary}</p>

              <div className="pt-4 border-t border-slate-200/80 space-y-3">
                <div className="ops-eyebrow text-slate-500">Included Mechanisms</div>
                <ul className="space-y-2.5">
                  {activeCap.highlights.map((hl) => (
                    <li
                      key={hl}
                      className="flex items-start gap-2.5 text-sm text-slate-700 p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200/75"
                    >
                      <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </PanelSwap>

            <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-slate-500">
                Deep-linkable workspace URL inside your organization
              </span>
              <button
                type="button"
                onClick={() => onNavigate({area: 'auth', mode: 'login'})}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
              >
                <span>Sign in to open /app/{activeCap.slug}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <RevealSection className="surface-obsidian bg-arch-grid-dark text-white rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-blue-300">
              Instant Workspace Provisioning
            </div>
            <h3 className="font-display text-xl font-bold tracking-tight">
              Deploy all 23 modules inside a fresh isolated organization.
            </h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Pre-configured with IT teams, SLA policies, service catalog workflows, and approved KB articles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
            className="px-5 py-2.5 text-xs font-semibold text-[#0B1120] bg-white rounded-lg hover:bg-slate-100 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Create Organization Workspace
          </button>
        </RevealSection>
      </section>
    </>
  );
}
