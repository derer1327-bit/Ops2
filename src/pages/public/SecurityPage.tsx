import {Building2, Clock, Lock, ShieldCheck} from 'lucide-react';
import {useState} from 'react';
import {RevealSection, StaggerCard, StaggerGrid} from '../../components/MotionPrimitives';
import {SECURITY_MATRIX_ROWS} from './marketingData';

export function SecurityPage() {
  const [securityImgFailed, setSecurityImgFailed] = useState(false);

  return (
    <>
      <section className="bg-arch-grid border-b border-slate-200/85">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="ops-eyebrow">
                Security &amp; 11-Role Authorization Architecture
              </div>
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1120] leading-[1.08]"
                style={{textWrap: 'balance'}}
              >
                Firebase Authentication, Firestore Security Rules, and server-side RBAC.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                Every API call, attachment download, SLA evaluation, AI knowledge retrieval, and
                Firestore read/write is verified against your authenticated identity, tenant
                membership, and 11-role permission matrix.
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="surface-obsidian rounded-xl overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-300">
                  <span>Zero-Trust Boundary Layer</span>
                  <span className="text-emerald-300">11 Roles Enforced</span>
                </div>
                <div className="relative aspect-[4/3] overflow-hidden">
                  {!securityImgFailed ? (
                    <img
                      src="/src/assets/images/security_vault_datacenter_1796462127771.jpg"
                      alt="Minimalist architectural security infrastructure corridor"
                      referrerPolicy="no-referrer"
                      onError={() => setSecurityImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 p-6">
                      Server-enforced session &amp; tenant boundary infrastructure
                    </div>
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/25 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 flex items-center justify-between gap-4 text-[11px] font-mono text-slate-200">
                    <span>Salted Scrypt · OAuth 2.0</span>
                    <span className="text-blue-300">Immutable Audit Logs</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 space-y-12">
        <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StaggerCard className="surface-elevated rounded-xl p-6 space-y-3 card-interactive">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1120]">
              <Lock className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Firebase Auth &amp; OAuth 2.0</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Supports Firebase Authentication, Google &amp; GitHub verified-email OAuth, and salted
              scrypt credentials with server-hashed Bearer session tokens.
            </p>
          </StaggerCard>

          <StaggerCard className="surface-elevated rounded-xl p-6 space-y-3 card-interactive">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1120]">
              <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Firestore Rules &amp; Resource Scoping</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Employees can read only their own tickets, requests, and assigned assets. AI
              retrieval is restricted to approved, non-expired internal knowledge articles.
            </p>
          </StaggerCard>

          <StaggerCard className="surface-elevated rounded-xl p-6 space-y-3 card-interactive">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1120]">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Immutable Audit &amp; AI Logs</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every assignment, CAB approval decision, asset custody transfer, SLA breach, and AI
              assistant action records the verified actor, role, and UTC timestamp.
            </p>
          </StaggerCard>
        </StaggerGrid>

        <RevealSection className="surface-elevated rounded-xl overflow-hidden">
          <div className="ops-panel-header">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-[#0B1120]">
                Enterprise Role Authorization Summary (11 Roles)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">Enforced on API &amp; DB</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="ops-table-head">
                <tr>
                  <th className="py-3.5 px-6 font-semibold">Workspace Capability</th>
                  <th className="py-3.5 px-3 font-semibold">Super / ITSM Admin</th>
                  <th className="py-3.5 px-3 font-semibold">IT / SD Manager</th>
                  <th className="py-3.5 px-3 font-semibold">Agent / Tech</th>
                  <th className="py-3.5 px-3 font-semibold">Employee</th>
                  <th className="py-3.5 px-6 font-semibold">Auditor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-slate-700 bg-white">
                {SECURITY_MATRIX_ROWS.map((row) => (
                  <tr key={row.capability} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-[#0B1120]">{row.capability}</td>
                    <td className="py-3.5 px-3 font-mono text-emerald-700 font-semibold">
                      {row.admin}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-blue-700">{row.manager}</td>
                    <td className="py-3.5 px-3 font-mono text-slate-700">{row.agent}</td>
                    <td className="py-3.5 px-3 font-mono text-slate-600">{row.employee}</td>
                    <td className="py-3.5 px-6 font-mono text-slate-500">{row.auditor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </RevealSection>
      </section>
    </>
  );
}
