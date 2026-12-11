import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSearch,
  GitBranch,
  Loader2,
  Pencil,
  Radar,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { HelpTip } from '../components/ui/HelpTip';
import { useBriefStore } from '../hooks/briefContext';
import { useI18n } from '../i18n';
import type { TranslationKey } from '../i18n';
import {
  analyzeScopeCreepApi,
  changeRequestActionApi,
  fetchScopeRadarSummaryApi,
  listChangeRequestsApi,
  scanScopeIntegrationsApi,
} from '../services/api';
import type {
  ChangeRequestAction,
  ChangeRequestItem,
  ChangeRequestStatus,
  ScopeClassification,
  ScopeRadarSummary,
} from '../types/brief';

type BadgeTone = 'neutral' | 'success' | 'warning' | 'error' | 'dark' | 'lime';
type ClassFilter = 'all' | ScopeClassification;
type StatusFilter = 'all' | 'open' | ChangeRequestStatus;
type SourceKind = 'manual' | 'client_message' | 'developer_task';

const CLASS_TONE: Record<ScopeClassification, BadgeTone> = {
  IN_SCOPE: 'success',
  OUT_OF_SCOPE: 'error',
  AMBIGUOUS: 'warning',
};

const STATUS_TONE: Record<ChangeRequestStatus, BadgeTone> = {
  in_scope: 'success',
  needs_clarification: 'warning',
  proposed: 'warning',
  awaiting_client: 'dark',
  clarification_requested: 'warning',
  approved: 'success',
  rejected: 'neutral',
  withdrawn: 'neutral',
};

const OPEN_STATUSES: ChangeRequestStatus[] = ['proposed', 'needs_clarification', 'clarification_requested', 'awaiting_client'];
const STATUS_ORDER: ChangeRequestStatus[] = [
  'proposed',
  'needs_clarification',
  'clarification_requested',
  'awaiting_client',
  'approved',
  'rejected',
  'in_scope',
  'withdrawn',
];
const LEVEL_KEY: Record<'high' | 'medium' | 'low', TranslationKey> = {
  high: 'common.levelHigh',
  medium: 'common.levelMedium',
  low: 'common.levelLow',
};
const inputClass =
  'w-full px-3 py-2 rounded-xl border border-[#e6e9f7] bg-white/85 text-[13px] text-[#171b3c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50';

