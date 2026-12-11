import {Check, Globe, ShieldCheck, User} from 'lucide-react';
import {useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {ENTERPRISE_ROLES, normalizeEnterpriseRole} from '../lib/rbac';
import type {Agent, OrganizationSummary, RoleId} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface UserProfileViewProps {
  activeAgent: Agent;
  activeRoleId: RoleId;
  organization: OrganizationSummary;
  onUpdateProfile: (payload: {
    name: string;
    department: string;
    location: string;
    jobTitle: string;
    phone: string;
  }) => Promise<void>;
}

export function UserProfileView({
  activeAgent,
  activeRoleId,
  organization,
  onUpdateProfile,
}: UserProfileViewProps) {
  const {lang, setLang, t} = useI18n();
  const [name, setName] = useState(activeAgent.name);
  const [department, setDepartment] = useState(activeAgent.department || activeAgent.team);
  const [location, setLocation] = useState(activeAgent.location || 'HQ');
  const [jobTitle, setJobTitle] = useState(activeAgent.jobTitle || activeAgent.role);
  const [phone, setPhone] = useState(activeAgent.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const normalizedRole = normalizeEnterpriseRole(activeRoleId);
  const roleMeta = ENTERPRISE_ROLES.find((r) => r.id === normalizedRole);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSavedFlag(false);
    try {
      await onUpdateProfile({
        name: name.trim(),
        department: department.trim() || 'IT',
        location: location.trim() || 'HQ',
        jobTitle: jobTitle.trim() || activeAgent.role,
        phone: phone.trim(),
      });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <div className="ops-eyebrow mb-1">Account · Identity &amp; Locale</div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
          {t('page_profile')}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {lang === 'ar'
            ? 'إدارة بيانات الحساب واللغة المفضلة وصلاحيات الدور الوظيفي.'
            : 'Manage your workspace identity, language preferences, and active enterprise role scope.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left summary card */}
        <div className="surface-elevated rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3.5">
            <AgentAvatar name={activeAgent.name} src={activeAgent.avatar} size="md" />
            <div className="min-w-0">
              <div className="font-display text-base font-bold text-[#0B1120] truncate">
                {activeAgent.name}
              </div>
              <div className="text-xs text-slate-500 truncate">{activeAgent.email}</div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Organization</span>
              <span className="font-semibold text-[#0B1120]">{organization.name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Role</span>
              <span className="font-semibold text-blue-700">
                {lang === 'ar' ? roleMeta?.labelAr || activeAgent.role : roleMeta?.label || activeAgent.role}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Support Team</span>
              <span className="font-medium text-slate-800">{activeAgent.team}</span>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs space-y-1.5">
            <div className="font-semibold text-[#0B1120] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
              <span>Authorization Scope</span>
            </div>
            <p className="text-slate-600 leading-relaxed">{roleMeta?.scopeSummary}</p>
          </div>
        </div>

        {/* Right editor */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="surface-elevated rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#0B1120] inline-flex items-center gap-2">
                <User className="w-4 h-4 text-blue-700" />
                <span>{lang === 'ar' ? 'المعلومات الشخصية' : 'Profile Details'}</span>
              </h2>
              {savedFlag && (
                <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="ops-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Job Title</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="ops-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="ops-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Office Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="ops-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / Extension</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 010-2000"
                  className="ops-input"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="ops-btn-primary"
              >
                {saving ? 'Saving...' : t('btn_save')}
              </button>
            </div>
          </form>

          {/* Interface Language & RTL Preference */}
          <div className="surface-elevated rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#0B1120] inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-700" />
              <span>{lang === 'ar' ? 'اللغة واتجاه الواجهة' : 'Language & Layout Direction'}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'ar'
                ? 'اختر لغة الواجهة. التحويل إلى العربية يفعّل اتجاه RTL تلقائياً في كامل التطبيق.'
                : 'Select your preferred interface language. Arabic automatically enables full RTL layout alignment.'}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`p-3 rounded-lg border text-start cursor-pointer transition-colors ${
                  lang === 'en'
                    ? 'border-blue-700 bg-blue-50/50 text-[#0B1120]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold">English (LTR)</div>
                <div className="text-xs text-slate-500 mt-0.5">Standard corporate English</div>
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`p-3 rounded-lg border text-start cursor-pointer transition-colors ${
                  lang === 'ar'
                    ? 'border-blue-700 bg-blue-50/50 text-[#0B1120]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold">العربية (RTL)</div>
                <div className="text-xs text-slate-500 mt-0.5">واجهة عربية كاملة من اليمين لليسار</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
