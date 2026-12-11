import {ArrowRight, Check} from 'lucide-react';
import {useState} from 'react';
import {RevealSection, StaggerCard, StaggerGrid} from '../../components/MotionPrimitives';
import type {AppRoute} from '../../lib/router';
import {SOLUTIONS} from './marketingData';

interface SolutionsPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function SolutionsPage({onNavigate}: SolutionsPageProps) {
  const [solutionsImgFailed, setSolutionsImgFailed] = useState(false);

  return (
    <>
      <section className="bg-arch-grid border-b border-slate-200/85">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-4">
              <div className="ops-eyebrow">
                Solutions for Corporate IT
              </div>
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1120] leading-[1.08]"
                style={{textWrap: 'balance'}}
              >
                Structured IT delivery with strict organization boundaries.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                Whether running an internal corporate helpdesk, CAB engineering governance, hardware
                custody tracking, or isolated client service desks, OpslyDesk enforces tenant
                boundaries from day one.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({area: 'auth', mode: 'register', planId: 'growth'})}
                  className="ops-btn-primary px-4.5 py-2.5"
                >
                  <span>Provision Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({area: 'public', page: 'security'})}
                  className="ops-btn-secondary px-4.5 py-2.5"
                >
                  Review RBAC &amp; Security
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="surface-obsidian rounded-xl overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-300">
                  <span>Multi-Department Service Delivery</span>
                  <span className="text-blue-300">Org-Isolated Tenants</span>
                </div>
                <div className="relative aspect-[16/9] overflow-hidden">
                  {!solutionsImgFailed ? (
                    <img
                      src="/src/assets/images/solutions_enterprise_desk_1796462127877.jpg"
                      alt="Enterprise cross-department operations workspace"
                      referrerPolicy="no-referrer"
                      onError={() => setSolutionsImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 p-6">
                      Organization-scoped operations studio
                    </div>
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/25 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 flex items-center justify-between gap-4 text-[11px] font-mono text-slate-200">
                    <span>Helpdesk · Engineering CAB · Asset Custody</span>
                    <span className="text-emerald-300">EN / AR RTL Ready</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 space-y-12">
        <StaggerGrid className="surface-elevated rounded-xl grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 overflow-hidden">
          {SOLUTIONS.map((sol, idx) => (
            <StaggerCard
              key={sol.title}
              className={`p-8 space-y-3.5 bg-white hover:bg-[#F8FAFC]/80 transition-colors ${
                idx >= 2 ? 'md:border-t md:border-slate-200/80' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span className="text-blue-700 font-semibold">{sol.num}.</span>
                <span>{sol.audience}</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#0B1120] tracking-tight">
                {sol.title}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{sol.description}</p>
              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-700">
                {sol.points.map((pt) => (
                  <span key={pt} className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    <span>{pt}</span>
                  </span>
                ))}
              </div>
            </StaggerCard>
          ))}
        </StaggerGrid>

        <RevealSection className="surface-obsidian bg-arch-grid-dark text-white rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-blue-300">
              Tenant Isolation
            </div>
            <h3 className="font-display text-xl font-bold tracking-tight">
              Ready to provision your isolated workspace?
            </h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Each signup receives seeded teams, ticket categories, service catalog forms, and
              automated SLA calendars ready for immediate customization.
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
