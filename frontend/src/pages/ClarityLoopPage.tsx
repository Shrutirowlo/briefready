import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  History,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { GenerateQuestionnaireModal } from '../components/portal/GenerateQuestionnaireModal';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useBriefStore } from '../hooks/briefContext';
import {
  evaluateClarityLoopApi,
  getClarityLoopApi,
  reviewClarityRequirementApi,
} from '../services/api';
import type {
  ClarityLoopDashboard,
  ClarityStatus,
  ProjectBrief,
  RequirementClarification,
} from '../types/brief';
import { formatShortDate } from '../utils/scoring';

const STATUS_META: Record<
  ClarityStatus,
  {
    label: string;
    tone: 'success' | 'dark' | 'warning' | 'error' | 'neutral' | 'lime';
    hint: string;
  }
> = {
  confirmed: {
    label: 'Confirmed',
    tone: 'success',
    hint: 'Verified verbatim in the original client request.',
  },
  clarified: {
    label: 'Clarified',
    tone: 'lime',
    hint: 'Resolved by specific, non-contradictory client or freelancer evidence.',
  },
  partially_clarified: {
    label: 'Partially Clarified',
    tone: 'warning',
    hint: 'Directional input received, but remaining details still need confirmation.',
  },
  still_unclear: {
    label: 'Still Unclear',
    tone: 'neutral',
    hint: 'Vague, incomplete, irrelevant, or unanswered — requires follow-up.',
  },
  conflicting: {
    label: 'Conflicting',
    tone: 'error',
    hint: 'Client response contradicts the original request or another answer.',
  },
  awaiting_response: {
    label: 'Awaiting Response',
    tone: 'dark',
    hint: 'Follow-up question is active and awaiting client submission.',
  },
};

type FilterValue = 'all' | ClarityStatus | 'manual_review';

export function ClarityLoopPage() {
  const { activeBrief } = useBriefStore();
  if (!activeBrief) return null;
  return <ClarityLoopInner key={activeBrief.id} activeBrief={activeBrief} />;
}

