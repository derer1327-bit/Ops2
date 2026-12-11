import {ArrowRight, Building2, Globe, QrCode, ShieldCheck, Smartphone} from 'lucide-react';
import {motion} from 'motion/react';
import {useState} from 'react';
import {
  OPSLY_EASE,
  PanelSwap,
  RevealSection,
  StaggerCard,
  StaggerGrid,
} from '../../components/MotionPrimitives';
import type {AppRoute} from '../../lib/router';
import {
  LANDING_IMPACT_METRICS,
  LANDING_TESTIMONIALS,
  PUBLIC_NAV_PAGES,
  WORKSPACE_SHOWCASE,
} from './marketingData';

interface HomePageProps {
  demoWorkspaceClaimed: boolean;
  demoOrgName: string;
  onNavigate: (route: AppRoute) => void;
}

const ROLE_SCOPE_PREVIEW = [
  {role: 'Super Admin', scope: 'Full Org & Billing', access: 'Unrestricted'},
  {role: 'IT Manager', scope: 'Queues, SLAs & Approvals', access: 'Team + Approver'},
  {role: 'Asset Manager', scope: 'QR Inventory & CMDB', access: 'Lifecycle + Audits'},
  {role: 'Employee', scope: 'Self-Service & AI KB', access: 'Own Tickets Only'},
  {role: 'Auditor', scope: 'Audit Logs & Reports', access: 'Read-Only'},
];

