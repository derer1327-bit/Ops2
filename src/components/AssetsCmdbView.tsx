import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  History,
  Link2,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {downloadCsv} from '../lib/csvExport';
import {formatRelativeTime} from '../lib/opslyFormat';
import type {
  AssetCategoryType,
  AssetItem,
  AssetLifecycle,
  AuditEntry,
  ChangeRecord,
  CmdbRelation,
  ProblemRecord,
  Ticket,
} from '../types/opsly';
import {AssetQrModal} from './AssetQrModal';

interface AssetsCmdbViewProps {
  assets: AssetItem[];
  relations: CmdbRelation[];
  tickets: Ticket[];
  problems: ProblemRecord[];
  changes: ChangeRecord[];
  auditLog: AuditEntry[];
  canCreate: boolean;
  canEdit: boolean;
  initialSubTab?: 'assets' | 'cmdb';
  onCreateAsset: (payload: Omit<AssetItem, 'id'>) => Promise<void>;
  onUpdateAssetStatus: (id: string, status: AssetItem['status']) => Promise<void>;
  onTransferAsset: (
    id: string,
    payload: {
      employeeName: string;
      employeeEmail?: string;
      department: string;
      location: string;
      expectedReturnAt?: string;
      note?: string;
    },
  ) => Promise<void>;
  onReturnAsset: (id: string, location?: string) => Promise<void>;
  onLogMaintenance: (
    id: string,
    payload: {summary: string; costUsd?: number; setMaintenanceStatus?: boolean},
  ) => Promise<void>;
  onAuditAsset: (id: string, location?: string, note?: string) => Promise<void>;
  onAddRelation: (payload: {
    sourceAssetId: string;
    targetAssetId: string;
    relationType: CmdbRelation['relationType'];
  }) => Promise<void>;
  onRemoveRelation: (id: string) => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
}

const ASSET_TYPES: AssetCategoryType[] = [
  'Laptop',
  'Desktop',
  'Monitor',
  'Printer',
  'Server',
  'Network Equipment',
  'Mobile Phone',
  'Software License',
  'Accessories',
  'Service',
  'Database',
  'Network',
  'Identity',
  'Workstation',
  'SaaS License',
];

const LIFECYCLE_STATES: AssetLifecycle[] = [
  'Requested',
  'Purchased',
  'In Stock',
  'Assigned',
  'Maintenance',
  'Retired',
  'Procured',
  'Operational',
  'Degraded',
];

function isWarrantyExpiringSoon(warrantyExpiry?: string): 'expired' | 'soon' | null {
  if (!warrantyExpiry) return null;
  const ts = Date.parse(warrantyExpiry);
  if (Number.isNaN(ts)) return null;
  const days = (ts - Date.now()) / (1000 * 60 * 60 * 24);
  if (days < 0) return 'expired';
  if (days <= 30) return 'soon';
  return null;
}

function isReturnOverdue(asset: AssetItem): boolean {
  if (!asset.expectedReturnAt || asset.status !== 'Assigned') return false;
  const ts = Date.parse(asset.expectedReturnAt);
  if (Number.isNaN(ts)) return false;
  return ts < Date.now();
}

