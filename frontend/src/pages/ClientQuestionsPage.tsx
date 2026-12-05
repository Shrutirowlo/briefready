import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  HelpCircle,
  Plus,
  Send,
} from 'lucide-react';
import { GenerateQuestionnaireModal } from '../components/portal/GenerateQuestionnaireModal';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ImpactBadge } from '../components/ui/StatusBadge';
import { useBriefStore } from '../hooks/briefContext';
import type { ImpactLevel, ProjectBrief } from '../types/brief';

type QuestionFilter = 'all' | 'pending' | 'sent' | 'answered';

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

export function ClientQuestionsPage() {
  const { activeBrief } = useBriefStore();
  if (!activeBrief) return null;
  return <ClientQuestionsInner activeBrief={activeBrief} />;
}

function ClientQuestionsInner({ activeBrief }: { activeBrief: ProjectBrief }) {
  const { answerQuestion, markQuestionSent, addQuestion, showToast } = useBriefStore();
  const [filter, setFilter] = useState<QuestionFilter>('all');
  const [answerInputs, setAnswerInputs] = useState<Record<string, string>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [showPortalModal, setShowPortalModal] = useState(false);

  const [newQuestion, setNewQuestion] = useState('');
  const [newWhy, setNewWhy] = useState('');
  const [newTargetReq, setNewTargetReq] = useState('');
  const [newPriority, setNewPriority] = useState<ImpactLevel>('high');

  const sortedQuestions = useMemo(() => {
    return [...activeBrief.questions]
      .filter((q) => filter === 'all' || q.status === filter)
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  }, [activeBrief.questions, filter]);

  const handleCopyAllPending = async () => {
    const pending = activeBrief.questions
      .filter((q) => q.status !== 'answered')
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

    if (pending.length === 0) {
      showToast('All questions are already answered!', 'info');
      return;
    }

    const text = [
      `Hi ${activeBrief.clientName} team,`,
      ``,
      `Before we finalize the technical scope for ${activeBrief.name}, could you confirm the following ${pending.length} items?`,
      ``,
      ...pending.map(
        (q, idx) =>
          `${idx + 1}. [${q.priority.toUpperCase()}] ${q.question}${
            q.suggestedChoices.length > 0
              ? `\n   Options: ${q.suggestedChoices.join(' | ')}`
              : ''
          }`
      ),
      ``,
      `Thanks!`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${pending.length} prioritized questions to clipboard.`, 'success');
    } catch {
      showToast('Unable to copy automatically — please copy manually.', 'warning');
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    await addQuestion(activeBrief.id, {
      question: newQuestion.trim(),
      whyItMatters: newWhy.trim() || 'Clarifies project scope prior to engineering.',
      affectedRequirement: newTargetReq.trim() || 'General Project Scope',
      priority: newPriority,
      suggestedChoices: [],
      status: 'pending',
    });
    setNewQuestion('');
    setNewWhy('');
    setNewTargetReq('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#0C0A08]">Client Question Intelligence</h1>
          <p className="text-[14px] text-[#6D6C6B] mt-1">
            Prioritized questions generated from missing prerequisites and ambiguous clauses in {activeBrief.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Copy className="h-4 w-4" />}
            onClick={() => void handleCopyAllPending()}
          >
            Copy Pending Email
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Send className="h-4 w-4 text-[#E4F222]" />}
            onClick={() => setShowPortalModal(true)}
          >
            Generate Client Questionnaire
          </Button>
          <Button
            variant="lime"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setShowAdd((v) => !v)}
          >
            Add Question
          </Button>
        </div>
      </div>

      {showAdd && (
        <Card padding="md" className="border-[#1A1919]">
          <form onSubmit={handleAddSubmit} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newTargetReq}
                onChange={(e) => setNewTargetReq(e.target.value)}
                placeholder="Affected requirement or area"
                className="h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
              />
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as ImpactLevel)}
                className="h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
              >
                <option value="high">High Priority (Blocking)</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>
            </div>
            <input
              type="text"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="Write the exact question to ask the client..."
              className="w-full h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13.5px]"
              required
            />
            <input
              type="text"
              value={newWhy}
              onChange={(e) => setNewWhy(e.target.value)}
              placeholder="Why this matters for engineering / timeline..."
              className="w-full h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Add Question
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `All (${activeBrief.questions.length})` },
            {
              id: 'pending',
              label: `Pending (${activeBrief.questions.filter((q) => q.status === 'pending').length})`,
            },
            {
              id: 'sent',
              label: `Sent (${activeBrief.questions.filter((q) => q.status === 'sent').length})`,
            },
            {
              id: 'answered',
              label: `Answered (${activeBrief.questions.filter((q) => q.status === 'answered').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-[#1A1919] text-white'
                : 'bg-white border border-[#D2CECB] text-[#4B4947] hover:bg-[#EEECE8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Question Cards */}
      {sortedQuestions.length === 0 ? (
        <EmptyState
          icon={<HelpCircle className="h-5 w-5" />}
          title="No questions in this view"
          description="Either all questions have been answered or none match this filter."
        />
      ) : (
        <div className="space-y-4">
          {sortedQuestions.map((q, idx) => (
            <Card key={q.id} padding="md" className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="h-6 w-6 rounded-md bg-[#1A1919] text-[#E4F222] text-[12px] font-semibold flex items-center justify-center tabular-nums">
                    {idx + 1}
                  </span>
                  <ImpactBadge level={q.priority} />
                  <Badge
                    tone={
                      q.status === 'answered'
                        ? 'success'
                        : q.status === 'sent'
                        ? 'warning'
                        : 'neutral'
                    }
                    dot
                  >
                    {q.status.charAt(0).toUpperCase() + q.status.slice(1)}
                  </Badge>
                  <span className="text-[12px] text-[#6D6C6B]">
                    Impacts: <strong className="text-[#0C0A08]">{q.affectedRequirement}</strong>
                  </span>
                </div>

                {q.status === 'pending' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Send className="h-3.5 w-3.5" />}
                    onClick={() => void markQuestionSent(activeBrief.id, q.id)}
                  >
                    Mark Sent
                  </Button>
                )}
              </div>

              <h3 className="text-[16px] font-semibold text-[#0C0A08] leading-snug">
                {q.question}
              </h3>

              <p className="text-[13px] text-[#4B4947]">
                <strong className="text-[#0C0A08]">Why it matters: </strong>
                {q.whyItMatters}
              </p>

              {q.suggestedChoices.length > 0 && q.status !== 'answered' && (
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
                    Suggested Client Choices (click to pre-fill answer)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {q.suggestedChoices.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() =>
                          setAnswerInputs((prev) => ({ ...prev, [q.id]: choice }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#F4F2F0] hover:bg-[#EEECE8] border border-[#D2CECB] text-[12.5px] text-[#0C0A08] transition-colors cursor-pointer"
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {q.status === 'answered' && q.confirmedAnswer ? (
                <div className="rounded-lg bg-[#EAF7F0] border border-[#BCE6CE] px-3.5 py-2.5 flex items-start gap-2 text-[13px] text-[#117A40]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Confirmed Client Answer: </span>
                    {q.confirmedAnswer}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-[#EEECE8]">
                  <input
                    type="text"
                    value={answerInputs[q.id] ?? ''}
                    onChange={(e) =>
                      setAnswerInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Record client's confirmed answer..."
                    className="flex-1 h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!(answerInputs[q.id] ?? '').trim()}
                    onClick={() => {
                      const val = (answerInputs[q.id] ?? '').trim();
                      if (val) void answerQuestion(activeBrief.id, q.id, val);
                    }}
                  >
                    Save Answer
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <GenerateQuestionnaireModal
        brief={activeBrief}
        isOpen={showPortalModal}
        onClose={() => setShowPortalModal(false)}
      />
    </div>
  );
}
