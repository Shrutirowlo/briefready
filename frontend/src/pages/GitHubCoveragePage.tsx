import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Link2,
  Loader2,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { HelpTip } from '../components/ui/HelpTip';
import { MetricCard } from '../components/ui/MetricCard';
import { useBriefStore } from '../hooks/briefContext';
import {
  disconnectGitHubApi,
  getGitHubAuthUrlApi,
  getGitHubCoverageApi,
  getGitHubStatusApi,
  listGitHubReposApi,
  pushGitHubIssuesApi,
  selectGitHubRepoApi,
  syncGitHubActivityApi,
} from '../services/api';
import type {
  GitHubCoverageDashboard,
  GitHubIntegrationStatus,
  GitHubRepoSummary,
} from '../types/brief';
import { useI18n, type TranslationKey } from '../i18n';

const DEV_STATUS_BADGE = {
  not_started: { labelKey: 'github.devStatusNotStarted' as TranslationKey, tone: 'neutral' as const },
  in_progress: { labelKey: 'github.devStatusInProgress' as TranslationKey, tone: 'warning' as const },
  pr_opened: { labelKey: 'github.devStatusPrOpened' as TranslationKey, tone: 'dark' as const },
  merged: { labelKey: 'github.devStatusMerged' as TranslationKey, tone: 'success' as const },
};

