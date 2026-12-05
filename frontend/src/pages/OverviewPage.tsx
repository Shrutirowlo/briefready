import { useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  FolderKanban,
  GitCompareArrows,
  HelpCircle,
  Info,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppShellOutletContext } from '../components/layout/AppShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { MetricCard } from '../components/ui/MetricCard';
import { ScoreBar } from '../components/ui/ScoreBar';
import { BriefStatusBadge, ImpactBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../hooks/authContext';
import { useBriefStore } from '../hooks/briefContext';
import type { BriefStatus } from '../types/brief';
import { formatShortDate } from '../utils/scoring';

type StatusFilter = 'all' | BriefStatus;

export function OverviewPage() {
  const navigate = useNavigate();
  const { searchQuery } = useOutletContext<AppShellOutletContext>();
  const { freelancer, profile } = useAuth();
  const {
    briefs,
    activeBrief,
    setActiveBriefId,
    getScores,
    resolveDecision,
    backendHealth,
    resetDemoData,
  } = useBriefStore();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const firstName =
    (profile?.fullName || freelancer?.fullName || '').trim().split(' ')[0] || 'there';

  const portfolioMetrics = useMemo(() => {
    const scored = briefs.map((b) => ({ brief: b, scores: getScores(b) }));
    const totalBriefs = briefs.length;
    const readyCount = scored.filter(
      ({ brief, scores }) => brief.status === 'ready' || scores.readinessScore >= 80
    ).length;
    const totalOpenDecisions = scored.reduce((sum, s) => sum + s.scores.openDecisionsCount, 0);
    const highImpactOpen = scored.reduce((sum, s) => sum + s.scores.highImpactOpenCount, 0);
    const avgReadiness = Math.round(
      scored.reduce((sum, s) => sum + s.scores.readinessScore, 0) / Math.max(1, scored.length)
    );
    const avgDebt = Math.round(
      scored.reduce((sum, s) => sum + s.scores.assumptionDebtScore, 0) / Math.max(1, scored.length)
    );
    const demoCount = briefs.filter((b) => b.isDemo).length;
    const userCount = totalBriefs - demoCount;

    return {
      scored,
      totalBriefs,
      readyCount,
      totalOpenDecisions,
      highImpactOpen,
      avgReadiness,
      avgDebt,
      demoCount,
      userCount,
    };
  }, [briefs, getScores]);

  const chartData = useMemo(() => {
    return portfolioMetrics.scored.map(({ brief, scores }) => ({
      id: brief.id,
      name: brief.name.split(' ').slice(0, 2).join(' '),
      fullName: brief.name,
      Confirmed: scores.confirmedCount,
      Unclear: scores.unclearCount,
      Missing: scores.missingCount,
      readiness: scores.readinessScore,
    }));
  }, [portfolioMetrics.scored]);

  const filteredBriefs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return portfolioMetrics.scored.filter(({ brief }) => {
      const matchesStatus = statusFilter === 'all' || brief.status === statusFilter;
      const matchesQuery =
        !q ||
        brief.name.toLowerCase().includes(q) ||
        brief.clientName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [portfolioMetrics.scored, statusFilter, searchQuery]);

  const decisionInbox = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const impactRank = { high: 0, medium: 1, low: 2 } as const;
    return briefs
      .flatMap((brief) =>
        brief.decisions
          .filter((d) => d.status === 'open')
          .map((decision) => ({ brief, decision }))
      )
      .filter(({ brief, decision }) => {
        if (!q) return true;
        return (
          decision.title.toLowerCase().includes(q) ||
          brief.name.toLowerCase().includes(q) ||
          decision.affectedComponent.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const diff = impactRank[a.decision.impactLevel] - impactRank[b.decision.impactLevel];
        if (diff !== 0) return diff;
        return b.decision.dependencyCount - a.decision.dependencyCount;
      });
  }, [briefs, searchQuery]);

  const activeScores = activeBrief ? getScores(activeBrief) : null;
  const topActiveRisk = activeBrief
    ? activeBrief.risks.find((r) => !r.resolved) ?? activeBrief.risks[0]
    : undefined;

  if (!activeBrief || !activeScores) {
    return (
      <div className="space-y-6">
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[12px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
                Project Clarity Overview
              </span>
              <span className="text-[#D2CECB]">•</span>
              <span className="text-[12px] font-medium text-[#6D6C6B]">Clarity Before Code</span>
            </div>
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#0C0A08] leading-tight">
              Welcome, {firstName}
            </h1>
            <p className="text-[14.5px] text-[#6D6C6B] mt-1 max-w-2xl">
              Your isolated freelancer workspace is ready. Analyze a client request or load sample demonstration briefs.
            </p>
          </div>
        </section>

        <Card padding="lg" className="max-w-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#1A1919] text-[#E4F222] flex items-center justify-center">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-[#0C0A08]">No project briefs yet</h2>
              <p className="text-[13px] text-[#6D6C6B]">
                Start by pasting an unstructured client message or explore sample briefs inside your own workspace.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="lime"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => navigate('/app/new')}
            >
              Create Your First Brief
            </Button>
            <Button variant="secondary" onClick={() => void resetDemoData()}>
              Load Sample Projects
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
              Project Clarity Overview
            </span>
            <span className="text-[#D2CECB]">•</span>
            <span className="text-[12px] font-medium text-[#6D6C6B]">Clarity Before Code</span>
          </div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#0C0A08] leading-tight">
            Good afternoon, {firstName}
          </h1>
          <p className="text-[14.5px] text-[#6D6C6B] mt-1 max-w-2xl">
            Review verified client requirements, resolve open project decisions, and track assumption debt before engineering begins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="md"
            leftIcon={<GitCompareArrows className="h-4 w-4" />}
            onClick={() => navigate('/app/time-machine')}
          >
            Scope Time Machine
          </Button>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 text-[#E4F222]" />}
            onClick={() => navigate('/app/new')}
          >
            Create New Brief
          </Button>
        </div>
      </section>

      {/* Transparent Mode Notice */}
      <div className="rounded-xl bg-[#EEECE8] border border-[#D2CECB] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <Info className="h-4 w-4 text-[#0C0A08] shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-[13px] text-[#3F3E3C]">
            <span className="font-semibold text-[#0C0A08]">
              {backendHealth.activeMode === 'gemini' ? 'Live Gemini Workspace:' : 'Demonstration Workspace:'}
            </span>{' '}
            Showing <span className="font-medium text-[#0C0A08]">{portfolioMetrics.demoCount} sample briefs</span>
            {portfolioMetrics.userCount > 0 ? ` and ${portfolioMetrics.userCount} custom briefs` : ''}. Readiness and Assumption Debt scores are rule-based heuristic metrics derived from your requirement evidence and open decisions—not statistical accuracy probabilities.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/app/settings')}
          className="text-[12.5px] font-semibold text-[#0C0A08] hover:underline whitespace-nowrap self-start sm:self-center cursor-pointer"
        >
          {backendHealth.geminiConfigured ? 'Backend Settings →' : 'Configure Gemini API →'}
        </button>
      </div>

      {/* Top 5 KPI Cards */}
      <section aria-label="Key project metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          label="Total Briefs"
          value={portfolioMetrics.totalBriefs}
          subtitle={`${portfolioMetrics.demoCount} demo · ${portfolioMetrics.userCount} custom`}
          icon={<FolderKanban className="h-4 w-4" />}
        />

        <MetricCard
          label="Ready-to-Build Projects"
          value={portfolioMetrics.readyCount}
          unit={`/ ${portfolioMetrics.totalBriefs}`}
          subtitle="Readiness ≥ 80% & cleared"
          accent="success"
          icon={<FileCheck2 className="h-4 w-4" />}
        />

        <MetricCard
          label="Open Decisions"
          value={portfolioMetrics.totalOpenDecisions}
          subtitle={`${portfolioMetrics.highImpactOpen} high impact blocking`}
          accent={portfolioMetrics.highImpactOpen > 0 ? 'warning' : 'success'}
          icon={<Clock className="h-4 w-4" />}
        />

        <MetricCard
          label="Brief Readiness Score"
          value={portfolioMetrics.avgReadiness}
          unit="/ 100"
          subtitle="Heuristic portfolio average"
          accent="lime"
          icon={<Sparkles className="h-4 w-4" />}
          badge={
            <span className="text-[11px] font-medium text-[#18A957] tabular-nums">
              {portfolioMetrics.avgReadiness >= 75 ? 'Healthy' : 'Needs Review'}
            </span>
          }
        />

        <MetricCard
          label="Assumption Debt Score"
          value={portfolioMetrics.avgDebt}
          unit="pts"
          subtitle="Lower means less uncertainty"
          accent={portfolioMetrics.avgDebt > 30 ? 'error' : 'default'}
          icon={<ShieldAlert className="h-4 w-4" />}
          badge={
            <span className="text-[11px] font-medium text-[#6D6C6B]">Heuristic</span>
          }
        />
      </section>

      {/* Main Analytical Row: Chart (7 cols) + Active Brief Dark Surface Card (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="lg" className="lg:col-span-7 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-[17px] font-semibold text-[#0C0A08]">
                Requirement Verification Across Projects
              </h2>
              <p className="text-[13px] text-[#6D6C6B] mt-0.5">
                Confirmed client statements vs. unclear clauses and missing prerequisites
              </p>
            </div>
            <div className="flex items-center gap-3 text-[12px] text-[#6D6C6B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#18A957]" />
                Confirmed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#E6A23C]" />
                Unclear
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D9534F]" />
                Missing
              </span>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                barCategoryGap="26%"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEECE8" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#6D6C6B', fontSize: 12 }}
                  axisLine={{ stroke: '#D2CECB' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#6D6C6B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F4F2F0' }}
                  contentStyle={{
                    backgroundColor: '#1A1919',
                    border: '1px solid #2E2C2A',
                    borderRadius: '8px',
                    color: '#FFFFFF',
                    fontSize: '12.5px',
                  }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                />
                <Bar dataKey="Confirmed" stackId="req" fill="#18A957" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Unclear" stackId="req" fill="#E6A23C" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Missing" stackId="req" fill="#D9534F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#EEECE8] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6D6C6B]">
            <span>
              Confirmed items require an exact quote in the Evidence Ledger; unverified items never count as confirmed.
            </span>
            <button
              type="button"
              onClick={() => navigate('/app/evidence')}
              className="font-semibold text-[#0C0A08] hover:underline cursor-pointer"
            >
              Inspect Evidence Ledger →
            </button>
          </div>
        </Card>

        {/* Active Brief Spotlight Card (Dark Surface #1A1919) */}
        <Card dark padding="lg" className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#2A2827] text-[#E4F222] text-[11.5px] font-semibold tracking-wide uppercase">
                Active Focus Brief
              </span>
              <span className="text-[12px] text-[#A8A4A0]">{activeBrief.clientName}</span>
            </div>

            <h2 className="text-[20px] font-semibold text-white leading-snug">
              {activeBrief.name}
            </h2>
            <p className="text-[13px] text-[#B5B1AD] mt-1 line-clamp-2">
              {activeBrief.projectContext || activeBrief.finalBrief.projectOverview}
            </p>

            {/* Dual Readiness vs Debt Readout */}
            <div className="grid grid-cols-2 gap-3 mt-5">
              <div className="rounded-lg bg-[#242221] border border-[#353230] p-3.5">
                <div className="text-[11.5px] text-[#A8A4A0] font-medium">Readiness Score</div>
                <div className="text-[26px] font-semibold text-white tabular-nums mt-1 leading-none">
                  {activeScores.readinessScore}
                  <span className="text-[13px] font-normal text-[#A8A4A0] ml-1">/ 100</span>
                </div>
                <div className="text-[11.5px] text-[#18A957] mt-1.5">
                  {activeScores.confirmedCount} confirmed reqs
                </div>
              </div>

              <div className="rounded-lg bg-[#242221] border border-[#353230] p-3.5">
                <div className="text-[11.5px] text-[#A8A4A0] font-medium">Assumption Debt</div>
                <div className="text-[26px] font-semibold text-[#E4F222] tabular-nums mt-1 leading-none">
                  {activeScores.assumptionDebtScore}
                  <span className="text-[13px] font-normal text-[#A8A4A0] ml-1">pts</span>
                </div>
                <div className="text-[11.5px] text-[#E6A23C] mt-1.5">
                  {activeScores.openDecisionsCount} open decisions
                </div>
              </div>
            </div>

            {/* Top Detected Risk */}
            <div className="mt-4 rounded-lg bg-[#242221] border border-[#353230] p-3.5">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-white mb-1">
                <AlertTriangle className="h-3.5 w-3.5 text-[#E6A23C] shrink-0" />
                <span>
                  {topActiveRisk ? topActiveRisk.title : 'No active scope contradictions'}
                </span>
              </div>
              <p className="text-[12px] text-[#B5B1AD] leading-relaxed line-clamp-2">
                {topActiveRisk
                  ? topActiveRisk.description
                  : 'All client statements are consistent and supported by source quotes.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 mt-5 pt-4 border-t border-[#2E2C2A]">
            <Button
              variant="lime"
              size="md"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={() => navigate('/app/analysis')}
              className="flex-1"
            >
              Open AI Analysis
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate('/app/final-brief')}
              className="bg-[#2A2827] text-white border-[#3D3A38] hover:bg-[#383533]"
            >
              Final Brief
            </Button>
          </div>
        </Card>
      </section>

      {/* Operational Row: Recent Briefs Table (7 cols) + Decision Inbox (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Briefs */}
        <Card padding="none" className="lg:col-span-7 overflow-hidden">
          <div className="p-5 border-b border-[#EEECE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-[#0C0A08]">Recent Briefs</h2>
              <p className="text-[12.5px] text-[#6D6C6B]">
                Click any project to load it into the active workspace
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'ready', label: 'Ready' },
                  { id: 'in_review', label: 'In Review' },
                  { id: 'needs_clarification', label: 'Needs Clarification' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#1A1919] text-white'
                      : 'bg-[#F4F2F0] text-[#6D6C6B] hover:bg-[#EEECE8] hover:text-[#0C0A08]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEECE8] bg-[#FAF9F7] text-[11.5px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
                  <th className="py-2.5 px-5">Project</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 w-36">Readiness</th>
                  <th className="py-2.5 px-3 text-right">Debt</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEECE8] text-[13.5px]">
                {filteredBriefs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-5 text-center text-[#6D6C6B]">
                      No briefs match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredBriefs.map(({ brief, scores }) => {
                    const isSelected = brief.id === activeBrief.id;
                    return (
                      <tr
                        key={brief.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-[#FAF9F5]' : 'hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#0C0A08]">{brief.name}</span>
                            {brief.isDemo && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#EEECE8] text-[#6D6C6B]">
                                DEMO
                              </span>
                            )}
                          </div>
                          <div className="text-[12px] text-[#6D6C6B] mt-0.5">
                            {brief.clientName} · Updated {formatShortDate(brief.updatedAt)}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <BriefStatusBadge status={brief.status} />
                        </td>
                        <td className="py-3.5 px-3">
                          <ScoreBar value={scores.readinessScore} showLabel />
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-medium text-[#0C0A08]">
                          {scores.assumptionDebtScore} pts
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <Button
                            variant={isSelected ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => {
                              setActiveBriefId(brief.id);
                              navigate('/app/analysis');
                            }}
                          >
                            {isSelected ? 'Active' : 'Open'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 bg-[#FAF9F7] border-t border-[#EEECE8] flex items-center justify-between text-[12.5px]">
            <span className="text-[#6D6C6B]">
              Showing {filteredBriefs.length} of {briefs.length} projects
            </span>
            <button
              type="button"
              onClick={() => navigate('/app/briefs')}
              className="font-semibold text-[#0C0A08] hover:underline cursor-pointer"
            >
              View All Briefs →
            </button>
          </div>
        </Card>

        {/* Decision Inbox */}
        <Card padding="none" className="lg:col-span-5 flex flex-col overflow-hidden">
          <div className="p-5 border-b border-[#EEECE8] flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[17px] font-semibold text-[#0C0A08]">Decision Inbox</h2>
                <Badge tone={decisionInbox.length > 0 ? 'warning' : 'success'}>
                  {decisionInbox.length} open
                </Badge>
              </div>
              <p className="text-[12.5px] text-[#6D6C6B] mt-0.5">
                Resolving decisions lowers Assumption Debt immediately
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/assumption-debt')}
              className="text-[12.5px] font-semibold text-[#0C0A08] hover:underline cursor-pointer shrink-0"
            >
              Debt Ledger →
            </button>
          </div>

          <div className="divide-y divide-[#EEECE8] flex-1 max-h-[420px] overflow-y-auto">
            {decisionInbox.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-[#18A957] mx-auto mb-2" />
                <div className="text-[14px] font-semibold text-[#0C0A08]">
                  All Decisions Resolved
                </div>
                <p className="text-[12.5px] text-[#6D6C6B] mt-1">
                  No open blockers remain across your active briefs.
                </p>
              </div>
            ) : (
              decisionInbox.slice(0, 5).map(({ brief, decision }) => (
                <div key={decision.id} className="p-4 hover:bg-[#FAF9F7] transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[11.5px] font-medium text-[#6D6C6B] truncate max-w-[170px]">
                          {brief.name}
                        </span>
                        <span className="text-[#D2CECB]">·</span>
                        <ImpactBadge level={decision.impactLevel} />
                      </div>
                      <h3 className="text-[13.5px] font-semibold text-[#0C0A08] leading-snug">
                        {decision.title}
                      </h3>
                    </div>
                  </div>

                  <p className="text-[12.5px] text-[#6D6C6B] mt-1 leading-relaxed">
                    {decision.recommendedAction}
                  </p>

                  <div className="flex items-center justify-between gap-2 mt-3">
                    <span className="text-[11.5px] text-[#6D6C6B] tabular-nums">
                      {decision.dependencyCount}{' '}
                      {decision.dependencyCount === 1 ? 'dependency' : 'dependencies'} ·{' '}
                      {decision.affectedComponent}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<HelpCircle className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setActiveBriefId(brief.id);
                          navigate('/app/questions');
                        }}
                      >
                        Ask
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => resolveDecision(brief.id, decision.id)}
                      >
                        Resolve
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
