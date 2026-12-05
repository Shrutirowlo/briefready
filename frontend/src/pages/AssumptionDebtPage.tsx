import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calculator,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ScoreBar } from '../components/ui/ScoreBar';
import { ImpactBadge } from '../components/ui/StatusBadge';
import { useBriefStore } from '../hooks/briefContext';

export function AssumptionDebtPage() {
  const navigate = useNavigate();
  const { activeBrief, getScores, resolveDecision, reopenDecision, deferDecision } =
    useBriefStore();
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  if (!activeBrief) return null;
  const scores = getScores(activeBrief);

  const openDecisions = activeBrief.decisions.filter((d) => d.status === 'open');
  const resolvedDecisions = activeBrief.decisions.filter((d) => d.status !== 'open');

  // Transparent breakdown components matching scoring.ts
  const impactWeights = { high: 8, medium: 4, low: 2 } as const;
  const urgencyMultipliers = { immediate: 1.4, before_build: 1.15, later: 0.85 } as const;

  const decisionBreakdown = openDecisions.map((d) => {
    const base = impactWeights[d.impactLevel];
    const depFactor = 1 + Math.min(d.dependencyCount, 5) * 0.2;
    const urgFactor = urgencyMultipliers[d.urgency];
    const points = Math.round(base * depFactor * urgFactor * 0.75 * 10) / 10;
    return { decision: d, base, depFactor, urgFactor, points };
  });

  const decisionPointsSum = decisionBreakdown.reduce((s, x) => s + x.points, 0);
  const unclearPoints = scores.unclearCount * 3.5;
  const missingPoints = scores.missingCount * 5;
  const riskPoints = scores.unresolvedRisksCount * 4;

  const debtBand =
    scores.assumptionDebtScore <= 25
      ? { label: 'Low Debt (Safe to Scope)', tone: 'success' as const }
      : scores.assumptionDebtScore <= 50
      ? { label: 'Moderate Debt (Clarify Key Items)', tone: 'warning' as const }
      : { label: 'High Assumption Debt (Do Not Build Yet)', tone: 'error' as const };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#0C0A08]">Assumption Debt Analysis</h1>
          <p className="text-[14px] text-[#6D6C6B] mt-1">
            Transparent rule-based indicator of unresolved decisions, uncertainty, and downstream delivery risk for{' '}
            <strong className="text-[#0C0A08]">{activeBrief.name}</strong>.
          </p>
        </div>
        <Button
          variant="secondary"
          leftIcon={<HelpCircle className="h-4 w-4" />}
          onClick={() => navigate('/app/questions')}
        >
          Generate Client Questions
        </Button>
      </div>

      {/* Top Meter + Formula Transparency */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card dark padding="lg" className="lg:col-span-5 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#2A2827] text-[#E4F222] text-[11.5px] font-semibold uppercase tracking-wide">
                <ShieldAlert className="h-3.5 w-3.5" />
                Assumption Debt Meter
              </span>
              <Badge tone={debtBand.tone}>{debtBand.label}</Badge>
            </div>

            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-[48px] font-semibold text-white tabular-nums leading-none">
                {scores.assumptionDebtScore}
              </span>
              <span className="text-[16px] text-[#A8A4A0]">/ 100 pts</span>
            </div>

            <div className="mt-4">
              <ScoreBar value={scores.assumptionDebtScore} tone="auto-debt" height="md" />
            </div>

            <div className="grid grid-cols-3 gap-2.5 mt-5">
              <div className="rounded-lg bg-[#242221] border border-[#353230] p-3">
                <div className="text-[11px] text-[#A8A4A0]">Open Decisions</div>
                <div className="text-[18px] font-semibold text-white tabular-nums mt-0.5">
                  {scores.openDecisionsCount}
                </div>
              </div>
              <div className="rounded-lg bg-[#242221] border border-[#353230] p-3">
                <div className="text-[11px] text-[#A8A4A0]">Unclear + Missing</div>
                <div className="text-[18px] font-semibold text-[#E6A23C] tabular-nums mt-0.5">
                  {scores.unclearCount + scores.missingCount}
                </div>
              </div>
              <div className="rounded-lg bg-[#242221] border border-[#353230] p-3">
                <div className="text-[11px] text-[#A8A4A0]">Open Risks</div>
                <div className="text-[18px] font-semibold text-[#D9534F] tabular-nums mt-0.5">
                  {scores.unresolvedRisksCount}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-[#242221] border border-[#353230] p-3 text-[12px] text-[#B5B1AD] flex items-start gap-2">
            <Info className="h-4 w-4 text-[#E4F222] shrink-0 mt-0.5" />
            <span>
              This is a deterministic heuristic indicator calculated from visible project gaps—not a statistically validated probability or delivery forecast.
            </span>
          </div>
        </Card>

        {/* Transparent Rule-Based Calculation */}
        <Card padding="lg" className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16.5px] font-semibold text-[#0C0A08] flex items-center gap-2">
              <Calculator className="h-4 w-4" />
              How This Score Is Calculated
            </h2>
            <Badge tone="neutral">Rule-Based Formula</Badge>
          </div>

          <div className="rounded-lg bg-[#F4F2F0] border border-[#D2CECB] p-3.5 font-mono text-[12px] text-[#0C0A08] leading-relaxed">
            Debt = min(100, round( (Open Decisions × 0.75) + (Unclear × 3.5) + (Missing × 5.0) + (Unresolved Risks × 4.0) ))
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-lg border border-[#EEECE8] p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#6D6C6B]">Open Decisions Burden</span>
                <span className="font-semibold tabular-nums">{decisionPointsSum.toFixed(1)} pts</span>
              </div>
              <p className="text-[11.5px] text-[#6D6C6B]">
                Each decision = Impact (High=8, Med=4, Low=2) × (1 + 0.2×deps) × Urgency (1.4 / 1.15 / 0.85) × 0.75
              </p>
            </div>

            <div className="rounded-lg border border-[#EEECE8] p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#6D6C6B]">Unclear Reqs ({scores.unclearCount} × 3.5)</span>
                <span className="font-semibold tabular-nums">{unclearPoints.toFixed(1)} pts</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6D6C6B]">Missing Reqs ({scores.missingCount} × 5.0)</span>
                <span className="font-semibold tabular-nums">{missingPoints.toFixed(1)} pts</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6D6C6B]">Open Risks ({scores.unresolvedRisksCount} × 4.0)</span>
                <span className="font-semibold tabular-nums">{riskPoints.toFixed(1)} pts</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Interactive Decisions Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[#0C0A08] flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#E6A23C]" />
            Open Unresolved Decisions ({openDecisions.length})
          </h2>
          <span className="text-[12.5px] text-[#6D6C6B]">
            Enter a confirmed decision below to lower Assumption Debt immediately
          </span>
        </div>

        {openDecisions.length === 0 ? (
          <Card padding="lg" className="bg-[#EAF7F0] border-[#BCE6CE] text-center">
            <CheckCircle2 className="h-7 w-7 text-[#18A957] mx-auto mb-2" />
            <div className="text-[15px] font-semibold text-[#117A40]">
              Zero Open Decisions Remaining
            </div>
            <p className="text-[13px] text-[#117A40]/90 mt-1">
              All architectural and scope decisions for {activeBrief.name} have been addressed.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {decisionBreakdown.map(({ decision, points }) => (
              <Card key={decision.id} padding="md" className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ImpactBadge level={decision.impactLevel} />
                      <Badge tone="neutral">{decision.urgency.replace('_', ' ')}</Badge>
                      <Badge tone="warning">+{points} debt pts</Badge>
                      <span className="text-[12px] text-[#6D6C6B]">
                        {decision.dependencyCount}{' '}
                        {decision.dependencyCount === 1 ? 'dependency' : 'dependencies'} ·{' '}
                        {decision.affectedComponent}
                      </span>
                    </div>
                    <h3 className="text-[15.5px] font-semibold text-[#0C0A08]">{decision.title}</h3>
                    <p className="text-[13px] text-[#4B4947]">{decision.description}</p>
                  </div>
                </div>

                <div className="rounded-lg bg-[#F4F2F0] px-3 py-2 text-[12.5px] text-[#3F3E3C]">
                  <strong className="text-[#0C0A08]">Recommended Action: </strong>
                  {decision.recommendedAction}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={answerDrafts[decision.id] ?? ''}
                    onChange={(e) =>
                      setAnswerDrafts((prev) => ({ ...prev, [decision.id]: e.target.value }))
                    }
                    placeholder="Record decision or leave blank to accept recommended action..."
                    className="flex-1 h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void deferDecision(activeBrief.id, decision.id)}
                    >
                      Defer
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        void resolveDecision(
                          activeBrief.id,
                          decision.id,
                          answerDrafts[decision.id]?.trim() || undefined
                        );
                      }}
                    >
                      Resolve Decision
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Resolved / Deferred History */}
      {resolvedDecisions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[16px] font-semibold text-[#0C0A08]">
            Resolved & Deferred Decisions ({resolvedDecisions.length})
          </h2>
          <div className="space-y-2.5">
            {resolvedDecisions.map((decision) => (
              <Card key={decision.id} padding="md" className="bg-[#FAF9F7]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Badge tone={decision.status === 'answered' ? 'success' : 'neutral'}>
                        {decision.status === 'answered' ? 'Resolved' : 'Deferred'}
                      </Badge>
                      <span className="text-[12px] text-[#6D6C6B]">
                        {decision.affectedComponent}
                      </span>
                    </div>
                    <h3 className="text-[14.5px] font-semibold text-[#0C0A08]">{decision.title}</h3>
                    {decision.resolvedAnswer && (
                      <p className="text-[13px] text-[#117A40] mt-1">
                        Decision: {decision.resolvedAnswer}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => void reopenDecision(activeBrief.id, decision.id)}
                  >
                    Reopen
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