export function ScopeCreepRadarPage() {
  const { activeBrief, refreshBriefs, showToast } = useBriefStore();
  const { t, tx, formatNumber, formatDate } = useI18n();
  const [items, setItems] = useState<ChangeRequestItem[]>([]);
  const [summary, setSummary] = useState<ScopeRadarSummary | null>(null);
  const [title, setTitle] = useState('');
  const [requestText, setRequestText] = useState('');
  const [source, setSource] = useState<SourceKind>('client_message');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [classFilter, setClassFilter] = useState<ClassFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const briefId = activeBrief?.id;
  const errMsg = useCallback(
    (err: unknown, fallback: TranslationKey) => (err instanceof Error && err.message ? err.message : t(fallback)),
    [t]
  );

  const money = useCallback(
    (amount: number, currency: string) => {
      try {
        return formatNumber(amount, { style: 'currency', currency, maximumFractionDigits: 0 });
      } catch {
        return `${currency} ${formatNumber(amount, { maximumFractionDigits: 0 })}`;
      }
    },
    [formatNumber]
  );

  const loadAll = useCallback(async () => {
    if (!briefId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [list, sum] = await Promise.all([listChangeRequestsApi(briefId), fetchScopeRadarSummaryApi(briefId)]);
      setItems(list);
      setSummary(sum);
    } catch (err) {
      setLoadError(errMsg(err, 'scopeCreep.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [briefId, errMsg]);

  const refreshSummary = useCallback(async () => {
    if (!briefId) return;
    try {
      setSummary(await fetchScopeRadarSummaryApi(briefId));
    } catch {
      /* the list is still usable; the stats refresh on next load */
    }
  }, [briefId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!briefId) return;
    if (requestText.trim().length < 5) {
      showToast(t('scopeCreep.textTooShort'), 'error');
      return;
    }
    setSubmitting(true);
    try {
      const created = await analyzeScopeCreepApi(briefId, {
        title: title.trim() || t('scopeCreep.defaultTitle'),
        requestText: requestText.trim(),
        mode: 'auto',
        source,
      });
      setItems((prev) => [created, ...prev]);
      setTitle('');
      setRequestText('');
      showToast(tx(`scopeCreep.analyzed_${created.classification}`), created.classification === 'IN_SCOPE' ? 'success' : 'info');
      void refreshSummary();
    } catch (err) {
      showToast(errMsg(err, 'scopeCreep.actionFailed'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScan = async () => {
    if (!briefId) return;
    setScanning(true);
    try {
      const res = await scanScopeIntegrationsApi(briefId);
      if (res.created.length) setItems((prev) => [...res.created, ...prev]);
      if (res.scanned === 0) {
        showToast(
          !res.githubConnected && !res.jiraConnected ? t('scopeCreep.scanNotConnected') : t('scopeCreep.scanNothing'),
          'info'
        );
      } else {
        showToast(
          t('scopeCreep.scanResult', {
            scanned: res.scanned,
            created: res.created.length,
            skipped: res.skippedDuplicates,
          }),
          'success'
        );
      }
      void refreshSummary();
    } catch (err) {
      showToast(errMsg(err, 'scopeCreep.actionFailed'), 'error');
    } finally {
      setScanning(false);
    }
  };

  const runAction = useCallback(
    async (
      cr: ChangeRequestItem,
      action: ChangeRequestAction,
      extra: { note?: string; estimatedAdditionalHours?: number } = {}
    ): Promise<boolean> => {
      if (!briefId) return false;
      try {
        const updated = await changeRequestActionApi(briefId, cr.id, { action, ...extra });
        setItems((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        showToast(tx(`scopeCreep.toast_${action}`), action === 'reject' || action === 'withdraw' ? 'info' : 'success');
        if (action === 'record_client_approval') await refreshBriefs();
        void refreshSummary();
        return true;
      } catch (err) {
        showToast(errMsg(err, 'scopeCreep.actionFailed'), 'error');
        return false;
      }
    },
    [briefId, errMsg, refreshBriefs, refreshSummary, showToast, tx]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((c) => {
      if (classFilter !== 'all' && c.classification !== classFilter) return false;
      if (statusFilter === 'open' && !OPEN_STATUSES.includes(c.status)) return false;
      if (statusFilter !== 'all' && statusFilter !== 'open' && c.status !== statusFilter) return false;
      if (q && !`${c.title} ${c.requestText} ${c.relatedRequirementCodes.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, classFilter, statusFilter, query]);

  if (!activeBrief) {
    return (
      <EmptyState
        icon={<Radar className="h-6 w-6" />}
        title={t('scopeCreep.noProjectTitle')}
        description={t('scopeCreep.noProjectDesc')}
      />
    );
  }

  const ref = summary?.reference;
  const basisLabel = ref ? tx(`scopeCreep.basis_${ref.basis}`, ref.basis, { version: ref.versionNumber ?? '' }) : '';

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-[26px] font-semibold text-[#171b3c]">{t('scopeCreep.title')}</h1>
          <HelpTip term={t('scopeCreep.helpTerm')} explanation={t('scopeCreep.helpText')} />
        </div>
        <p className="text-[14px] text-[#66708f] mt-1">
          {t('scopeCreep.subtitle', { name: activeBrief.name })}
        </p>
      </div>

      {loadError && (
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-3 border-[#f2c9c9] bg-[#fff6f6]">
          <p role="alert" className="text-[13px] text-[#a23b3b]">{loadError}</p>
          <Button size="sm" variant="secondary" onClick={() => void loadAll()} leftIcon={<RotateCcw className="h-3.5 w-3.5" />}>
            {t('common.retry')}
          </Button>
        </Card>
      )}

      {summary && ref && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card padding="lg" className="space-y-2 lg:col-span-2">
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[#66708f]">
              <FileSearch className="h-4 w-4 text-[#7769d8]" aria-hidden="true" />
              {t('scopeCreep.referenceTitle')}
            </div>
            <p className="text-[16px] font-semibold text-[#171b3c]">{basisLabel}</p>
            {ref.basis !== 'approved_agreement' && (
              <p className="flex items-start gap-2 rounded-lg border border-[#f3dfb1] bg-[#fffaf0] px-3 py-2 text-[12.5px] text-[#8a5a00]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {ref.basis === 'pending_agreement' ? t('scopeCreep.basisWarnPending') : t('scopeCreep.basisWarnBrief')}
              </p>
            )}
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#4c5577]">
              <li>{t('scopeCreep.refRequirements', { count: ref.confirmedRequirementCount })}</li>
              <li>{t('scopeCreep.refAcceptance', { count: ref.acceptanceCriteriaCount })}</li>
              <li>{t('scopeCreep.refExclusions', { count: ref.outOfScopeCount })}</li>
              <li>{t('scopeCreep.refApprovedChanges', { count: ref.approvedChangeCount })}</li>
              {ref.budgetRange && <li>{t('scopeCreep.refBudget', { value: ref.budgetRange })}</li>}
              {ref.targetDeadline && <li>{t('scopeCreep.refDeadline', { value: ref.targetDeadline })}</li>}
            </ul>
            <p className="text-[12px] text-[#7a83a3]">
              {t('scopeCreep.rateNote', { rate: money(summary.hourlyRate, summary.currencyCode) })}
            </p>
          </Card>

          <Card padding="lg" className="space-y-2">
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[#66708f]">
              <GitBranch className="h-4 w-4 text-[#7769d8]" aria-hidden="true" />
              {t('scopeCreep.integrationsTitle')}
            </div>
            {!summary.integrations.githubRepo && !summary.integrations.jiraProject ? (
              <p className="text-[12.5px] text-[#66708f]">{t('scopeCreep.integrationsNone')}</p>
            ) : (
              <ul className="space-y-1 text-[12.5px] text-[#4c5577]">
                {summary.integrations.githubRepo && (
                  <li>
                    {t('scopeCreep.integrationGithub', {
                      repo: summary.integrations.githubRepo,
                      count: summary.integrations.githubUnlinkedEvents,
                    })}
                  </li>
                )}
                {summary.integrations.jiraProject && (
                  <li>
                    {t('scopeCreep.integrationJira', {
                      project: summary.integrations.jiraProject,
                      count: summary.integrations.jiraUnlinkedEvents,
                    })}
                  </li>
                )}
                {summary.integrations.unanalysedItems > 0 && (
                  <li className="font-medium text-[#8a5a00]">
                    {t('scopeCreep.integrationUnanalysed', { count: summary.integrations.unanalysedItems })}
                  </li>
                )}
              </ul>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleScan()}
              disabled={scanning}
              leftIcon={scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
            >
              {scanning ? t('scopeCreep.scanning') : t('scopeCreep.scanButton')}
            </Button>
          </Card>
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          <Stat label={t('scopeCreep.statTotal')} value={formatNumber(summary.total)} />
          <Stat label={t('scopeCreep.statInScope')} value={formatNumber(summary.inScope)} tone="text-[#2c7a4b]" />
          <Stat label={t('scopeCreep.statOutOfScope')} value={formatNumber(summary.outOfScope)} tone="text-[#b43c3c]" />
          <Stat label={t('scopeCreep.statAmbiguous')} value={formatNumber(summary.ambiguous)} tone="text-[#a66a00]" />
          <Stat label={t('scopeCreep.statPending')} value={formatNumber(summary.pendingChangeRequests)} />
          <Stat label={t('scopeCreep.statAwaiting')} value={formatNumber(summary.awaitingClient)} />
          <Stat
            label={t('scopeCreep.statPendingValue')}
            value={money(summary.pendingCost, summary.currencyCode)}
            sub={t('scopeCreep.hoursShort', { hours: formatNumber(summary.pendingHours) })}
          />
          <Stat
            label={t('scopeCreep.statApprovedValue')}
            value={money(summary.approvedCost, summary.currencyCode)}
            sub={`${t('scopeCreep.hoursShort', { hours: formatNumber(summary.approvedHours) })} · ${t('scopeCreep.statApproved')} ${formatNumber(summary.approved)} · ${t('scopeCreep.statRejected')} ${formatNumber(summary.rejected)}`}
          />
        </div>
      )}

      <Card padding="lg">
        <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-3" noValidate>
          <h2 className="text-[15px] font-semibold text-[#171b3c]">{t('scopeCreep.formTitle')}</h2>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <div>
              <label htmlFor="scr-title" className="mb-1 block text-[12px] font-medium text-[#4c5577]">
                {t('scopeCreep.formTitleLabel')}
              </label>
              <input
                id="scr-title"
                type="text"
                maxLength={240}
                placeholder={t('scopeCreep.formTitlePlaceholder')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="scr-source" className="mb-1 block text-[12px] font-medium text-[#4c5577]">
                {t('scopeCreep.formSourceLabel')}
              </label>
              <select
                id="scr-source"
                value={source}
                onChange={(e) => setSource(e.target.value as SourceKind)}
                className={inputClass}
              >
                <option value="client_message">{t('scopeCreep.source_client_message')}</option>
                <option value="developer_task">{t('scopeCreep.source_developer_task')}</option>
                <option value="manual">{t('scopeCreep.source_manual')}</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="scr-text" className="mb-1 block text-[12px] font-medium text-[#4c5577]">
              {t('scopeCreep.formTextLabel')}
            </label>
            <textarea
              id="scr-text"
              rows={3}
              maxLength={8000}
              placeholder={t('scopeCreep.formTextPlaceholder')}
              value={requestText}
              onChange={(e) => setRequestText(e.target.value)}
              className={inputClass}
            />
          </div>
          <Button
            type="submit"
            variant="lime"
            size="sm"
            disabled={submitting || !requestText.trim()}
            leftIcon={submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          >
            {submitting ? t('scopeCreep.analyzing') : t('scopeCreep.analyze')}
          </Button>
        </form>
      </Card>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('scopeCreep.filterLabel')}>
        {(['all', 'IN_SCOPE', 'OUT_OF_SCOPE', 'AMBIGUOUS'] as ClassFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={classFilter === f}
            onClick={() => setClassFilter(f)}
            className={`rounded-full border px-3 py-1 text-[12px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50 ${
              classFilter === f ? 'border-[#171b3c] bg-[#171b3c] text-white' : 'border-[#e2e6f5] bg-white text-[#4c5577] hover:bg-[#f4f6fc]'
            }`}
          >
            {f === 'all' ? t('scopeCreep.filterAll') : tx(`scopeCreep.class_${f}`)}
          </button>
        ))}
        <select
          aria-label={t('scopeCreep.filterLabel')}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-full border border-[#e2e6f5] bg-white px-3 py-1 text-[12px] text-[#4c5577] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50"
        >
          <option value="all">{t('scopeCreep.filterAll')}</option>
          <option value="open">{t('scopeCreep.filterOpen')}</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {tx(`scopeCreep.status_${s}`)}
            </option>
          ))}
        </select>
        <div className="relative ml-auto min-w-[180px] flex-1 sm:flex-none">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a93b3]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('scopeCreep.searchPlaceholder')}
            aria-label={t('scopeCreep.searchPlaceholder')}
            className="w-full rounded-full border border-[#e2e6f5] bg-white py-1.5 pl-8 pr-3 text-[12.5px] text-[#171b3c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50"
          />
        </div>
      </div>

      {loading ? (
        <Card padding="lg" className="flex items-center justify-center gap-2 py-12 text-[#66708f]">
          <Loader2 className="h-5 w-5 animate-spin text-[#7769d8]" aria-hidden="true" />
          <span role="status">{t('scopeCreep.loading')}</span>
        </Card>
      ) : items.length === 0 ? (
        <Card padding="lg" className="py-8 text-center">
          <p className="text-[14px] font-semibold text-[#171b3c]">{t('scopeCreep.emptyTitle')}</p>
          <p className="mt-1 text-[13px] text-[#66708f]">{t('scopeCreep.emptyDesc')}</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card padding="lg" className="py-8 text-center text-[13px] text-[#66708f]">
          {t('scopeCreep.emptyFiltered')}
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((cr) => (
            <ChangeRequestCard key={cr.id} cr={cr} onAction={runAction} money={money} formatDate={formatDate} />
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone = 'text-[#171b3c]' }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <Card padding="md" className="min-w-0">
      <p className="truncate text-[11.5px] font-medium text-[#66708f]" title={label}>
        {label}
      </p>
      <p className={`mt-1 text-[20px] font-semibold ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-[#8a93b3]">{sub}</p>}
    </Card>
  );
}

interface CardProps {
  cr: ChangeRequestItem;
  onAction: (
    cr: ChangeRequestItem,
    action: ChangeRequestAction,
    extra?: { note?: string; estimatedAdditionalHours?: number }
  ) => Promise<boolean>;
  money: (amount: number, currency: string) => string;
  formatDate: (input: string | number | Date, options?: Intl.DateTimeFormatOptions) => string;
}

function ChangeRequestCard({ cr, onAction, money, formatDate }: CardProps) {
  const { t, tx, formatNumber } = useI18n();
  const [busy, setBusy] = useState<ChangeRequestAction | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [editingEstimate, setEditingEstimate] = useState(false);
  const [hours, setHours] = useState(cr.estimatedAdditionalHours ? String(cr.estimatedAdditionalHours) : '');
  const [composing, setComposing] = useState(false);
  const [note, setNote] = useState(cr.freelancerResponse ?? '');
  const [estimateError, setEstimateError] = useState<string | null>(null);

  const isOpen = OPEN_STATUSES.includes(cr.status);
  const canSend = ['proposed', 'needs_clarification', 'clarification_requested'].includes(cr.status);
  const canEditEstimate = isOpen;
  const canReopen = ['rejected', 'withdrawn', 'in_scope'].includes(cr.status);

  const act = async (action: ChangeRequestAction, extra: { note?: string; estimatedAdditionalHours?: number } = {}) => {
    setBusy(action);
    const ok = await onAction(cr, action, extra);
    setBusy(null);
    return ok;
  };

  const saveEstimate = async () => {
    const n = Number(hours);
    if (!Number.isFinite(n) || n <= 0) {
      setEstimateError(t('scopeCreep.estimateInvalid'));
      return;
    }
    setEstimateError(null);
    if (await act('update_estimate', { estimatedAdditionalHours: n })) setEditingEstimate(false);
  };

  const questionText = (q: ChangeRequestItem['clarificationQuestions'][number]) =>
    tx(`scopeCreep.q_${q.code}`, q.text, q.params);

  const basisLabel = (() => {
    if (!cr.estimateAvailable) return null;
    const cat = cr.estimateCategory ?? '';
    if (cat === 'freelancer') return t('scopeCreep.estimateBasis_freelancer');
    if (cr.analysisMode === 'gemini') return t('scopeCreep.estimateBasis_gemini');
    return t('scopeCreep.estimateBasis_rules', { category: tx(`scopeCreep.category_${cat || 'general'}`, cat) });
  })();

  const daysLabel =
    cr.estimatedDaysMin && cr.estimatedDaysMax
      ? cr.estimatedDaysMin === cr.estimatedDaysMax
        ? t('scopeCreep.estimateDaysSingle', { days: cr.estimatedDaysMin })
        : t('scopeCreep.estimateDays', { min: cr.estimatedDaysMin, max: cr.estimatedDaysMax })
      : null;

  return (
    <Card padding="lg" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={CLASS_TONE[cr.classification]} dot>
              {tx(`scopeCreep.class_${cr.classification}`)}
            </Badge>
            <Badge tone={STATUS_TONE[cr.status]}>{tx(`scopeCreep.status_${cr.status}`)}</Badge>
            <Badge tone="neutral">{t('scopeCreep.confidence', { level: t(LEVEL_KEY[cr.confidence]) })}</Badge>
            {cr.revision > 1 && <Badge tone="neutral">{t('scopeCreep.revision', { n: cr.revision })}</Badge>}
          </div>
          <h3 className="mt-2 break-words text-[16px] font-semibold text-[#171b3c]">{cr.title}</h3>
          <p className="mt-0.5 text-[11.5px] text-[#8a93b3]">
            {t('scopeCreep.fromSource', { source: tx(`scopeCreep.source_${cr.source}`, cr.source) })}
            {cr.sourceRef ? ` · ${cr.sourceRef}` : ''} ·{' '}
            {cr.analysisMode === 'gemini'
              ? t('scopeCreep.analysisGemini')
              : cr.analysisMode === 'rules'
                ? t('scopeCreep.analysisRules')
                : t('scopeCreep.analysisLegacy')}{' '}
            · {formatDate(cr.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-[#e6e9f7] bg-white/70 px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a93b3]">{t('scopeCreep.originalRequest')}</p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-[#3c4568]">“{cr.requestText}”</p>
      </div>

      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a93b3]">{t('scopeCreep.explanation')}</p>
        <p className="mt-0.5 text-[13px] text-[#4c5577]">{cr.explanation}</p>
      </div>

      {cr.relatedRequirementCodes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12px] text-[#66708f]">{t('scopeCreep.relatedRequirements')}:</span>
          {cr.relatedRequirementCodes.map((code) => (
            <span key={code} className="rounded-md bg-[#eef0fc] px-2 py-0.5 text-[11px] font-semibold text-[#5148a9]">
              {code}
            </span>
          ))}
        </div>
      )}

      {cr.evidence.length > 0 && (
        <div className="rounded-lg border border-[#e2e6f5] bg-[#f6f7fd] px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a93b3]">{t('scopeCreep.evidenceTitle')}</p>
          <ul className="mt-1 space-y-1.5">
            {cr.evidence.map((ev, i) => (
              <li key={`${ev.kind}-${ev.reference ?? i}-${i}`} className="text-[12.5px] text-[#4c5577]">
                <span
                  className={`mr-1.5 rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                    ev.kind === 'out_of_scope' ? 'bg-[#fde8e8] text-[#a23b3b]' : 'bg-white text-[#5148a9]'
                  }`}
                >
                  {tx(`scopeCreep.evidence_${ev.kind}`, ev.kind)}
                  {ev.reference && ev.kind !== 'approved_change' ? ` ${ev.reference}` : ''}
                </span>
                {ev.kind === 'no_match' ? null : <span className="font-medium text-[#171b3c]">{ev.title}</span>}
                {ev.quote && ev.quote !== ev.title && <span className="block pl-1 text-[#66708f]">“{ev.quote}”</span>}
                {ev.overlapTerms.length > 0 && (
                  <span className="block pl-1 text-[11px] text-[#8a93b3]">
                    {t('scopeCreep.matchedTerms', { terms: ev.overlapTerms.join(', ') })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {cr.clarificationQuestions.length > 0 && (
        <div className="rounded-lg border border-[#f3dfb1] bg-[#fffaf0] px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a5a00]">{t('scopeCreep.questionsTitle')}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[12.5px] text-[#5e4a1a]">
            {cr.clarificationQuestions.map((q, i) => (
              <li key={`${q.code}-${i}`}>{questionText(q)}</li>
            ))}
          </ul>
        </div>
      )}

      {cr.classification !== 'IN_SCOPE' && (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2 rounded-lg border border-[#e6e9f7] px-3 py-2 text-[12.5px] text-[#4c5577]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a93b3]">{t('scopeCreep.estimateTitle')}</p>
            {cr.estimateAvailable ? (
              <p className="mt-0.5">
                <strong className="text-[#171b3c]">
                  {t('scopeCreep.estimateHours', { hours: formatNumber(cr.estimatedAdditionalHours) })}
                </strong>{' '}
                · {money(cr.estimatedAdditionalCost, cr.currencyCode)}
                {daysLabel && (
                  <span className="inline-flex items-center gap-1">
                    {' '}
                    · <Clock className="h-3 w-3" aria-hidden="true" /> {daysLabel}
                  </span>
                )}
                {basisLabel && <span className="block text-[11px] text-[#8a93b3]">{basisLabel}</span>}
              </p>
            ) : (
              <p className="mt-0.5">
                <strong className="text-[#171b3c]">{t('scopeCreep.estimateNone')}</strong>
                {cr.classification === 'OUT_OF_SCOPE' && (
                  <span className="block text-[11px] text-[#8a93b3]">{t('scopeCreep.estimateNoneHint')}</span>
                )}
              </p>
            )}
          </div>
          {cr.dependencies.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a93b3]">{t('scopeCreep.dependencies')}</p>
              <p className="mt-0.5">{cr.dependencies.join(' · ')}</p>
            </div>
          )}
          {canEditEstimate && !editingEstimate && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              leftIcon={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => setEditingEstimate(true)}
            >
              {cr.estimateAvailable ? t('scopeCreep.actionEditEstimate') : t('scopeCreep.actionAddEstimate')}
            </Button>
          )}
          {editingEstimate && (
            <div className="flex w-full flex-wrap items-end gap-2">
              <div>
                <label htmlFor={`hrs-${cr.id}`} className="mb-1 block text-[11.5px] font-medium text-[#4c5577]">
                  {t('scopeCreep.estimateHoursLabel')}
                </label>
                <input
                  id={`hrs-${cr.id}`}
                  type="number"
                  min={0.5}
                  step={0.5}
                  inputMode="decimal"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  aria-invalid={!!estimateError}
                  className="w-28 rounded-lg border border-[#e6e9f7] px-2 py-1.5 text-[13px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50"
                />
              </div>
              <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void saveEstimate()}>
                {busy === 'update_estimate' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('scopeCreep.estimateSave')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditingEstimate(false)}>
                {t('common.cancel')}
              </Button>
              {estimateError && (
                <p role="alert" className="w-full text-[12px] text-[#a23b3b]">
                  {estimateError}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {(cr.freelancerResponse || cr.clientResponse) && (
        <div className="grid gap-2 sm:grid-cols-2">
          {cr.freelancerResponse && (
            <div className="rounded-lg bg-[#f4f6fc] px-3 py-2 text-[12.5px] text-[#4c5577]">
              <p className="text-[11px] font-semibold text-[#8a93b3]">{t('scopeCreep.freelancerResponse')}</p>
              <p className="whitespace-pre-wrap">{cr.freelancerResponse}</p>
            </div>
          )}
          {cr.clientResponse && (
            <div className="rounded-lg bg-[#eefaf2] px-3 py-2 text-[12.5px] text-[#2f5b40]">
              <p className="text-[11px] font-semibold text-[#5f8a70]">{t('scopeCreep.clientResponse')}</p>
              <p className="whitespace-pre-wrap">{cr.clientResponse}</p>
            </div>
          )}
        </div>
      )}

      <div className="rounded-lg bg-[#f7f5ff] px-3 py-2 text-[12.5px] text-[#4a3f9a]">
        <strong>{t('scopeCreep.recommendedTitle')}:</strong>{' '}
        {tx(`scopeCreep.rec_${cr.recommendedAction}`, t('scopeCreep.rec_review'))}
      </div>

      {cr.resultingVersionNumber && (
        <p className="text-[12px] font-medium text-[#2c7a4b]">
          {t('scopeCreep.resultingVersion', { version: cr.resultingVersionNumber })}
        </p>
      )}

      {composing && (
        <div className="space-y-2">
          <label htmlFor={`note-${cr.id}`} className="block text-[12px] font-medium text-[#4c5577]">
            {t('scopeCreep.noteLabel')}
          </label>
          <textarea
            id={`note-${cr.id}`}
            rows={3}
            maxLength={4000}
            value={note}
            placeholder={t('scopeCreep.notePlaceholder')}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={busy !== null}
              leftIcon={busy === 'send_to_client' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              onClick={async () => {
                if (await act('send_to_client', { note: note.trim() || undefined })) setComposing(false);
              }}
            >
              {cr.status === 'clarification_requested' ? t('scopeCreep.actionResend') : t('scopeCreep.actionSend')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setComposing(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-[#eef0f8] pt-3">
        {canSend && !composing && (
          <Button size="sm" variant="primary" leftIcon={<Send className="h-3.5 w-3.5" />} onClick={() => setComposing(true)} disabled={busy !== null}>
            {cr.status === 'clarification_requested' ? t('scopeCreep.actionResend') : t('scopeCreep.actionSend')}
          </Button>
        )}
        {isOpen && cr.classification !== 'IN_SCOPE' && (
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Check className="h-3.5 w-3.5" />}
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm(t('scopeCreep.confirmRecordApproval'))) void act('record_client_approval');
            }}
          >
            {t('scopeCreep.actionRecordApproval')}
          </Button>
        )}
        {isOpen && (
          <Button size="sm" variant="ghost" leftIcon={<X className="h-3.5 w-3.5" />} disabled={busy !== null} onClick={() => void act('reject')}>
            {t('scopeCreep.actionReject')}
          </Button>
        )}
        {cr.status !== 'approved' && cr.status !== 'withdrawn' && cr.status !== 'rejected' && cr.classification !== 'IN_SCOPE' && (
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act('mark_in_scope')}>
            {t('scopeCreep.actionMarkIn')}
          </Button>
        )}
        {(cr.status === 'in_scope' || (isOpen && cr.classification === 'AMBIGUOUS')) && (
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act('mark_out_of_scope')}>
            {t('scopeCreep.actionMarkOut')}
          </Button>
        )}
        {canReopen && cr.status !== 'in_scope' && (
          <Button size="sm" variant="ghost" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} disabled={busy !== null} onClick={() => void act('reopen')}>
            {t('scopeCreep.actionReopen')}
          </Button>
        )}
        {isOpen && (
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void act('withdraw')}>
            {t('scopeCreep.actionWithdraw')}
          </Button>
        )}
        {busy && busy !== 'send_to_client' && busy !== 'update_estimate' && (
          <Loader2 className="h-4 w-4 animate-spin text-[#7769d8]" aria-label={t('common.loading')} />
        )}
        {cr.events.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[#5148a9] hover:bg-[#f4f6fc] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50"
          >
            {showHistory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showHistory ? t('scopeCreep.historyHide') : t('scopeCreep.historyShow', { count: cr.events.length })}
          </button>
        )}
      </div>

      {showHistory && (
        <ol className="space-y-1.5 border-l-2 border-[#e6e9f7] pl-4">
          {cr.events.map((ev) => (
            <li key={ev.id} className="text-[12px] text-[#4c5577]">
              <span className="font-medium text-[#171b3c]">{tx(`scopeCreep.event_${ev.eventType}`, ev.eventType)}</span>
              {' · '}
              {ev.actorName && ev.actorRole !== 'freelancer'
                ? ev.actorName
                : tx(`scopeCreep.actor_${ev.actorRole}`, ev.actorRole)}
              {' · '}
              {t('scopeCreep.revision', { n: ev.revision })}
              {' · '}
              <time dateTime={ev.createdAt}>
                {formatDate(ev.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </time>
              {ev.note && <span className="block whitespace-pre-wrap text-[#66708f]">{ev.note}</span>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
