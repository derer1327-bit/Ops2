import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  GitPullRequest,
  Laptop,
  Ticket as TicketIcon,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {formatRelativeTime} from '../lib/opslyFormat';
import type {NotificationItem, PageKey} from '../types/opsly';

interface NotificationCenterViewProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onNavigateEntity: (page: PageKey, entityId?: string) => void;
}

export function NotificationCenterView({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onNavigateEntity,
}: NotificationCenterViewProps) {
  const {t} = useI18n();
  const [filterType, setFilterType] = useState<'all' | NotificationItem['type']>('all');

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filtered = useMemo(() => {
    if (filterType === 'all') return notifications;
    return notifications.filter((n) => n.type === filterType);
  }, [notifications, filterType]);

  function typeIcon(type: NotificationItem['type']) {
    switch (type) {
      case 'sla_warning':
        return <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />;
      case 'ticket_assigned':
        return <TicketIcon className="w-4 h-4 text-blue-700 shrink-0" />;
      case 'approval_request':
        return <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />;
      case 'asset_alert':
        return <Laptop className="w-4 h-4 text-red-700 shrink-0" />;
      case 'change_notice':
        return <GitPullRequest className="w-4 h-4 text-indigo-700 shrink-0" />;
      default:
        return <Bell className="w-4 h-4 text-slate-600 shrink-0" />;
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Alerts · Inbox</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            {t('page_notifications')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time alerts for SLA warnings, ticket assignments, approval requests, asset warranties, and CAB notices.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="ops-btn-secondary self-start sm:self-auto"
          >
            <CheckCheck className="w-3.5 h-3.5 text-blue-700" />
            <span>Mark all read ({unreadCount})</span>
          </button>
        )}
      </div>

      <div className="ops-segmented overflow-x-auto">
        {(
          [
            {id: 'all', label: `All (${notifications.length})`},
            {id: 'sla_warning', label: 'SLA Warnings'},
            {id: 'ticket_assigned', label: 'Assignments'},
            {id: 'approval_request', label: 'Approvals'},
            {id: 'asset_alert', label: 'Asset Alerts'},
            {id: 'change_notice', label: 'Changes'},
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilterType(item.id)}
            className={`ops-segmented-btn ${
              filterType === item.id ? 'ops-segmented-btn-active' : ''
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="surface-elevated rounded-xl divide-y divide-slate-100 overflow-hidden bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No notifications matching the selected filter.
          </div>
        ) : (
          filtered.map((n) => (
            <div
              key={n.id}
              className={`px-5 py-4 flex items-start justify-between gap-4 transition-colors ${
                n.read ? 'bg-white' : 'bg-blue-50/40'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5">{typeIcon(n.type)}</div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#0B1120]">{n.title}</span>
                    {!n.read && (
                      <span className="text-[10px] font-mono font-semibold text-blue-700">
                        UNREAD
                      </span>
                    )}
                    <span className="text-[11px] font-mono text-slate-400">
                      {n.channels.join(' · ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                  <div className="text-[11px] font-mono text-slate-400 mt-1.5">
                    {formatRelativeTime(n.createdAt)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.entityModule && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!n.read) await onMarkRead(n.id);
                      onNavigateEntity(n.entityModule!, n.entityId);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-blue-700 border border-blue-200 rounded hover:bg-blue-50 cursor-pointer"
                  >
                    Open
                  </button>
                )}
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-600 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