export function HomePage({demoWorkspaceClaimed, demoOrgName, onNavigate}: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [activeShowcase, setActiveShowcase] = useState<string>(WORKSPACE_SHOWCASE[0].id);
  const [previewRtl, setPreviewRtl] = useState(false);

  const currentShowcase =
    WORKSPACE_SHOWCASE.find((item) => item.id === activeShowcase) || WORKSPACE_SHOWCASE[0];

  return (
    <>
      {/* 1. Architectural Hero Section */}
      <section className="bg-arch-grid border-b border-slate-200/85">
        <div className="max-w-[1280px] mx-auto px-6 pt-12 pb-14 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{opacity: 0, y: 10}}
              animate={{opacity: 1, y: 0}}
              transition={{duration: 0.28, ease: OPSLY_EASE}}
              className="lg:col-span-6 flex flex-col justify-center space-y-6"
            >
              <div className="text-xs font-mono font-medium text-blue-700 tracking-tight">
                Enterprise IT Service Management · ITSM, SLA Engine &amp; CMDB
              </div>

              <h1
                className="font-display font-extrabold tracking-[-0.032em] text-[#0B1120] leading-[1.04] max-w-xl"
                style={{fontSize: 'clamp(2.45rem, 4.2vw, 3.85rem)', textWrap: 'balance'}}
              >
                Unified IT operations, SLA precision, and asset governance.
              </h1>

              <p className="text-base sm:text-[17px] text-slate-600 leading-relaxed max-w-xl">
                Centralize incidents, service catalog approvals, automated business-hours SLAs, IT
                assets with QR scanning, CMDB blast radius maps, and knowledge-grounded AI support
                inside one tenant-isolated workspace.
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
                  className="group px-5 py-3 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 active:scale-[0.99] transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                >
                  <span>Create Organization Workspace</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate({area: 'public', page: 'capabilities'})}
                  className="px-4.5 py-3 text-sm font-medium text-slate-800 bg-white border border-slate-300/90 rounded-md hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore 23 Modules
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => onNavigate({area: 'auth', mode: 'invite'})}
                  className="hover:text-slate-950 underline underline-offset-4 cursor-pointer"
                >
                  Accept an invitation link
                </button>
                {!demoWorkspaceClaimed && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate({area: 'auth', mode: 'claim_demo'})}
                      className="text-blue-700 font-medium hover:underline underline-offset-4 cursor-pointer"
                    >
                      Claim seeded workspace ({demoOrgName})
                    </button>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>English &amp; Arabic RTL</span>
                <span aria-hidden="true">·</span>
                <span>Installable PWA</span>
              </div>
            </motion.div>

            {/* Dominant Focal Carrier: Operations Command Surface */}
            <motion.div
              initial={{opacity: 0, y: 12, scale: 0.99}}
              animate={{opacity: 1, y: 0, scale: 1}}
              transition={{duration: 0.32, delay: 0.06, ease: OPSLY_EASE}}
              className="lg:col-span-6"
            >
              <div className="group surface-obsidian h-full min-h-[380px] lg:min-h-[460px] rounded-xl overflow-hidden flex flex-col">
                <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-300">
                  <span>OpslyDesk Operations Command</span>
                  <span className="text-blue-300 tabular-nums">UTC Business Hours</span>
                </div>

                <div className="flex-1 min-h-0 relative overflow-hidden">
                  {!heroImgFailed ? (
                    <img
                      src="/src/assets/images/hero_service_desk_1796461371902.jpg"
                      alt="OpslyDesk enterprise IT operations command workspace"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-900 to-[#0B1120] text-slate-200">
                      <Building2 className="w-9 h-9 text-blue-400 mb-2.5" />
                      <div className="text-sm font-semibold text-white">
                        OpslyDesk Enterprise Operations Workspace
                      </div>
                      <div className="text-xs text-slate-400 mt-1 max-w-xs">
                        Incident triage, SLA calendars, IT assets, CMDB, and Gemini RAG support
                      </div>
                    </div>
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/65 to-[#0B1120]/15 pointer-events-none"
                    aria-hidden="true"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 space-y-4">
                    {/* Compact Operational Ledger Snapshot */}
                    <div className="rounded-lg bg-[#0B1120]/85 backdrop-blur-md border border-white/12 divide-y divide-white/10 text-xs">
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-red-400 me-2">INC-1041</span>
                          <span className="text-slate-100 font-medium truncate">
                            Okta SAML Gateway Latency
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                          P1 · 11m SLA
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-blue-300 me-2">CAB-209</span>
                          <span className="text-slate-100 font-medium truncate">
                            Zero-Trust VPN Failover Cutover
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-emerald-300 tabular-nums whitespace-nowrap shrink-0">
                          Rollback Locked
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-4 text-white">
                      <div>
                        <div className="text-[11px] font-mono text-slate-300">P1 SLA Target</div>
                        <div className="font-display text-lg font-bold font-mono tabular-nums mt-0.5">
                          15m / 4h
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-mono text-slate-300">Access Model</div>
                        <div className="font-display text-lg font-bold font-mono tabular-nums mt-0.5">
                          11 Roles
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-mono text-slate-300">Persistence</div>
                        <div className="font-display text-lg font-bold font-mono tabular-nums mt-0.5">
                          Firestore
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* 4-column Architectural Pillar Strip directly below Hero */}
          <div className="mt-12 surface-elevated rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 overflow-hidden">
            <div className="p-6 lg:p-7 bg-white hover:bg-slate-50/75 transition-colors">
              <div className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                01 · Tenant &amp; RBAC Isolation
              </div>
              <div className="text-sm font-bold text-[#0B1120] mt-1.5">11 Specialized IT Roles</div>
              <div className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Server-enforced resource scoping across employees, technicians, asset managers, CAB,
                and auditors.
              </div>
            </div>
            <div className="p-6 lg:p-7 bg-white hover:bg-slate-50/75 transition-colors">
              <div className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                02 · ITIL Priority &amp; Triage
              </div>
              <div className="text-sm font-bold text-[#0B1120] mt-1.5">
                Impact × Urgency Matrix
              </div>
              <div className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Automatic P1–P4 prioritization, duplicate incident detection, escalation levels, and
                routing rules.
              </div>
            </div>
            <div className="p-6 lg:p-7 bg-white hover:bg-slate-50/75 transition-colors">
              <div className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                03 · Scheduled UTC Engine
              </div>
              <div className="text-sm font-bold text-[#0B1120] mt-1.5">
                Holiday &amp; Pause-Aware SLAs
              </div>
              <div className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Timezone-aware business calendars pause on Pending states and log every warning or
                breach.
              </div>
            </div>
            <div className="p-6 lg:p-7 bg-white hover:bg-slate-50/75 transition-colors">
              <div className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                04 · AI &amp; Asset Intelligence
              </div>
              <div className="text-sm font-bold text-[#0B1120] mt-1.5">
                Approved-KB RAG &amp; QR Assets
              </div>
              <div className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Gemini assistant grounded only in approved KB articles alongside QR hardware scanning
                and CMDB graphs.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Workspace Showcase */}
      <section className="max-w-[1280px] mx-auto px-6 py-16 lg:py-22 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-mono font-medium text-blue-700">Inside the Platform</div>
            <h2
              className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1120]"
              style={{textWrap: 'balance'}}
            >
              Every operational mechanism built for real enterprise execution.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({area: 'public', page: 'capabilities'})}
            className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            Inspect all 23 modules
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="surface-elevated rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left interactive selector */}
          <div className="lg:col-span-5 divide-y divide-slate-200/80 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-slate-50/55">
            {WORKSPACE_SHOWCASE.map((item) => {
              const selected = item.id === currentShowcase.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveShowcase(item.id)}
                  className={`w-full text-left px-6 py-5 transition-colors cursor-pointer ${
                    selected ? 'bg-[#0B1120] text-white' : 'hover:bg-white text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className={selected ? 'text-blue-400' : 'text-slate-400'}>
                      {item.step}.
                    </span>
                    <span className={selected ? 'text-slate-400' : 'text-slate-500'}>
                      {item.route}
                    </span>
                  </div>
                  <div className="text-sm font-bold mt-1">{item.name}</div>
                  <p
                    className={`text-xs mt-1.5 leading-relaxed ${
                      selected ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {item.summary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right live-mechanism architectural preview */}
          <div className="lg:col-span-7 p-7 sm:p-9 flex flex-col justify-between gap-6 bg-white">
            <PanelSwap panelKey={currentShowcase.id} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                  Mechanism {currentShowcase.step} · {currentShowcase.route}
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {currentShowcase.metricLabel}:{' '}
                  <strong className="text-[#0B1120]">{currentShowcase.metricValue}</strong>
                </span>
              </div>

              {currentShowcase.id === 'sla' && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-[#0B1120]">
                    <span>UTC Business-Hours SLA Policies</span>
                    <span className="font-mono text-[11px] text-slate-500">Calendar-Aware</span>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white border-b border-slate-100 text-slate-500">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Priority</th>
                        <th className="py-2.5 px-3 font-semibold">Response Target</th>
                        <th className="py-2.5 px-3 font-semibold">Resolution Target</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Pause on Pending</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-800">
                      <tr>
                        <td className="py-2.5 px-4 font-sans font-semibold text-red-700">
                          P1 · Critical
                        </td>
                        <td className="py-2.5 px-3">15m</td>
                        <td className="py-2.5 px-3">4h (24/7)</td>
                        <td className="py-2.5 px-4 text-right text-slate-500">Continuous</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-sans font-semibold text-amber-700">
                          P2 · High
                        </td>
                        <td className="py-2.5 px-3">30m</td>
                        <td className="py-2.5 px-3">8h (Business)</td>
                        <td className="py-2.5 px-4 text-right text-emerald-700">Auto-Pause</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-sans font-semibold text-blue-700">
                          P3 · Medium
                        </td>
                        <td className="py-2.5 px-3">4h</td>
                        <td className="py-2.5 px-3">2 Business Days</td>
                        <td className="py-2.5 px-4 text-right text-emerald-700">Auto-Pause</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-sans font-semibold text-slate-600">
                          P4 · Low
                        </td>
                        <td className="py-2.5 px-3">8h</td>
                        <td className="py-2.5 px-3">5 Business Days</td>
                        <td className="py-2.5 px-4 text-right text-emerald-700">Auto-Pause</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {currentShowcase.id === 'incident' && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-[#0B1120]">
                    <span>ITIL Impact × Urgency Priority Calculation</span>
                    <span className="font-mono text-[11px] text-slate-500">INC-1041 Intake</span>
                  </div>
                  <div className="p-4 space-y-3 text-xs">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-md bg-slate-50 border border-slate-200/80">
                        <div className="text-slate-500">Impact Scope</div>
                        <div className="font-semibold text-[#0B1120] mt-0.5">Enterprise-Wide</div>
                      </div>
                      <div className="p-3 rounded-md bg-slate-50 border border-slate-200/80">
                        <div className="text-slate-500">Urgency Level</div>
                        <div className="font-semibold text-[#0B1120] mt-0.5">High</div>
                      </div>
                      <div className="p-3 rounded-md bg-red-50/70 border border-red-200">
                        <div className="text-red-800">Computed Priority</div>
                        <div className="font-mono font-bold text-red-700 mt-0.5">
                          P1 · Critical
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-slate-600">
                      <span>
                        Lifecycle: New → Assigned → In Progress → Pending → Resolved → Closed
                      </span>
                      <span className="font-mono text-[#0B1120]">14d reopen policy</span>
                    </div>
                  </div>
                </div>
              )}

              {currentShowcase.id === 'ai' && (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/40">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-[#0B1120]">
                    <span>IT Support Assistant — Confirmed RAG Workflow</span>
                    <span className="font-mono text-[11px] text-emerald-700">Approved KB Only</span>
                  </div>
                  <div className="p-4 space-y-3 text-xs">
                    <div className="p-3 bg-white border border-slate-200 rounded-md">
                      <div className="font-semibold text-[#0B1120]">Employee Inquiry</div>
                      <div className="text-slate-600 mt-0.5">
                        “My corporate laptop fails to reconnect to office Wi-Fi after password
                        rotation.”
                      </div>
                    </div>
                    <div className="p-3 bg-[#0B1120] text-slate-200 rounded-md space-y-1.5">
                      <div className="font-mono text-[11px] text-blue-300">
                        Cited: KB-118 (Approved v3) · Wi-Fi 802.1X Certificate Renewal
                      </div>
                      <div>
                        1. Forget the Corp-WiFi profile, renew SCEP device certificate, and
                        re-authenticate.
                      </div>
                      <div className="pt-1 text-slate-400">
                        Unresolved? Confirm below to create incident with full troubleshooting
                        summary attached.
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {currentShowcase.id === 'assets' && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-[#0B1120]">
                    <span>Asset Register &amp; CMDB Dependency Traversal</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      ASSET-0204 · QR Verified
                    </span>
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                      <div className="font-mono text-[11px] text-slate-500">Upstream Source</div>
                      <div className="font-semibold text-[#0B1120] mt-0.5">Okta Enterprise SSO</div>
                      <div className="text-slate-500 mt-0.5">Operational</div>
                    </div>
                    <div className="p-3 bg-[#0B1120] text-white rounded-md">
                      <div className="font-mono text-[11px] text-blue-300">Selected CI</div>
                      <div className="font-semibold mt-0.5">Core VPN Gateway</div>
                      <div className="text-slate-300 mt-0.5">2 downstream services</div>
                    </div>
                    <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                      <div className="font-mono text-[11px] text-amber-800">
                        Blast Radius (Hop 1)
                      </div>
                      <div className="font-semibold text-[#0B1120] mt-0.5">ERP Finance Portal</div>
                      <div className="text-amber-800 mt-0.5">Authenticates via VPN</div>
                    </div>
                  </div>
                </div>
              )}
            </PanelSwap>

            <div className="pt-5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-500">
                Backed by Cloud Firestore rules, server-side SLA sweeps, and WebSocket live sync.
              </div>
              <button
                type="button"
                onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                Provision workspace to try this module
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Measured Operational Outcomes & Attributable Proof */}
      <section className="border-t border-slate-200/85 bg-white py-16 lg:py-22">
        <div className="max-w-[1280px] mx-auto px-6 space-y-10">
          <RevealSection className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-mono font-medium text-blue-700">
                Operational Impact &amp; Governance Proof
              </div>
              <h2
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1120]"
                style={{textWrap: 'balance'}}
              >
                Quantified accountability across SLA clocks, asset custody, and audits.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({area: 'public', page: 'solutions'})}
              className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              Explore industry solutions
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </RevealSection>

          <StaggerGrid className="surface-elevated rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 overflow-hidden">
            {LANDING_IMPACT_METRICS.map((metric) => (
              <StaggerCard key={metric.unit} className="p-6 lg:p-7 bg-white space-y-2">
                <div className="font-display text-3xl sm:text-4xl font-extrabold text-[#0B1120] font-mono tabular-nums tracking-tight">
                  {metric.value}
                </div>
                <div className="text-xs font-bold text-blue-700">{metric.unit}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{metric.detail}</p>
              </StaggerCard>
            ))}
          </StaggerGrid>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {LANDING_TESTIMONIALS.map((item) => (
              <RevealSection
                key={item.author}
                className="rounded-xl border border-slate-200/90 bg-[#F7F8FA]/70 p-7 flex flex-col justify-between gap-6"
              >
                <p className="text-sm text-slate-700 leading-relaxed">“{item.quote}”</p>
                <div className="pt-4 border-t border-slate-200/80 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-bold text-[#0B1120]">{item.author}</div>
                    <div className="text-slate-500 mt-0.5">
                      {item.role} · {item.org}
                    </div>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                </div>
              </RevealSection>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Asymmetric Bento Grid: Quantified Enterprise Capabilities */}
      <section className="border-t border-slate-200/85 bg-[#F6F7F9] py-16 lg:py-22">
        <RevealSection className="max-w-[1280px] mx-auto px-6 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="text-xs font-mono font-medium text-blue-700">
                Architecture &amp; Readiness
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1120] mt-1">
                Engineered for internal corporate IT teams on desktop and mobile.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({area: 'public', page: 'security'})}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Inspect security &amp; RBAC →
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 surface-elevated rounded-xl p-7 flex flex-col justify-between gap-6 card-interactive">
              <div className="space-y-3">
                <div className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                  01 · Role-Based &amp; Resource-Level Authorization
                </div>
                <h3 className="font-display text-xl font-bold text-[#0B1120]">
                  11 Enterprise IT Roles enforced on API and Firestore
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                  Employees see only their own tickets, service requests, and assigned hardware.
                  Technicians, Managers, Asset &amp; Change Managers, Approvers, and read-only
                  Auditors operate within strict boundaries enforced server-side.
                </p>

                <div className="pt-2 border border-slate-200/90 rounded-lg overflow-hidden bg-slate-50/50">
                  <div className="divide-y divide-slate-200/75 text-xs">
                    {ROLE_SCOPE_PREVIEW.map((row) => (
                      <div
                        key={row.role}
                        className="px-3.5 py-2 flex items-center justify-between gap-4 bg-white"
                      >
                        <span className="font-semibold text-[#0B1120]">{row.role}</span>
                        <span className="text-slate-500 hidden sm:inline">{row.scope}</span>
                        <span className="font-mono text-[11px] text-blue-700 tabular-nums">
                          {row.access}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200/80 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="font-display text-2xl font-extrabold text-[#0B1120] font-mono tabular-nums">
                    11
                  </div>
                  <div className="text-slate-500 mt-0.5">Enterprise Roles</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-extrabold text-[#0B1120] font-mono tabular-nums">
                    23
                  </div>
                  <div className="text-slate-500 mt-0.5">Governed Modules</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
                    100%
                  </div>
                  <div className="text-slate-500 mt-0.5">Audit Logged</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 surface-elevated rounded-xl p-7 flex flex-col justify-between gap-6 card-interactive">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-blue-700">
                  <span>02 · Asset &amp; QR Custody</span>
                  <QrCode className="w-4 h-4 text-slate-400" />
                </div>
                <h3 className="font-display text-xl font-bold text-[#0B1120]">
                  QR Labels, Camera Scanner &amp; Warranty Alerts
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Generate printable QR asset tags, scan hardware from any phone camera, prevent
                  duplicate serial numbers, and flag overdue loaner returns automatically.
                </p>

                <div className="p-4 rounded-lg border border-slate-200/90 bg-slate-50/70 flex items-center gap-4">
                  <svg
                    viewBox="0 0 36 36"
                    className="w-12 h-12 shrink-0 text-[#0B1120]"
                    aria-hidden="true"
                  >
                    <rect x="2" y="2" width="12" height="12" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
                    <rect x="5.5" y="5.5" width="5" height="5" fill="currentColor" />
                    <rect x="22" y="2" width="12" height="12" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
                    <rect x="25.5" y="5.5" width="5" height="5" fill="currentColor" />
                    <rect x="2" y="22" width="12" height="12" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
                    <rect x="5.5" y="25.5" width="5" height="5" fill="currentColor" />
                    <path d="M18 4v6M18 14v8M4 18h10M22 18h12M22 24h4v4h-4zM30 24h4v10h-6v-4" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="square" />
                  </svg>
                  <div className="min-w-0 text-xs space-y-1">
                    <div className="font-mono font-bold text-[#0B1120]">AST-0204 · MacBook Pro</div>
                    <div className="text-slate-600">
                      Requested → Purchased → In Stock → Assigned → Maintenance → Retired
                    </div>
                  </div>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200/80 flex items-center justify-between text-xs font-mono text-slate-600">
                <span>9 Asset Types</span>
                <span className="text-[#0B1120] font-semibold">6 Lifecycle States</span>
              </div>
            </div>

            <div className="lg:col-span-5 surface-elevated rounded-xl p-7 flex flex-col justify-between gap-6 card-interactive">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-blue-700">
                  <span>03 · Bilingual &amp; Mobile PWA</span>
                  <Globe className="w-4 h-4 text-slate-400" />
                </div>
                <h3 className="font-display text-xl font-bold text-[#0B1120]">
                  English &amp; Arabic RTL · Installable on iOS &amp; Android
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Switch instantaneously between English LTR and Arabic RTL with full logical layout
                  mirroring, offline detection, and mobile home-screen installation.
                </p>

                {/* Live Interactive EN / AR RTL Preview Control */}
                <div className="rounded-lg border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-500">Live RTL Preview</span>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-md">
                      <button
                        type="button"
                        onClick={() => setPreviewRtl(false)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                          !previewRtl ? 'bg-white text-[#0B1120] shadow-xs font-semibold' : 'text-slate-600'
                        }`}
                      >
                        EN · LTR
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewRtl(true)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                          previewRtl ? 'bg-white text-[#0B1120] shadow-xs font-semibold' : 'text-slate-600'
                        }`}
                      >
                        AR · RTL
                      </button>
                    </div>
                  </div>
                  <div
                    dir={previewRtl ? 'rtl' : 'ltr'}
                    className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-semibold text-[#0B1120]">
                      {previewRtl ? 'لوحة تحكم إدارة الخدمات التقنية' : 'Executive Service Desk'}
                    </span>
                    <span className="font-mono text-[11px] text-blue-700">
                      {previewRtl ? 'مفتوح · ٤٨' : '48 Open'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200/80 flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-blue-700" />
                  iOS &amp; Android PWA
                </span>
                <span aria-hidden="true">·</span>
                <span>RTL Verified</span>
              </div>
            </div>

            <div className="lg:col-span-7 surface-obsidian rounded-xl p-7 text-white flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="font-mono text-xs font-medium text-blue-300">
                  04 · Complete Platform Directory
                </div>
                <h3 className="font-display text-xl font-bold">
                  Compare solutions, seat allowances, and security controls.
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                  Review how OpslyDesk structures internal corporate helpdesks, CAB workflows,
                  Whop billing tiers, and zero-trust tenant separation before provisioning.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2">
                {PUBLIC_NAV_PAGES.map((item) => (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => onNavigate({area: 'public', page: item.page})}
                    className="group px-3.5 py-2.5 rounded-lg bg-white/8 border border-white/12 hover:bg-white/14 text-left transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 inline-flex items-center gap-1">
                      <span>Explore</span>
                      <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </RevealSection>
      </section>

      {/* 5. Dark Obsidian Conversion Band */}
      <section className="bg-[#0B1120] bg-arch-grid-dark text-white border-t border-slate-800">
        <RevealSection className="max-w-[1280px] mx-auto px-6 py-16 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-xl space-y-2.5">
            <div className="font-mono text-xs text-blue-300">Workspace Provisioning</div>
            <h2
              className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight"
              style={{textWrap: 'balance'}}
            >
              Launch a dedicated enterprise ITSM workspace in under thirty seconds.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Provisioned immediately with seeded IT teams, 10 service catalog workflows, UTC SLA
              policies, CMDB topology, and approved knowledge articles.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
              className="px-5 py-3 text-sm font-semibold text-[#0B1120] bg-white rounded-md hover:bg-slate-100 active:scale-[0.99] transition-all cursor-pointer shadow-sm"
            >
              Create Workspace
            </button>
            <button
              type="button"
              onClick={() => onNavigate({area: 'auth', mode: 'login'})}
              className="px-4.5 py-3 text-sm font-medium text-slate-200 border border-slate-700 rounded-md hover:border-slate-500 hover:text-white active:scale-[0.99] transition-all cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </RevealSection>
      </section>
    </>
  );
}
