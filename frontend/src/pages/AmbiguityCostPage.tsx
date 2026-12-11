import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Clock,
  DollarSign,
  History,
  Info,
  Loader2,
  RefreshCw,
  TrendingDown,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { HelpTip } from '../components/ui/HelpTip';
import { MetricCard } from '../components/ui/MetricCard';
import { useBriefStore } from '../hooks/briefContext';
import { useI18n } from '../i18n';
import { getAmbiguityApi, recalculateAmbiguityApi } from '../services/api';
import type { AmbiguityDashboard } from '../types/brief';
import { formatShortDate } from '../utils/scoring';

/** Render a translated sentence with a React node substituted for one `{token}` placeholder. */
function withNode(template: string, token: string, node: ReactNode): ReactNode {
  const [before, after = ''] = template.split(`{${token}}`);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

export function AmbiguityCostPage() {
  const { activeBrief, showToast } = useBriefStore();
  const { t, tx } = useI18n();
  const [dashboard, setDashboard] = useState<AmbiguityDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hourlyRate, setHourlyRate] = useState('1000');
  const [currencyCode, setCurrencyCode] = useState('INR');

  const briefId = activeBrief?.id;

  const loadData = useCallback(async () => {
    if (!briefId) return;
    setLoading(true);
    try {
      const data = await getAmbiguityApi(briefId);
      setDashboard(data);
      setHourlyRate(String(data.hourlyRate));
      setCurrencyCode(data.currencyCode);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('ambiguity.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  }, [briefId, showToast, t]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRecalculate = async (mode: 'demo' | 'auto' = 'auto') => {
    if (!briefId) return;
    setBusy(true);
    try {
      const data = await recalculateAmbiguityApi(briefId, {
        hourlyRate: Math.max(1, Number(hourlyRate) || 1000),
        currencyCode: currencyCode.trim().toUpperCase() || 'INR',
        triggerReason: 'hourly_rate_or_scope_update',
        mode,
      });
      setDashboard(data);
      showToast(t('ambiguity.recalcSuccess'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('ambiguity.recalcError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!activeBrief) {
    return (
      <EmptyState
        icon={<DollarSign className="h-6 w-6" />}
        title={t('common.noActiveProject')}
        description={t('ambiguity.emptyDescription')}
      />
    );
  }

  const chartData = (dashboard?.estimates ?? [])
    .filter((e) => !e.resolvedUncertainty)
    .slice(0, 8)
    .map((e) => ({
      name: e.requirementCode,
      minCost: e.minCost,
      maxCost: e.maxCost,
    }));

  const sym =
    (dashboard?.currencyCode || currencyCode) === 'INR'
      ? '₹'
      : (dashboard?.currencyCode || currencyCode) === 'USD'
        ? '$'
        : `${dashboard?.currencyCode || currencyCode} `;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] font-semibold text-[#171b3c]">{t('ambiguity.title')}</h1>
            <HelpTip
              term={t('ambiguity.helpTerm')}
              explanation={t('ambiguity.helpExplanation')}
            />
          </div>
          <p className="text-[14px] text-[#66708f] mt-1">
            {withNode(
              t('ambiguity.subtitle'),
              'project',
              <strong className="text-[#171b3c]">{activeBrief.name}</strong>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={1}
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
            aria-label={t('ambiguity.hourlyRateLabel')}
            className="w-28 px-3 py-1.5 rounded-xl border border-[#e6e9f7] bg-white/85 text-[13px] text-[#171b3c]"
          />
          <select
            value={currencyCode}
            onChange={(e) => setCurrencyCode(e.target.value)}
            aria-label={t('ambiguity.currencyLabel')}
            className="px-2.5 py-1.5 rounded-xl border border-[#e6e9f7] bg-white/85 text-[13px] text-[#171b3c]"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>
          <Button
            variant="lime"
            size="sm"
            disabled={busy || loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />}
            onClick={() => void handleRecalculate('auto')}
          >
            {busy ? t('ambiguity.calculating') : t('ambiguity.recalculate')}
          </Button>
        </div>
      </div>

      {loading || !dashboard ? (
        <Card padding="lg" className="flex items-center justify-center gap-2 py-12 text-[#66708f]">
          <Loader2 className="h-5 w-5 animate-spin text-[#7769d8]" />
          <span>{t('ambiguity.loading')}</span>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label={t('ambiguity.unresolvedRequirements')}
              value={dashboard.totalUnresolved}
              subtitle={t('ambiguity.unresolvedSubtitle')}
              icon={<TrendingDown className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('ambiguity.effortRange')}
              value={t('ambiguity.hoursRange', {
                min: dashboard.totalMinHours,
                max: dashboard.totalMaxHours,
              })}
              subtitle={t('ambiguity.effortSubtitle')}
              icon={<Clock className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('ambiguity.costExposure')}
              value={`${sym}${dashboard.totalMinCost.toLocaleString()} – ${sym}${dashboard.totalMaxCost.toLocaleString()}`}
              subtitle={t('ambiguity.atRate', { rate: `${sym}${dashboard.hourlyRate.toLocaleString()}` })}
              icon={<DollarSign className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('ambiguity.confirmedBudget')}
              value={dashboard.confirmedBudget || t('ambiguity.unstated')}
              subtitle={t('ambiguity.budgetSubtitle')}
              icon={<Info className="h-4 w-4 text-[#7769d8]" />}
            />
          </div>

          <Card padding="sm" className="bg-[#f7f8fd]/80 border-[#dde2f5] text-[12px] text-[#4c5577] flex items-start gap-2">
            <Info className="h-4 w-4 text-[#7769d8] shrink-0 mt-0.5" />
            <span>{dashboard.assumptionsNote}</span>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card padding="md" className="lg:col-span-7 space-y-3">
              <h2 className="text-[15px] font-semibold text-[#171b3c]">
                {t('ambiguity.chartTitle', { currency: dashboard.currencyCode })}
              </h2>
              {chartData.length === 0 ? (
                <p className="text-[13px] text-[#66708f] py-8 text-center">
                  {t('ambiguity.allClarified')}
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6e9f7" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#66708f' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#66708f' }} />
                      <Tooltip />
                      <Bar dataKey="minCost" name={t('ambiguity.bestCase')} fill="#9b92f0" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="maxCost" name={t('ambiguity.worstCase')} fill="#26264f" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card padding="md" className="lg:col-span-5 space-y-3">
              <h2 className="text-[15px] font-semibold text-[#171b3c] flex items-center gap-2">
                <History className="h-4 w-4 text-[#7769d8]" />
                {t('ambiguity.historyTitle')}
              </h2>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {dashboard.history.map((snap) => (
                  <div
                    key={snap.id}
                    className="rounded-xl border border-[#e6e9f7] bg-white/75 px-3 py-2 text-[12px] flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-medium text-[#171b3c]">
                        {sym}
                        {snap.totalMinCost.toLocaleString()} – {sym}
                        {snap.totalMaxCost.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-[#727b99]">
                        {t('ambiguity.historyUnresolved', {
                          reason: tx(`ambiguity.trigger_${snap.triggerReason}`, snap.triggerReason),
                          count: snap.totalUnresolved,
                        })}
                      </p>
                    </div>
                    <span className="text-[11px] text-[#66708f] whitespace-nowrap">
                      {formatShortDate(snap.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold text-[#171b3c]">
              {t('ambiguity.breakdownTitle')}
            </h2>
            {dashboard.estimates.map((item) => (
              <Card key={item.id} padding="md" className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[#eef0fc] text-[#5148a9] text-[11px] font-semibold">
                      {item.requirementCode}
                    </span>
                    <h3 className="text-[14px] font-semibold text-[#171b3c]">
                      {item.requirementTitle}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={item.resolvedUncertainty ? 'success' : item.uncertaintyLevel === 'high' ? 'error' : 'warning'}>
                      {item.resolvedUncertainty
                        ? t('ambiguity.clarified')
                        : t('ambiguity.estimateBadge', {
                            min: item.bestCaseHours,
                            max: item.worstCaseHours,
                            minCost: `${sym}${item.minCost.toLocaleString()}`,
                            maxCost: `${sym}${item.maxCost.toLocaleString()}`,
                          })}
                    </Badge>
                  </div>
                </div>
                <p className="text-[12.5px] text-[#3c4568]">
                  <strong>{t('ambiguity.missingDetail')}</strong> {item.missingInformation}
                </p>
                <p className="text-[12px] text-[#66708f]">
                  <strong>{t('ambiguity.whyAffects')}</strong> {item.whyItAffectsDev}
                </p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