export function GitHubCoveragePage() {
  const { activeBrief, showToast } = useBriefStore();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const [status, setStatus] = useState<GitHubIntegrationStatus | null>(null);
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [dashboard, setDashboard] = useState<GitHubCoverageDashboard | null>(null);
  const [selectedRepoFull, setSelectedRepoFull] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const briefId = activeBrief?.id;

  useEffect(() => {
    const gState = searchParams.get('github');
    if (!gState) return;
    if (gState === 'connected') {
      showToast(t('github.connectedToast'), 'success');
    } else if (gState === 'error') {
      showToast(
        t('github.connectionFailed', { reason: searchParams.get('reason') || t('github.reasonDenied') }),
        'error'
      );
    }
    const next = new URLSearchParams(searchParams);
    next.delete('github');
    next.delete('reason');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, showToast, t]);

  const loadData = useCallback(async () => {
    if (!briefId) return;
    setLoading(true);
    try {
      const [st, cov] = await Promise.all([getGitHubStatusApi(), getGitHubCoverageApi(briefId)]);
      setStatus(st);
      setDashboard(cov);
      if (cov.repoMapping?.fullName) {
        setSelectedRepoFull(cov.repoMapping.fullName);
      }
      if (st.connected) {
        try {
          const rList = await listGitHubReposApi();
          setRepos(rList);
        } catch {
          setRepos([]);
        }
      } else {
        setRepos([]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('github.loadFailed'), 'error');
    } finally {
      setLoading(false);
    }
  }, [briefId, showToast, t]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleConnect = async () => {
    setBusy(true);
    try {
      const { authUrl } = await getGitHubAuthUrlApi('/app/github');
      window.location.href = authUrl;
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('github.oauthStartFailed'), 'error');
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      await disconnectGitHubApi();
      showToast(t('github.disconnectedToast'), 'info');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('github.disconnectFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBindRepo = async () => {
    if (!briefId || !selectedRepoFull) return;
    const match = repos.find((r) => r.fullName === selectedRepoFull);
    const [owner, name] = selectedRepoFull.split('/');
    if (!owner || !name) return;
    setBusy(true);
    try {
      await selectGitHubRepoApi(briefId, {
        repoOwner: owner,
        repoName: name,
        repoId: match?.id,
        defaultBranch: match?.defaultBranch || 'main',
      });
      showToast(t('github.repoLinked', { repo: selectedRepoFull }), 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('github.bindFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePushIssues = async () => {
    if (!briefId) return;
    setBusy(true);
    try {
      const cov = await pushGitHubIssuesApi(briefId);
      setDashboard(cov);
      showToast(t('github.issuesPushed'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('github.pushFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    if (!briefId) return;
    setBusy(true);
    try {
      const cov = await syncGitHubActivityApi(briefId);
      setDashboard(cov);
      showToast(t('github.synced'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('github.syncFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!activeBrief) {
    return (
      <EmptyState
        icon={<GitBranch className="h-6 w-6" />}
        title={t('common.noActiveProject')}
        description={t('github.noProjectDescription')}
      />
    );
  }

  const subtitle = t('github.pageSubtitle');
  const nameIdx = subtitle.indexOf('{name}');
  const subtitleBefore = nameIdx >= 0 ? subtitle.slice(0, nameIdx) : subtitle;
  const subtitleAfter = nameIdx >= 0 ? subtitle.slice(nameIdx + '{name}'.length) : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] font-semibold text-[#171b3c]">
              {t('github.pageTitle')}
            </h1>
            <HelpTip term={t('github.helpTerm')} explanation={t('github.helpExplanation')} />
          </div>
          <p className="text-[14px] text-[#66708f] mt-1">
            {subtitleBefore}
            <strong className="text-[#171b3c]">{activeBrief.name}</strong>
            {subtitleAfter}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || !status?.connected || !dashboard?.repoMapping}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />}
            onClick={() => void handleSync()}
          >
            {t('github.syncActivity')}
          </Button>
          <Button
            variant="lime"
            size="sm"
            disabled={busy || !status?.connected || !dashboard?.repoMapping}
            leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
            onClick={() => void handlePushIssues()}
          >
            {t('github.pushIssues')}
          </Button>
        </div>
      </div>

      {/* GitHub Connection Card */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[16px] font-semibold text-[#171b3c]">{t('github.oauthConnection')}</h2>
              {loading ? (
                <Badge tone="neutral">{t('github.checking')}</Badge>
              ) : status?.connected ? (
                <Badge tone="success" dot>
                  {t('github.connectedAs', { login: status.githubLogin || t('github.authorizedFallback') })}
                </Badge>
              ) : status?.configured ? (
                <Badge tone="warning" dot>
                  {t('github.notConnected')}
                </Badge>
              ) : (
                <Badge tone="error" dot>
                  {t('github.credentialsNotConfigured')}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#66708f]">{status?.message}</p>
          </div>

          {status?.connected ? (
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleDisconnect()}>
              {t('github.disconnectGitHub')}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              disabled={busy || !status?.configured}
              onClick={() => void handleConnect()}
            >
              {t('github.connectGitHub')}
            </Button>
          )}
        </div>

        {status?.connected && (
          <div className="pt-3 border-t border-[#e6e9f7] flex flex-col sm:flex-row gap-2.5 sm:items-center">
            <select
              value={selectedRepoFull}
              onChange={(e) => setSelectedRepoFull(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-[#e6e9f7] bg-white/85 text-[13px] text-[#171b3c]"
            >
              <option value="">{t('github.selectRepo')}</option>
              {repos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName} {r.private ? t('github.repoPrivate') : t('github.repoPublic')}
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Link2 className="h-3.5 w-3.5" />}
              disabled={!selectedRepoFull || busy}
              onClick={() => void handleBindRepo()}
            >
              {t('github.linkRepository')}
            </Button>
          </div>
        )}
      </Card>

      {loading || !dashboard ? (
        <Card padding="lg" className="flex items-center justify-center gap-2 py-12 text-[#66708f]">
          <Loader2 className="h-5 w-5 animate-spin text-[#7769d8]" />
          <span>{t('github.loadingCoverage')}</span>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <MetricCard
              label={t('github.confirmedScope')}
              value={dashboard.totalConfirmedRequirements}
              subtitle={t('github.issuesMapped', { count: dashboard.issuesCreated })}
              icon={<GitBranch className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('github.notStarted')}
              value={dashboard.notStarted}
              subtitle={t('github.noCommitsYet')}
              icon={<Link2 className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('github.inProgress')}
              value={dashboard.inProgress}
              subtitle={t('github.linkedCommits')}
              icon={<GitCommitHorizontal className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('github.prOpened')}
              value={dashboard.prOpened}
              subtitle={t('github.inReview')}
              icon={<GitPullRequest className="h-4 w-4 text-[#7769d8]" />}
            />
            <MetricCard
              label={t('github.merged')}
              value={dashboard.merged}
              subtitle={t('github.devActivity', { percent: dashboard.coveragePercent })}
              icon={<CheckCircle2 className="h-4 w-4 text-[#7769d8]" />}
            />
          </div>

          <Card padding="sm" className="bg-[#f7f8fd]/80 border-[#dde2f5] text-[12px] text-[#4c5577] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#7769d8] shrink-0" />
            <span>{dashboard.verificationDisclaimer}</span>
          </Card>

          {/* Linked Issues Table/Cards */}
          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold text-[#171b3c]">
              {t('github.mappedIssues', { count: dashboard.issueMappings.length })}
            </h2>
            {dashboard.issueMappings.length === 0 ? (
              <Card padding="md" className="text-[13px] text-[#66708f]">
                {t('github.noIssues')}
              </Card>
            ) : (
              dashboard.issueMappings.map((iss) => {
                const badge = DEV_STATUS_BADGE[iss.devStatus];
                return (
                  <Card key={iss.id} padding="md" className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-[#eef0fc] text-[#5148a9] text-[11px] font-semibold">
                          {iss.requirementCode}
                        </span>
                        <h3 className="text-[14px] font-semibold text-[#171b3c]">{iss.issueTitle}</h3>
                        <Badge tone={badge.tone}>{t(badge.labelKey)}</Badge>
                      </div>
                      <a
                        href={iss.githubIssueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#5148a9] hover:underline"
                      >
                        #{iss.githubIssueNumber} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    <div className="flex flex-wrap gap-4 text-[12px] text-[#66708f]">
                      <span className="inline-flex items-center gap-1">
                        <GitCommitHorizontal className="h-3.5 w-3.5" />
                        {t('github.commitsCount', { count: iss.linkedCommits.length })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <GitPullRequest className="h-3.5 w-3.5" />
                        {t('github.prsCount', { count: iss.linkedPrs.length })}
                      </span>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          {dashboard.recentEvents.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-[16px] font-semibold text-[#171b3c]">
                {t('github.recentEvents')}
              </h2>
              {dashboard.recentEvents.map((ev) => (
                <Card key={ev.id} padding="sm" className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12.5px] text-[#171b3c]">
                    {ev.flaggedOutOfScope && <AlertTriangle className="h-4 w-4 text-[#d69e2e]" />}
                    <span>{ev.payloadSummary}</span>
                  </div>
                  <Badge tone={ev.flaggedOutOfScope ? 'warning' : 'success'}>
                    {ev.flaggedOutOfScope
                      ? t('github.unmatchedCheckScope')
                      : ev.requirementCode || ev.eventType}
                  </Badge>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