function ClarityLoopInner({ activeBrief }: { activeBrief: ProjectBrief }) {
  const { refreshBriefs, showToast, settings } = useBriefStore();

  const [dashboard, setDashboard] = useState<ClarityLoopDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filter, setFilter] = useState<FilterValue>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Freelancer review controls
  const [reviewNote, setReviewNote] = useState('');
  const [followUpPrompt, setFollowUpPrompt] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await getClarityLoopApi(activeBrief.id);
      setDashboard(data);
      setSelectedId((prev) =>
        prev && data.requirements.some((r) => r.id === prev)
          ? prev
          : data.requirements[0]?.id ?? null
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Clarity Loop data.');
    } finally {
      setLoading(false);
    }
  }, [activeBrief.id]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const filteredItems = useMemo(() => {
    const items = dashboard?.requirements ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'manual_review' && !item.manualReviewFlagged) return false;
      if (filter !== 'all' && filter !== 'manual_review' && item.currentStatus !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        item.requirementTitle.toLowerCase().includes(q) ||
        item.originalRequirementText.toLowerCase().includes(q) ||
        (item.clientAnswer || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard, filter, search]);

  const selected: RequirementClarification | null =
    (dashboard?.requirements ?? []).find((r) => r.id === selectedId) ??
    filteredItems[0] ??
    null;

  useEffect(() => {
    if (selected) {
      setFollowUpPrompt(selected.followUpQuestion ?? '');
      setReviewNote('');
    }
  }, [selected?.id, selected?.followUpQuestion]);

  const handleReevaluate = async () => {
    setEvaluating(true);
    setErrorMsg(null);
    try {
      const data = await evaluateClarityLoopApi(activeBrief.id, settings.preferredAnalysisMode);
      setDashboard(data);
      await refreshBriefs();
      showToast('Clarity Loop evaluation completed.', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleReviewAction = async (
    action: 'approve' | 'request_clarification' | 'mark_resolved'
  ) => {
    if (!selected) return;
    if (action === 'mark_resolved' && reviewNote.trim().length < 3) {
      showToast('Please provide a brief resolution reason before marking resolved.', 'warning');
      return;
    }
    setActionBusy(true);
    try {
      const updated = await reviewClarityRequirementApi(activeBrief.id, selected.id, {
        action,
        reason: reviewNote.trim() || undefined,
        followUpQuestion:
          action === 'request_clarification' && followUpPrompt.trim()
            ? followUpPrompt.trim()
            : undefined,
        followUpChoices: selected.followUpChoices,
      });
      await loadDashboard();
      await refreshBriefs();
      setSelectedId(updated.id);
      setReviewNote('');
      showToast(
        action === 'approve'
          ? 'Requirement approved.'
          : action === 'mark_resolved'
          ? 'Requirement manually resolved with audit log.'
          : 'Follow-up clarification queued and status set to Awaiting Response.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review action failed.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const sum = dashboard?.summary;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
            <Sparkles className="h-3.5 w-3.5 text-[#0C0A08]" />
            <span>Clarity Loop — Intelligent Requirement Resolution</span>
          </div>
          <h1 className="text-[25px] font-semibold text-[#0C0A08] mt-1">
            {activeBrief.name}
          </h1>
          <p className="text-[13.5px] text-[#6D6C6B] mt-0.5 max-w-2xl">
            Evaluates whether each client answer actually resolves uncertainty, flags conflicts or vague replies, preserves immutable original statements, and generates non-repetitive follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${evaluating ? 'animate-spin' : ''}`} />}
            disabled={evaluating || loading}
            onClick={() => void handleReevaluate()}
          >
            {evaluating ? 'Evaluating...' : 'Re-evaluate Responses'}
          </Button>
          <Button
            variant="lime"
            size="sm"
            leftIcon={<Send className="h-3.5 w-3.5" />}
            onClick={() => setShowInviteModal(true)}
          >
            Send Follow-up Invite
          </Button>
        </div>
      </div>

      {/* KPI Dashboard Strip */}
      {sum && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Card padding="md">
            <div className="text-[11.5px] text-[#6D6C6B]">Total Requirements</div>
            <div className="text-[22px] font-semibold text-[#0C0A08] mt-1 tabular-nums">
              {sum.totalRequirements}
            </div>
          </Card>
          <Card padding="md">
            <div className="text-[11.5px] text-[#6D6C6B]">Resolved</div>
            <div className="text-[22px] font-semibold text-[#18A957] mt-1 tabular-nums">
              {sum.resolvedRequirements}
            </div>
            <div className="text-[11px] text-[#6D6C6B]">
              {sum.confirmedCount} confirmed · {sum.clarifiedCount} clarified
            </div>
          </Card>
          <Card padding="md">
            <div className="text-[11.5px] text-[#6D6C6B]">Partially Clarified</div>
            <div className="text-[22px] font-semibold text-[#B45309] mt-1 tabular-nums">
              {sum.partiallyClarifiedCount}
            </div>
          </Card>
          <Card padding="md">
            <div className="text-[11.5px] text-[#6D6C6B]">Still Unclear</div>
            <div className="text-[22px] font-semibold text-[#0C0A08] mt-1 tabular-nums">
              {sum.stillUnclearCount}
            </div>
          </Card>
          <Card padding="md">
            <div className="text-[11.5px] text-[#6D6C6B]">Conflicting</div>
            <div className="text-[22px] font-semibold text-[#A83834] mt-1 tabular-nums">
              {sum.conflictingCount}
            </div>
          </Card>
          <Card padding="md">
            <div className="text-[11.5px] text-[#6D6C6B]">Pending Client Responses</div>
            <div className="text-[22px] font-semibold text-[#0C0A08] mt-1 tabular-nums">
              {sum.awaitingResponseCount}
            </div>
          </Card>
        </section>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-[#FBEEED] border border-[#F2C6C4] px-4 py-3 text-[13px] text-[#A83834] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'conflicting', label: 'Conflicting' },
              { id: 'still_unclear', label: 'Still Unclear' },
              { id: 'partially_clarified', label: 'Partially Clarified' },
              { id: 'awaiting_response', label: 'Awaiting Response' },
              { id: 'clarified', label: 'Clarified' },
              { id: 'confirmed', label: 'Confirmed' },
              ...(sum && sum.manualReviewCount > 0
                ? [{ id: 'manual_review' as const, label: `Manual Review (${sum.manualReviewCount})` }]
                : []),
            ] as Array<{ id: FilterValue; label: string }>
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                filter === pill.id
                  ? 'bg-[#1A1919] text-[#E4F222]'
                  : 'bg-white border border-[#D2CECB] text-[#4B4947] hover:text-[#0C0A08]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search requirements or client answers..."
          className="w-full md:w-72 h-9 px-3 rounded-lg bg-white border border-[#D2CECB] text-[13px] focus:outline-none focus:border-[#1A1919]"
        />
      </div>

      {loading ? (
        <Card padding="lg" className="py-12 flex items-center justify-center gap-2 text-[#6D6C6B]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0C0A08]" />
          <span>Loading requirement clarification ledger...</span>
        </Card>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<HelpCircle className="h-5 w-5" />}
          title="No requirements match this filter"
          description="Try clearing the status filter or search query to inspect all project requirements."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFilter('all');
                setSearch('');
              }}
            >
              Show All Requirements
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Pane: Requirement List */}
          <Card padding="none" className="lg:col-span-5 divide-y divide-[#EEECE8] overflow-hidden">
            {filteredItems.map((item) => {
              const meta = STATUS_META[item.currentStatus];
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#FAF9F5] border-l-4 border-l-[#1A1919]' : 'hover:bg-[#FAF9F7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[14px] font-semibold text-[#0C0A08] leading-snug">
                      {item.requirementTitle}
                    </div>
                    <Badge tone={meta.tone} dot>
                      {meta.label}
                    </Badge>
                  </div>

                  <p className="text-[12.5px] text-[#6D6C6B] mt-1 line-clamp-2">
                    {item.resolutionExplanation}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-[#6D6C6B]">
                    {item.manualReviewFlagged && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FBEEED] text-[#A83834] font-semibold">
                        <AlertTriangle className="h-3 w-3" />
                        Manual Review Flagged
                      </span>
                    )}
                    {item.freelancerReviewStatus !== 'pending' && (
                      <span className="px-1.5 py-0.5 rounded bg-[#EEECE8] text-[#0C0A08] font-medium">
                        {item.freelancerReviewStatus.replace('_', ' ')}
                      </span>
                    )}
                    <span>{item.revisions.length} revision(s)</span>
                  </div>
                </button>
              );
            })}
          </Card>

          {/* Right Pane: Requirement Detail View */}
          {selected && (
            <Card padding="lg" className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EEECE8]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_META[selected.currentStatus].tone} dot>
                      {STATUS_META[selected.currentStatus].label}
                    </Badge>
                    <Badge tone="neutral">
                      Review: {selected.freelancerReviewStatus.replace('_', ' ')}
                    </Badge>
                  </div>
                  <h2 className="text-[19px] font-semibold text-[#0C0A08] mt-2">
                    {selected.requirementTitle}
                  </h2>
                  <p className="text-[12.5px] text-[#6D6C6B] mt-0.5">
                    {STATUS_META[selected.currentStatus].hint}
                  </p>
                </div>
                <span className="text-[11.5px] text-[#6D6C6B]">
                  Updated {formatShortDate(selected.updatedAt)}
                </span>
              </div>

              {selected.manualReviewFlagged && (
                <div className="rounded-xl bg-[#FBEEED] border border-[#F2C6C4] p-3.5 text-[13px] text-[#A83834] flex items-start gap-2.5">
                  <AlertOctagon className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Flagged for Manual Review</div>
                    <div className="mt-0.5">
                      Live AI evaluation failed, so the prior status (
                      <strong>{selected.previousStatus?.replace('_', ' ') ?? 'previous'}</strong>) was retained safely. Review and approve or mark resolved manually below.
                    </div>
                  </div>
                </div>
              )}

              {/* Original Statement & Source (Immutable) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-xl bg-[#F4F2F0] border border-[#E5E2DF] p-3.5 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
                    Original Requirement (Immutable)
                  </div>
                  <p className="text-[13px] text-[#0C0A08] leading-relaxed">
                    {selected.originalRequirementText}
                  </p>
                  <div className="text-[11.5px] text-[#6D6C6B] pt-1 border-t border-[#E5E2DF]">
                    Source: {selected.originalSource}
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF9F7] border border-[#E5E2DF] p-3.5 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
                    Client Question & Response
                  </div>
                  <div className="text-[12.5px] font-medium text-[#0C0A08]">
                    {selected.clientQuestion || 'No linked question asked yet'}
                  </div>
                  <div className="text-[13px] text-[#3F3E3C] pt-1 border-t border-[#EEECE8]">
                    {selected.clientAnswer ? (
                      <span>&ldquo;{selected.clientAnswer}&rdquo;</span>
                    ) : (
                      <span className="text-[#8E8C8A] italic">No client answer recorded yet</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Why Status Assigned + Remaining Info */}
              <div className="rounded-xl border border-[#D2CECB] bg-white p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0C0A08]">
                  <ShieldAlert className="h-4 w-4 text-[#0C0A08]" />
                  <span>Why Status Was Assigned</span>
                </div>
                <p className="text-[13px] text-[#3F3E3C] leading-relaxed">
                  {selected.resolutionExplanation}
                </p>
                {selected.remainingInformationNeeded && (
                  <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[12.5px] text-[#92400E]">
                    <strong>Remaining Information Needed:</strong>{' '}
                    {selected.remainingInformationNeeded}
                  </div>
                )}
              </div>

              {/* Evidence Sources */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
                  Supporting Evidence Sources ({selected.supportingEvidence.length})
                </div>
                {selected.supportingEvidence.length === 0 ? (
                  <p className="text-[12.5px] text-[#6D6C6B]">
                    No verified supporting evidence recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selected.supportingEvidence.map((ev, idx) => (
                      <div
                        key={`${ev.sourceType}-${idx}`}
                        className="rounded-lg bg-[#FAF9F7] border border-[#E5E2DF] px-3.5 py-2.5 flex items-start justify-between gap-3 text-[12.5px]"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              tone={
                                ev.sourceType === 'original_request'
                                  ? 'neutral'
                                  : ev.sourceType === 'client_response'
                                  ? 'lime'
                                  : 'success'
                              }
                            >
                              {ev.sourceType === 'original_request'
                                ? 'Original Request'
                                : ev.sourceType === 'client_response'
                                ? 'Client Response'
                                : 'Freelancer Resolution'}
                            </Badge>
                            <Badge tone={ev.verified ? 'success' : 'warning'}>
                              {ev.verified ? 'Verified' : 'Unverified / Vague'}
                            </Badge>
                          </div>
                          <div className="text-[#0C0A08]">&ldquo;{ev.quote}&rdquo;</div>
                          {ev.note && <div className="text-[11.5px] text-[#6D6C6B]">{ev.note}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Next Recommended Question */}
              {selected.followUpQuestion && (
                <div className="rounded-xl bg-[#1A1919] text-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E4F222]">
                      Next Recommended Follow-Up Question
                    </span>
                    <span className="text-[11px] text-[#A8A4A0]">
                      Asked history: {selected.askedQuestionsHistory.length}
                    </span>
                  </div>
                  <p className="text-[13.5px] font-medium">{selected.followUpQuestion}</p>
                  {selected.followUpWhy && (
                    <p className="text-[12px] text-[#C5C2BE]">{selected.followUpWhy}</p>
                  )}
                  {selected.followUpChoices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selected.followUpChoices.map((ch) => (
                        <span
                          key={ch}
                          className="px-2 py-0.5 rounded bg-[#2E2C2A] border border-[#423F3C] text-[11.5px] text-[#F4F2F0]"
                        >
                          {ch}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Freelancer Review Actions */}
              <div className="rounded-xl border border-[#D2CECB] bg-[#FAF9F7] p-4 space-y-3">
                <div className="text-[13px] font-semibold text-[#0C0A08]">
                  Freelancer Review & Resolution Action
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6D6C6B] mb-1">
                      Review Note / Manual Resolution Reason
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Required if marking manually resolved (e.g. Confirmed via kickoff call: Net-30 delayed to Phase 2)."
                      className="w-full p-2.5 rounded-lg bg-white border border-[#D2CECB] text-[13px] focus:outline-none focus:border-[#1A1919]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-medium text-[#6D6C6B] mb-1">
                      Follow-up Question Prompt (used if requesting clarification)
                    </label>
                    <input
                      type="text"
                      value={followUpPrompt}
                      onChange={(e) => setFollowUpPrompt(e.target.value)}
                      placeholder="Customize next follow-up question..."
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#D2CECB] text-[13px] focus:outline-none focus:border-[#1A1919]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    variant="lime"
                    size="sm"
                    disabled={actionBusy}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    onClick={() => void handleReviewAction('approve')}
                  >
                    Approve Requirement
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={actionBusy}
                    leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                    onClick={() => void handleReviewAction('request_clarification')}
                  >
                    Request Clarification
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={actionBusy}
                    leftIcon={<Clock className="h-3.5 w-3.5 text-[#E4F222]" />}
                    onClick={() => void handleReviewAction('mark_resolved')}
                  >
                    Mark Resolved Manually
                  </Button>
                </div>
              </div>

              {/* Clarification Audit History */}
              <div className="space-y-2.5 pt-2 border-t border-[#EEECE8]">
                <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#0C0A08]">
                  <History className="h-4 w-4 text-[#6D6C6B]" />
                  <span>Clarification Audit History ({selected.revisions.length})</span>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {selected.revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-lg bg-[#FAF9F7] border border-[#E5E2DF] p-3 text-[12px] space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold text-[#0C0A08]">
                          <span>{rev.actor.replace('_', ' ')}</span>
                          <span className="text-[#6D6C6B]">·</span>
                          <span>{rev.action.replace('_', ' ')}</span>
                        </div>
                        <span className="text-[#6D6C6B]">{formatShortDate(rev.createdAt)}</span>
                      </div>
                      <div className="text-[11.5px] text-[#4B4947]">
                        Status:{' '}
                        {rev.fromStatus ? `${rev.fromStatus.replace('_', ' ')} → ` : ''}
                        <strong>{rev.toStatus.replace('_', ' ')}</strong>
                      </div>
                      <p className="text-[#3F3E3C]">{rev.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      <GenerateQuestionnaireModal
        brief={activeBrief}
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        onCreated={() => void loadDashboard()}
        onRevoked={() => void loadDashboard()}
      />
    </div>
  );
}