export function AssetsCmdbView({
  assets,
  relations,
  tickets,
  problems,
  changes,
  auditLog,
  canCreate,
  canEdit,
  initialSubTab = 'assets',
  onCreateAsset,
  onUpdateAssetStatus,
  onTransferAsset,
  onReturnAsset,
  onLogMaintenance,
  onAuditAsset,
  onAddRelation,
  onRemoveRelation,
  onOpenTicket,
}: AssetsCmdbViewProps) {
  const [subTab, setSubTab] = useState<'assets' | 'cmdb'>(initialSubTab);
  const [selectedAssetId, setSelectedAssetId] = useState<string>(assets[0]?.id || '');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');

  // QR modal
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrModalMode, setQrModalMode] = useState<'view' | 'scan'>('view');
  const [qrTargetAsset, setQrTargetAsset] = useState<AssetItem | null>(null);

  // Registration form
  const [showNewAsset, setShowNewAsset] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<AssetCategoryType>('Laptop');
  const [assetManufacturer, setAssetManufacturer] = useState('');
  const [assetModel, setAssetModel] = useState('');
  const [assetOwner, setAssetOwner] = useState('IT Stockroom');
  const [assetOwnerEmail, setAssetOwnerEmail] = useState('');
  const [assetDept, setAssetDept] = useState('IT Infrastructure');
  const [assetTag, setAssetTag] = useState('');
  const [assetLocation, setAssetLocation] = useState('London HQ');
  const [assetEnv, setAssetEnv] = useState<'Production' | 'Staging' | 'Corporate'>('Corporate');
  const [assetLifecycle, setAssetLifecycle] = useState<AssetLifecycle>('In Stock');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [warrantyExpiry, setWarrantyExpiry] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [expectedReturnAt, setExpectedReturnAt] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Lifecycle Action panel on selected asset
  const [activeAction, setActiveAction] = useState<'none' | 'transfer' | 'maintenance' | 'audit'>('none');
  const [transferName, setTransferName] = useState('');
  const [transferEmail, setTransferEmail] = useState('');
  const [transferDept, setTransferDept] = useState('');
  const [transferLocation, setTransferLocation] = useState('');
  const [transferExpectedReturn, setTransferExpectedReturn] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [maintSummary, setMaintSummary] = useState('');
  const [maintCost, setMaintCost] = useState('');
  const [maintSetStatus, setMaintSetStatus] = useState(true);
  const [auditNote, setAuditNote] = useState('Physical barcode & condition verified');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // CMDB Relationship builder
  const [sourceId, setSourceId] = useState(assets[0]?.id || '');
  const [targetId, setTargetId] = useState(assets[1]?.id || '');
  const [relationType, setRelationType] = useState<CmdbRelation['relationType']>('depends_on');

  useEffect(() => {
    if (!sourceId && assets[0]?.id) setSourceId(assets[0].id);
    if (!targetId && assets[1]?.id) setTargetId(assets[1].id);
  }, [assets, sourceId, targetId]);

  const uniqueOwners = useMemo(() => {
    const names = Array.from(new Set(assets.map((a) => a.ownerName).filter(Boolean))).sort();
    return ['All', ...names];
  }, [assets]);

  const warrantyAlerts = useMemo(
    () =>
      assets.filter((a) => {
        const w = isWarrantyExpiringSoon(a.warrantyExpiry);
        return w === 'expired' || w === 'soon';
      }),
    [assets],
  );

  const overdueReturns = useMemo(() => assets.filter((a) => isReturnOverdue(a)), [assets]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((asset) => {
      if (typeFilter !== 'All' && asset.type !== typeFilter) return false;
      if (statusFilter !== 'All' && asset.status !== statusFilter) return false;
      if (ownerFilter !== 'All' && asset.ownerName !== ownerFilter) return false;
      if (!q) return true;
      return (
        asset.id.toLowerCase().includes(q) ||
        (asset.assetCode && asset.assetCode.toLowerCase().includes(q)) ||
        asset.name.toLowerCase().includes(q) ||
        asset.serialOrTag.toLowerCase().includes(q) ||
        asset.ownerName.toLowerCase().includes(q) ||
        (asset.manufacturer && asset.manufacturer.toLowerCase().includes(q)) ||
        (asset.model && asset.model.toLowerCase().includes(q)) ||
        asset.department.toLowerCase().includes(q)
      );
    });
  }, [assets, searchQuery, typeFilter, statusFilter, ownerFilter]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) || filteredAssets[0] || assets[0] || null,
    [assets, filteredAssets, selectedAssetId],
  );

  const duplicateSerialMatch = useMemo(() => {
    const clean = assetTag.trim().toLowerCase();
    if (!clean) return null;
    return assets.find((a) => a.serialOrTag.toLowerCase() === clean) || null;
  }, [assetTag, assets]);

  const upstream = useMemo(
    () => relations.filter((r) => r.sourceAssetId === selectedAsset?.id),
    [relations, selectedAsset],
  );
  const downstream = useMemo(
    () => relations.filter((r) => r.targetAssetId === selectedAsset?.id),
    [relations, selectedAsset],
  );

  const blastRadius = useMemo(() => {
    if (!selectedAsset) return [];
    const visited = new Set<string>([selectedAsset.id]);
    const queue: Array<{id: string; hop: number; viaRelation: string}> = [];
    const impacted: Array<{asset: AssetItem; hop: number; viaRelation: string}> = [];

    for (const rel of relations) {
      if (rel.targetAssetId === selectedAsset.id && !visited.has(rel.sourceAssetId)) {
        visited.add(rel.sourceAssetId);
        queue.push({id: rel.sourceAssetId, hop: 1, viaRelation: rel.relationType});
      }
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      const item = assets.find((a) => a.id === current.id);
      if (item) {
        impacted.push({asset: item, hop: current.hop, viaRelation: current.viaRelation});
      }
      for (const rel of relations) {
        if (rel.targetAssetId === current.id && !visited.has(rel.sourceAssetId)) {
          visited.add(rel.sourceAssetId);
          queue.push({id: rel.sourceAssetId, hop: current.hop + 1, viaRelation: rel.relationType});
        }
      }
    }
    return impacted;
  }, [selectedAsset, relations, assets]);

  const itemHistory = useMemo(() => {
    if (!selectedAsset) return [];
    const rows: Array<{id: string; timestamp: string; title: string; detail: string}> = [];
    for (const entry of auditLog) {
      if (entry.entityId === selectedAsset.id || entry.summary.includes(selectedAsset.id)) {
        rows.push({
          id: entry.id,
          timestamp: entry.timestamp,
          title: `${entry.action} · ${entry.actorName}`,
          detail: entry.summary,
        });
      }
    }
    for (const al of selectedAsset.assignmentHistory || []) {
      rows.push({
        id: al.id,
        timestamp: al.timestamp,
        title: `Assignment (${al.action}) · ${al.actorName}`,
        detail: `${al.employeeName} · ${al.department} · ${al.location}${al.note ? ` — ${al.note}` : ''}`,
      });
    }
    for (const ml of selectedAsset.maintenanceLogs || []) {
      rows.push({
        id: ml.id,
        timestamp: ml.date,
        title: `Maintenance · ${ml.performedBy}`,
        detail: `${ml.summary}${typeof ml.costUsd === 'number' ? ` ($${ml.costUsd})` : ''}`,
      });
    }
    for (const t of tickets) {
      if (t.assetId === selectedAsset.id) {
        rows.push({
          id: `t-${t.id}`,
          timestamp: t.updatedAt,
          title: `Ticket ${t.ticketNumber || t.id} (${t.status})`,
          detail: t.subject,
        });
      }
    }
    for (const c of changes) {
      if (c.assetId === selectedAsset.id) {
        rows.push({
          id: `c-${c.id}`,
          timestamp: c.updatedAt,
          title: `Change ${c.id} (${c.status})`,
          detail: c.title,
        });
      }
    }
    return rows.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [selectedAsset, auditLog, tickets, changes]);

  function openQrForAsset(asset: AssetItem) {
    setQrTargetAsset(asset);
    setQrModalMode('view');
    setQrModalOpen(true);
  }

  function openQrScanner() {
    setQrTargetAsset(selectedAsset);
    setQrModalMode('scan');
    setQrModalOpen(true);
  }

  async function handleAddAsset(e: React.FormEvent) {
    e.preventDefault();
    setCreateError('');
    if (!assetName.trim() || !assetTag.trim()) return;
    if (duplicateSerialMatch) {
      setCreateError(
        `Serial/Tag "${assetTag.trim()}" already belongs to ${duplicateSerialMatch.assetCode || duplicateSerialMatch.id} (${duplicateSerialMatch.name}).`,
      );
      return;
    }
    setCreating(true);
    try {
      await onCreateAsset({
        name: assetName.trim(),
        type: assetType,
        manufacturer: assetManufacturer.trim() || undefined,
        model: assetModel.trim() || undefined,
        ownerName: assetOwner.trim() || 'IT Stockroom',
        assignedToEmail: assetOwnerEmail.trim() || undefined,
        department: assetDept.trim() || 'IT Infrastructure',
        serialOrTag: assetTag.trim(),
        status: assetLifecycle,
        location: assetLocation.trim() || 'London HQ',
        environment: assetEnv,
        purchaseDate: purchaseDate || undefined,
        warrantyExpiry: warrantyExpiry || undefined,
        vendorName: vendorName.trim() || undefined,
        expectedReturnAt: expectedReturnAt || undefined,
      });
      setAssetName('');
      setAssetManufacturer('');
      setAssetModel('');
      setAssetTag('');
      setAssetOwner('IT Stockroom');
      setAssetOwnerEmail('');
      setWarrantyExpiry('');
      setVendorName('');
      setExpectedReturnAt('');
      setShowNewAsset(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to register asset.');
    } finally {
      setCreating(false);
    }
  }

  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAsset || !transferName.trim()) return;
    setActionError('');
    setActionBusy(true);
    try {
      await onTransferAsset(selectedAsset.id, {
        employeeName: transferName.trim(),
        employeeEmail: transferEmail.trim() || undefined,
        department: transferDept.trim() || selectedAsset.department,
        location: transferLocation.trim() || selectedAsset.location,
        expectedReturnAt: transferExpectedReturn || undefined,
        note: transferNote.trim() || undefined,
      });
      setActiveAction('none');
      setTransferName('');
      setTransferEmail('');
      setTransferNote('');
      setTransferExpectedReturn('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReturnSubmit() {
    if (!selectedAsset) return;
    setActionError('');
    setActionBusy(true);
    try {
      await onReturnAsset(selectedAsset.id, selectedAsset.location);
      setActiveAction('none');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Return failed.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleMaintenanceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAsset || !maintSummary.trim()) return;
    setActionError('');
    setActionBusy(true);
    try {
      const parsedCost = maintCost.trim() ? Number(maintCost) : undefined;
      await onLogMaintenance(selectedAsset.id, {
        summary: maintSummary.trim(),
        costUsd: parsedCost !== undefined && !Number.isNaN(parsedCost) ? parsedCost : undefined,
        setMaintenanceStatus: maintSetStatus,
      });
      setActiveAction('none');
      setMaintSummary('');
      setMaintCost('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Maintenance logging failed.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAuditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAsset) return;
    setActionError('');
    setActionBusy(true);
    try {
      await onAuditAsset(selectedAsset.id, selectedAsset.location, auditNote.trim() || undefined);
      setActiveAction('none');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Audit verification failed.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceId || !targetId || sourceId === targetId) return;
    await onAddRelation({sourceAssetId: sourceId, targetAssetId: targetId, relationType});
  }

  function handleExportAssetsCsv() {
    downloadCsv(
      ownerFilter !== 'All'
        ? `opslydesk-assets-${ownerFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
        : 'opslydesk-asset-inventory.csv',
      [
        'Asset ID',
        'Asset Code',
        'Name',
        'Type',
        'Manufacturer',
        'Model',
        'Serial / Tag',
        'Status',
        'Assigned Owner',
        'Owner Email',
        'Department',
        'Location',
        'Purchase Date',
        'Warranty Expiry',
        'Vendor',
        'Expected Return',
        'Last Audit',
      ],
      filteredAssets.map((a) => [
        a.id,
        a.assetCode || a.id,
        a.name,
        a.type,
        a.manufacturer || '',
        a.model || '',
        a.serialOrTag,
        a.status,
        a.ownerName,
        a.assignedToEmail || '',
        a.department,
        a.location,
        a.purchaseDate || '',
        a.warrantyExpiry || '',
        a.vendorName || '',
        a.expectedReturnAt || '',
        a.lastAuditAt || '',
      ]),
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">ITAM · Configuration Database</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            IT Assets &amp; CMDB Configuration
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Hardware &amp; software lifecycle tracking, QR asset tags, warranty compliance, and CI dependency blast-radius analysis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="ops-segmented">
            <button
              type="button"
              onClick={() => setSubTab('assets')}
              className={`ops-segmented-btn ${
                subTab === 'assets' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              Asset Register ({assets.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cmdb')}
              className={`ops-segmented-btn ${
                subTab === 'cmdb' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              CMDB Impact Map ({relations.length})
            </button>
          </div>

          <button
            type="button"
            onClick={openQrScanner}
            className="ops-btn-secondary"
          >
            <QrCode className="w-3.5 h-3.5 text-blue-700" />
            Scan Asset QR
          </button>

          <button
            type="button"
            onClick={handleExportAssetsCsv}
            className="ops-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            Export Inventory CSV
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setSubTab('assets');
                setShowNewAsset((p) => !p);
              }}
              className="ops-btn-dark"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Asset / CI
            </button>
          )}
        </div>
      </div>

      {/* Compliance Alert Strip */}
      {(warrantyAlerts.length > 0 || overdueReturns.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {warrantyAlerts.length > 0 && (
            <div className="surface-elevated rounded-xl px-4 py-3 bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong className="font-semibold">Warranty Expiration Alert:</strong>{' '}
                  {warrantyAlerts.length} asset{warrantyAlerts.length === 1 ? '' : 's'} expired or expiring within 30 days.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAssetId(warrantyAlerts[0].id);
                  setSubTab('assets');
                }}
                className="text-xs font-semibold text-amber-900 underline cursor-pointer shrink-0"
              >
                Inspect {warrantyAlerts[0].assetCode || warrantyAlerts[0].id}
              </button>
            </div>
          )}

          {overdueReturns.length > 0 && (
            <div className="surface-elevated rounded-xl px-4 py-3 bg-red-50/70 border border-red-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                <span>
                  <strong className="font-semibold">Overdue Asset Return:</strong>{' '}
                  {overdueReturns.length} assigned asset{overdueReturns.length === 1 ? ' is' : 's are'} past expected return date.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAssetId(overdueReturns[0].id);
                  setSubTab('assets');
                }}
                className="text-xs font-semibold text-red-900 underline cursor-pointer shrink-0"
              >
                Review {overdueReturns[0].assetCode || overdueReturns[0].id}
              </button>
            </div>
          )}
        </div>
      )}

      {subTab === 'assets' && (
        <div className="space-y-4">
          {showNewAsset && canCreate && (
            <form onSubmit={handleAddAsset} className="surface-elevated rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#0B1120]">
                  Register Hardware, License or Configuration Item
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewAsset(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>

              {createError && (
                <div className="px-3 py-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Asset / CI Name *</label>
                  <input
                    type="text"
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    placeholder="MacBook Pro 16 M3"
                    required
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Asset Type</label>
                  <select
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value as AssetCategoryType)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {ASSET_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Serial Number / Tag *</label>
                  <input
                    type="text"
                    value={assetTag}
                    onChange={(e) => setAssetTag(e.target.value)}
                    placeholder="C02ZX192LVDL"
                    required
                    className={`w-full px-3 py-2 text-xs border rounded-md font-mono ${
                      duplicateSerialMatch ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                    }`}
                  />
                  {duplicateSerialMatch && (
                    <div className="text-[11px] text-red-700 mt-1">
                      Duplicate serial matches {duplicateSerialMatch.assetCode || duplicateSerialMatch.id}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Lifecycle State</label>
                  <select
                    value={assetLifecycle}
                    onChange={(e) => setAssetLifecycle(e.target.value as AssetLifecycle)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {LIFECYCLE_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Manufacturer</label>
                  <input
                    type="text"
                    value={assetManufacturer}
                    onChange={(e) => setAssetManufacturer(e.target.value)}
                    placeholder="Apple / Dell / Cisco"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Model</label>
                  <input
                    type="text"
                    value={assetModel}
                    onChange={(e) => setAssetModel(e.target.value)}
                    placeholder="Precision 5680 / Catalyst 9300"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Assigned Employee / Owner</label>
                  <input
                    type="text"
                    value={assetOwner}
                    onChange={(e) => setAssetOwner(e.target.value)}
                    placeholder="IT Stockroom"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Owner Email</label>
                  <input
                    type="email"
                    value={assetOwnerEmail}
                    onChange={(e) => setAssetOwnerEmail(e.target.value)}
                    placeholder="employee@company.com"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Department</label>
                  <input
                    type="text"
                    value={assetDept}
                    onChange={(e) => setAssetDept(e.target.value)}
                    placeholder="Engineering"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Environment &amp; Location</label>
                  <div className="flex gap-2">
                    <select
                      value={assetEnv}
                      onChange={(e) => setAssetEnv(e.target.value as 'Production' | 'Staging' | 'Corporate')}
                      className="px-2 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="Corporate">Corporate</option>
                      <option value="Production">Production</option>
                      <option value="Staging">Staging</option>
                    </select>
                    <input
                      type="text"
                      value={assetLocation}
                      onChange={(e) => setAssetLocation(e.target.value)}
                      placeholder="London HQ"
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Vendor</label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="CDW Enterprise"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Purchase Date</label>
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Warranty Expiry</label>
                    <input
                      type="date"
                      value={warrantyExpiry}
                      onChange={(e) => setWarrantyExpiry(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <label className="font-medium">Expected Return Date (loaners):</label>
                  <input
                    type="date"
                    value={expectedReturnAt}
                    onChange={(e) => setExpectedReturnAt(e.target.value)}
                    className="px-2 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewAsset(false)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating || Boolean(duplicateSerialMatch)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    {creating ? 'Registering...' : 'Save Asset'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          <div className="surface-elevated rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search asset code, name, serial, model, or owner..."
                className="ops-input !ps-8"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="ops-select !w-auto"
              >
                <option value="All">All Types</option>
                {ASSET_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="ops-select !w-auto"
              >
                <option value="All">All Lifecycles</option>
                {LIFECYCLE_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="ops-select !w-auto"
              >
                {uniqueOwners.map((ow) => (
                  <option key={ow} value={ow}>
                    {ow === 'All' ? 'All Employees / Owners' : ow}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Asset Table */}
            <div className="xl:col-span-7 surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="ops-table-head">
                      <th className="py-2.5 px-4 text-start whitespace-nowrap">Code / ID</th>
                      <th className="py-2.5 px-3 text-start">Asset</th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">Serial / Warranty</th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">Owner &amp; Dept</th>
                      <th className="py-2.5 px-3 text-end whitespace-nowrap">Lifecycle</th>
                      <th className="py-2.5 px-3 text-end whitespace-nowrap">QR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredAssets.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                          No assets match the current filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredAssets.map((asset) => {
                        const isSelected = selectedAsset?.id === asset.id;
                        const warrantyState = isWarrantyExpiringSoon(asset.warrantyExpiry);
                        const overdue = isReturnOverdue(asset);
                        return (
                          <tr
                            key={asset.id}
                            onClick={() => {
                              setSelectedAssetId(asset.id);
                              setActiveAction('none');
                              setActionError('');
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-[#0B1120] tabular-nums whitespace-nowrap">
                              <div>{asset.assetCode || asset.id}</div>
                              <div className="text-[10px] font-normal text-slate-500">{asset.id}</div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900">{asset.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {asset.type}
                                {asset.manufacturer || asset.model
                                  ? ` · ${[asset.manufacturer, asset.model].filter(Boolean).join(' ')}`
                                  : ''}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-mono text-slate-700">{asset.serialOrTag}</div>
                              {warrantyState === 'expired' && (
                                <div className="text-[11px] font-semibold text-red-700">Warranty expired</div>
                              )}
                              {warrantyState === 'soon' && (
                                <div className="text-[11px] font-semibold text-amber-700">
                                  Warranty ends {asset.warrantyExpiry}
                                </div>
                              )}
                              {overdue && (
                                <div className="text-[11px] font-semibold text-red-700">
                                  Return overdue ({asset.expectedReturnAt})
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-700">
                              <div className="font-medium">{asset.ownerName}</div>
                              <div className="text-[11px] text-slate-500">
                                {asset.department} · {asset.location}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-end" onClick={(e) => e.stopPropagation()}>
                              <select
                                disabled={!canEdit}
                                value={asset.status}
                                onChange={(e) =>
                                  onUpdateAssetStatus(asset.id, e.target.value as AssetItem['status'])
                                }
                                className={`px-2 py-1 text-xs font-medium border border-slate-300 rounded-md bg-white disabled:opacity-60 ${
                                  asset.status === 'Degraded'
                                    ? 'text-red-700'
                                    : asset.status === 'Maintenance' ||
                                        asset.status === 'Procured' ||
                                        asset.status === 'Requested'
                                      ? 'text-amber-700'
                                      : asset.status === 'Retired'
                                        ? 'text-slate-500'
                                        : 'text-emerald-700'
                                }`}
                              >
                                {LIFECYCLE_STATES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-3 text-end" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => openQrForAsset(asset)}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title="View & download QR tag"
                                aria-label={`QR tag for ${asset.name}`}
                              >
                                <QrCode className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Asset Lifecycle Detail & Operations */}
            <div className="xl:col-span-5 space-y-4">
              {selectedAsset ? (
                <div className="surface-elevated rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="text-xs font-mono text-blue-700 font-semibold">
                        {selectedAsset.assetCode || selectedAsset.id} · {selectedAsset.type}
                      </div>
                      <h2 className="font-display text-lg font-bold text-[#0B1120] mt-0.5">
                        {selectedAsset.name}
                      </h2>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        S/N: {selectedAsset.serialOrTag}
                        {selectedAsset.vendorName ? ` · Vendor: ${selectedAsset.vendorName}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openQrForAsset(selectedAsset)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#0B1120] bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-blue-700" />
                      QR Tag
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200/70">
                      <div className="text-[11px] text-slate-500">Assigned Custodian</div>
                      <div className="font-semibold text-[#0B1120] mt-0.5">{selectedAsset.ownerName}</div>
                      {selectedAsset.assignedToEmail && (
                        <div className="text-[11px] text-slate-500 truncate">{selectedAsset.assignedToEmail}</div>
                      )}
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200/70">
                      <div className="text-[11px] text-slate-500">Department &amp; Location</div>
                      <div className="font-semibold text-[#0B1120] mt-0.5">{selectedAsset.department}</div>
                      <div className="text-[11px] text-slate-500">{selectedAsset.location}</div>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200/70">
                      <div className="text-[11px] text-slate-500">Warranty &amp; Purchase</div>
                      <div className="font-mono font-semibold text-[#0B1120] mt-0.5">
                        {selectedAsset.warrantyExpiry || 'No expiry set'}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Purchased: {selectedAsset.purchaseDate || '—'}
                      </div>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200/70">
                      <div className="text-[11px] text-slate-500">Last Physical Audit</div>
                      <div className="font-mono font-semibold text-[#0B1120] mt-0.5">
                        {selectedAsset.lastAuditAt || 'Pending audit'}
                      </div>
                      {selectedAsset.expectedReturnAt && (
                        <div
                          className={`text-[11px] font-mono ${
                            isReturnOverdue(selectedAsset) ? 'text-red-700 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          Due back: {selectedAsset.expectedReturnAt}
                        </div>
                      )}
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActionError('');
                          setTransferDept(selectedAsset.department);
                          setTransferLocation(selectedAsset.location);
                          setActiveAction(activeAction === 'transfer' ? 'none' : 'transfer');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        Transfer
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleReturnSubmit}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Return to Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionError('');
                          setActiveAction(activeAction === 'maintenance' ? 'none' : 'maintenance');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        Log Maintenance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionError('');
                          setActiveAction(activeAction === 'audit' ? 'none' : 'audit');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verify Audit
                      </button>
                    </div>
                  )}

                  {actionError && (
                    <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                      {actionError}
                    </div>
                  )}

                  {activeAction === 'transfer' && canEdit && (
                    <form
                      onSubmit={handleTransferSubmit}
                      className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/40 space-y-2.5 text-xs"
                    >
                      <div className="font-semibold text-[#0B1120]">Transfer Asset to Employee</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={transferName}
                          onChange={(e) => setTransferName(e.target.value)}
                          placeholder="Employee full name *"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                        <input
                          type="email"
                          value={transferEmail}
                          onChange={(e) => setTransferEmail(e.target.value)}
                          placeholder="employee@company.com"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={transferDept}
                          onChange={(e) => setTransferDept(e.target.value)}
                          placeholder="Department"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={transferLocation}
                          onChange={(e) => setTransferLocation(e.target.value)}
                          placeholder="Office / Site"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={transferExpectedReturn}
                          onChange={(e) => setTransferExpectedReturn(e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                          title="Optional expected return date"
                        />
                        <input
                          type="text"
                          value={transferNote}
                          onChange={(e) => setTransferNote(e.target.value)}
                          placeholder="Handover note"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAction('none')}
                          className="px-3 py-1 text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="px-3 py-1.5 font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 cursor-pointer"
                        >
                          {actionBusy ? 'Saving...' : 'Confirm Transfer'}
                        </button>
                      </div>
                    </form>
                  )}

                  {activeAction === 'maintenance' && canEdit && (
                    <form
                      onSubmit={handleMaintenanceSubmit}
                      className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/40 space-y-2.5 text-xs"
                    >
                      <div className="font-semibold text-[#0B1120]">Log Maintenance / Repair</div>
                      <input
                        type="text"
                        required
                        value={maintSummary}
                        onChange={(e) => setMaintSummary(e.target.value)}
                        placeholder="Replaced battery pack / Firmware patched..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={maintCost}
                          onChange={(e) => setMaintCost(e.target.value)}
                          placeholder="Cost USD (optional)"
                          className="w-36 px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                        />
                        <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={maintSetStatus}
                            onChange={(e) => setMaintSetStatus(e.target.checked)}
                          />
                          Set status to Maintenance
                        </label>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAction('none')}
                          className="px-3 py-1 text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="px-3 py-1.5 font-semibold text-white bg-[#0B1120] rounded hover:bg-slate-800 cursor-pointer"
                        >
                          {actionBusy ? 'Saving...' : 'Save Maintenance Log'}
                        </button>
                      </div>
                    </form>
                  )}

                  {activeAction === 'audit' && canEdit && (
                    <form
                      onSubmit={handleAuditSubmit}
                      className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-2.5 text-xs"
                    >
                      <div className="font-semibold text-[#0B1120]">Record Inventory Audit Check</div>
                      <input
                        type="text"
                        value={auditNote}
                        onChange={(e) => setAuditNote(e.target.value)}
                        placeholder="Verification note"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAction('none')}
                          className="px-3 py-1 text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="px-3 py-1.5 font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                        >
                          {actionBusy ? 'Recording...' : 'Record Physical Audit'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Per-Item Lifecycle History */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-slate-500" />
                        Asset Lifecycle History ({itemHistory.length})
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubTab('cmdb')}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Inspect CMDB Dependencies
                      </button>
                    </div>
                    {itemHistory.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        No transfers, maintenance logs, or linked tickets recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-md max-h-60 overflow-y-auto">
                        {itemHistory.map((row) => (
                          <div key={row.id} className="px-3 py-2 text-xs">
                            <div className="flex items-center justify-between text-slate-500">
                              <span className="font-medium text-slate-800">{row.title}</span>
                              <span className="font-mono text-[11px] tabular-nums">
                                {formatRelativeTime(row.timestamp)}
                              </span>
                            </div>
                            <div className="text-slate-600 mt-0.5">{row.detail}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="surface-elevated rounded-xl p-6 text-center text-xs text-slate-500">
                  Select an asset to view QR tag, custody transfer, maintenance, and audit history.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'cmdb' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* CI Selector */}
          <div className="lg:col-span-4 surface-elevated rounded-xl divide-y divide-slate-100 overflow-hidden max-h-[680px] overflow-y-auto bg-white">
            <div className="ops-panel-header sticky top-0 z-10">
              <span className="text-xs font-bold text-[#0B1120]">Configuration Items ({assets.length})</span>
            </div>
            {assets.map((asset) => {
              const active = selectedAsset?.id === asset.id;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setSelectedAssetId(asset.id)}
                  className={`w-full text-start px-4 py-3 transition-colors cursor-pointer block ${
                    active ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#0B1120]">
                      {asset.assetCode || asset.id}
                    </span>
                    <span
                      className={
                        asset.status === 'Degraded'
                          ? 'text-red-700 font-medium'
                          : asset.status === 'Maintenance'
                            ? 'text-amber-700 font-medium'
                            : asset.status === 'Retired'
                              ? 'text-slate-400'
                              : 'text-emerald-700'
                      }
                    >
                      {asset.status}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#0B1120] mt-0.5">{asset.name}</div>
                  <div className="text-xs text-slate-500">
                    {asset.type} · {asset.environment || 'Corporate'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive CMDB Topology, Transitive Blast Radius & Per-Item History */}
          <div className="lg:col-span-8 space-y-4">
            {selectedAsset && (
              <div className="surface-elevated rounded-xl p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {selectedAsset.assetCode || selectedAsset.id} · {selectedAsset.type} · {selectedAsset.serialOrTag} ·{' '}
                      {selectedAsset.location}
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#0B1120] mt-0.5">
                      {selectedAsset.name}
                    </h2>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Owner: {selectedAsset.ownerName} ({selectedAsset.department})
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openQrForAsset(selectedAsset)}
                      className="px-2.5 py-1 text-xs font-semibold text-[#0B1120] bg-slate-100 hover:bg-slate-200 rounded inline-flex items-center gap-1 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-blue-700" />
                      QR
                    </button>
                    <span
                      className={`text-xs font-semibold ${
                        selectedAsset.status === 'Degraded'
                          ? 'text-red-700'
                          : selectedAsset.status === 'Maintenance'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {selectedAsset.status}
                    </span>
                  </div>
                </div>

                {/* Transitive Failure Impact Analysis */}
                <div className="border border-slate-200 rounded-md bg-slate-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        Failure Impact Analysis: If {selectedAsset.assetCode || selectedAsset.id} fails,{' '}
                        {blastRadius.length} downstream {blastRadius.length === 1 ? 'item is' : 'items are'} affected
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">Direct + Transitive Blast Radius</span>
                  </div>

                  {blastRadius.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      No downstream services or networks depend on {selectedAsset.assetCode || selectedAsset.id}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {blastRadius.map(({asset, hop, viaRelation}) => (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => setSelectedAssetId(asset.id)}
                          className="text-start p-2.5 bg-white border border-slate-200 rounded-md hover:border-blue-400 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                            <span>
                              {asset.assetCode || asset.id} · {asset.type}
                            </span>
                            <span className="text-amber-700 font-medium">
                              Hop {hop} ({viaRelation.replace('_', ' ')})
                            </span>
                          </div>
                          <div className="text-xs font-medium text-slate-900 mt-0.5 truncate">{asset.name}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Direct Dependency Diagram */}
                <div className="border border-slate-200 rounded-md bg-white p-4">
                  <div className="text-xs font-semibold text-slate-700 mb-3">Direct Dependency Topology</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-slate-500">
                        Direct Dependents ({downstream.length})
                      </div>
                      {downstream.length === 0 ? (
                        <div className="p-2.5 text-xs text-slate-400 border border-dashed border-slate-200 rounded">
                          None mapped
                        </div>
                      ) : (
                        downstream.map((rel) => {
                          const src = assets.find((a) => a.id === rel.sourceAssetId);
                          if (!src) return null;
                          return (
                            <button
                              key={rel.id}
                              type="button"
                              onClick={() => setSelectedAssetId(src.id)}
                              className="w-full text-start p-2.5 bg-slate-50/70 border border-slate-200 rounded-md hover:border-blue-400 transition-colors cursor-pointer"
                            >
                              <div className="text-[11px] font-mono text-slate-500 flex justify-between">
                                <span>{src.id}</span>
                                <span>{rel.relationType.replace('_', ' ')}</span>
                              </div>
                              <div className="text-xs font-medium text-slate-900 truncate mt-0.5">{src.name}</div>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="flex flex-col items-center">
                      <div className="w-full p-4 bg-[#0B1120] text-white rounded-lg border border-slate-800 shadow-md text-center">
                        <div className="text-[11px] font-mono text-blue-300">
                          {selectedAsset.assetCode || selectedAsset.id} · {selectedAsset.type}
                        </div>
                        <div className="font-display text-sm font-bold mt-0.5">{selectedAsset.name}</div>
                        <div className="text-[11px] text-slate-300 mt-1">
                          Lifecycle: {selectedAsset.status}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-slate-500">
                        Relies On Upstream ({upstream.length})
                      </div>
                      {upstream.length === 0 ? (
                        <div className="p-2.5 text-xs text-slate-400 border border-dashed border-slate-200 rounded">
                          Root dependency
                        </div>
                      ) : (
                        upstream.map((rel) => {
                          const target = assets.find((a) => a.id === rel.targetAssetId);
                          if (!target) return null;
                          return (
                            <button
                              key={rel.id}
                              type="button"
                              onClick={() => setSelectedAssetId(target.id)}
                              className="w-full text-start p-2.5 bg-slate-50/70 border border-slate-200 rounded-md hover:border-blue-400 transition-colors cursor-pointer"
                            >
                              <div className="text-[11px] font-mono text-slate-500 flex justify-between">
                                <span>{target.id}</span>
                                <span>{rel.relationType.replace('_', ' ')}</span>
                              </div>
                              <div className="text-xs font-medium text-slate-900 truncate mt-0.5">{target.name}</div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                {(upstream.length > 0 || downstream.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-slate-200 rounded-md p-3.5 space-y-2">
                      <div className="text-xs font-semibold text-slate-800">Upstream Links</div>
                      {upstream.length === 0 ? (
                        <div className="text-xs text-slate-400">No upstream links.</div>
                      ) : (
                        upstream.map((rel) => {
                          const target = assets.find((a) => a.id === rel.targetAssetId);
                          return (
                            <div
                              key={rel.id}
                              className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-b-0"
                            >
                              <span className="text-slate-700 truncate">
                                <span className="font-mono text-slate-500">
                                  {rel.relationType.replace('_', ' ')}
                                </span>{' '}
                                <ArrowRight className="w-3 h-3 inline text-slate-400" />{' '}
                                {target?.id} {target?.name}
                              </span>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveRelation(rel.id)}
                                  className="text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                                  aria-label="Remove dependency"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="border border-slate-200 rounded-md p-3.5 space-y-2">
                      <div className="text-xs font-semibold text-slate-800">Downstream Links</div>
                      {downstream.length === 0 ? (
                        <div className="text-xs text-slate-400">No downstream links.</div>
                      ) : (
                        downstream.map((rel) => {
                          const src = assets.find((a) => a.id === rel.sourceAssetId);
                          return (
                            <div
                              key={rel.id}
                              className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-b-0"
                            >
                              <span className="text-slate-700 truncate">
                                {src?.id} {src?.name}{' '}
                                <span className="font-mono text-slate-500">
                                  ({rel.relationType.replace('_', ' ')})
                                </span>
                              </span>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveRelation(rel.id)}
                                  className="text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                                  aria-label="Remove dependency"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-semibold text-slate-800">Linked Work:</span>
                    {tickets
                      .filter((t) => t.assetId === selectedAsset.id)
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onOpenTicket(t.id)}
                          className="font-mono text-blue-700 hover:underline cursor-pointer"
                        >
                          {t.ticketNumber || t.id} ({t.status})
                        </button>
                      ))}
                    {problems
                      .filter((p) => p.assetId === selectedAsset.id)
                      .map((p) => (
                        <span key={p.id} className="font-mono text-amber-700">
                          {p.id} ({p.status})
                        </span>
                      ))}
                    {changes
                      .filter((c) => c.assetId === selectedAsset.id)
                      .map((c) => (
                        <span key={c.id} className="font-mono text-slate-700">
                          {c.id} ({c.status})
                        </span>
                      ))}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-slate-500" />
                      Per-Item History ({itemHistory.length})
                    </div>
                    {itemHistory.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        No lifecycle events or linked tickets recorded for {selectedAsset.id}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-md max-h-56 overflow-y-auto">
                        {itemHistory.map((row) => (
                          <div key={row.id} className="px-3 py-2 text-xs">
                            <div className="flex items-center justify-between text-slate-500">
                              <span className="font-medium text-slate-800">{row.title}</span>
                              <span className="font-mono text-[11px] tabular-nums">
                                {formatRelativeTime(row.timestamp)}
                              </span>
                            </div>
                            <div className="text-slate-600 mt-0.5">{row.detail}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {canEdit && (
              <form
                onSubmit={handleAddLink}
                className="surface-elevated rounded-xl p-4 flex flex-wrap items-center gap-3"
              >
                <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-xs font-semibold text-[#0B1120]">Map CI Relationship:</span>
                <select
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="ops-select !w-auto"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode || a.id} · {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={relationType}
                  onChange={(e) => setRelationType(e.target.value as CmdbRelation['relationType'])}
                  className="ops-select !w-auto"
                >
                  <option value="depends_on">depends on</option>
                  <option value="authenticates">authenticates via</option>
                  <option value="routes_to">routes traffic to</option>
                  <option value="reads_from">reads from</option>
                  <option value="hosts">hosts</option>
                </select>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="ops-select !w-auto"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode || a.id} · {a.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={sourceId === targetId}
                  className="ops-btn-dark"
                >
                  Add Relationship
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <AssetQrModal
        open={qrModalOpen}
        mode={qrModalMode}
        asset={qrTargetAsset}
        assets={assets}
        onClose={() => setQrModalOpen(false)}
        onLocateAsset={(id) => {
          setSelectedAssetId(id);
          setSubTab('assets');
          setSearchQuery('');
          setTypeFilter('All');
          setStatusFilter('All');
          setOwnerFilter('All');
        }}
      />
    </div>
  );
}
