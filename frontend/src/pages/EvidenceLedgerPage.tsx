import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSearch, Link2, ShieldAlert } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useBriefStore } from '../hooks/briefContext';
import type { EvidenceSpan, ProjectBrief } from '../types/brief';

type EvidenceFilter = 'all' | 'verified' | 'partial' | 'unverified';

export function EvidenceLedgerPage() {
  const { activeBrief } = useBriefStore();
  if (!activeBrief) return null;
  return <EvidenceLedgerInner activeBrief={activeBrief} />;
}

function EvidenceLedgerInner({ activeBrief }: { activeBrief: ProjectBrief }) {
  const { updateRequirement } = useBriefStore();
  const [filter, setFilter] = useState<EvidenceFilter>('all');
  const [selectedEvId, setSelectedEvId] = useState<string | null>(
    activeBrief.evidence[0]?.id ?? null
  );
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [quoteInput, setQuoteInput] = useState('');

  const evidenceRows = useMemo<EvidenceSpan[]>(() => {
    if (activeBrief.evidence.length > 0) return activeBrief.evidence;
    return activeBrief.requirements.map((r) => ({
      id: `ev-${r.id}`,
      requirementId: r.id,
      requirementTitle: r.title,
      quote: r.sourceEvidence || 'No direct quote found in original request',
      startIndex: null,
      endIndex: null,
      verificationStatus: (r.sourceEvidence ? 'verified' : 'unverified') as EvidenceSpan['verificationStatus'],
    }));
  }, [activeBrief.evidence, activeBrief.requirements]);

  const filteredRows = useMemo(() => {
    if (filter === 'all') return evidenceRows;
    return evidenceRows.filter((e) => e.verificationStatus === filter);
  }, [evidenceRows, filter]);

  const verifiedCount = evidenceRows.filter((e) => e.verificationStatus === 'verified').length;
  const coveragePct = Math.round((verifiedCount / Math.max(1, evidenceRows.length)) * 100);

  const selectedEvidence =
    evidenceRows.find((e) => e.id === selectedEvId) ?? filteredRows[0] ?? null;

  // Highlight selected quote inside rawClientRequest
  const highlightedSource = useMemo(() => {
    const text = activeBrief.rawClientRequest;
    const quote = selectedEvidence?.quote;
    if (!quote || selectedEvidence?.verificationStatus === 'unverified') {
      return <span>{text}</span>;
    }
    const idx = text.toLowerCase().indexOf(quote.toLowerCase());
    if (idx === -1) {
      return <span>{text}</span>;
    }
    const before = text.slice(0, idx);
    const match = text.slice(idx, idx + quote.length);
    const after = text.slice(idx + quote.length);
    return (
      <>
        <span>{before}</span>
        <mark className="bg-[#E4F222] text-[#0C0A08] px-1 py-0.5 rounded font-medium">
          {match}
        </mark>
        <span>{after}</span>
      </>
    );
  }, [activeBrief.rawClientRequest, selectedEvidence]);

  const handleSaveQuote = async (e: React.FormEvent, reqId: string) => {
    e.preventDefault();
    await updateRequirement(activeBrief.id, reqId, {
      sourceEvidence: quoteInput.trim() || null,
      category: quoteInput.trim() ? 'confirmed' : 'unclear',
      origin: 'user_edited',
    });
    setEditingReqId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#0C0A08]">Evidence Ledger</h1>
          <p className="text-[14px] text-[#6D6C6B] mt-1">
            Audit every extracted requirement against exact supporting phrases in {activeBrief.clientName}'s original request.
          </p>
        </div>
        <Card padding="sm" className="flex items-center gap-3">
          <div className="text-[12px] text-[#6D6C6B]">Verified Quote Coverage</div>
          <div className="text-[20px] font-semibold text-[#0C0A08] tabular-nums">{coveragePct}%</div>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `All (${evidenceRows.length})` },
            {
              id: 'verified',
              label: `Verified (${evidenceRows.filter((e) => e.verificationStatus === 'verified').length})`,
            },
            {
              id: 'partial',
              label: `Needs Review (${evidenceRows.filter((e) => e.verificationStatus === 'partial').length})`,
            },
            {
              id: 'unverified',
              label: `Unverified / Missing (${evidenceRows.filter((e) => e.verificationStatus === 'unverified').length})`,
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

      {/* Split View: Source Text (5 cols) + Ledger Rows (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card padding="lg" className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-semibold text-[#0C0A08] flex items-center gap-2">
              <FileSearch className="h-4 w-4" />
              Original Client Source Text
            </h2>
            {selectedEvidence && (
              <Badge
                tone={
                  selectedEvidence.verificationStatus === 'verified'
                    ? 'success'
                    : selectedEvidence.verificationStatus === 'partial'
                    ? 'warning'
                    : 'error'
                }
              >
                {selectedEvidence.verificationStatus}
              </Badge>
            )}
          </div>

          <div className="rounded-lg bg-[#F4F2F0] border border-[#D2CECB] p-4 text-[13.5px] text-[#2A2827] leading-relaxed whitespace-pre-wrap">
            {highlightedSource}
          </div>

          <p className="text-[12px] text-[#6D6C6B]">
            Click any requirement row on the right to highlight its exact matching span inside the original message.
          </p>
        </Card>

        <div className="lg:col-span-7 space-y-3">
          {filteredRows.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="No evidence items match this filter"
              description="Try selecting All to review all extracted requirements."
            />
          ) : (
            filteredRows.map((ev) => {
              const isSelected = selectedEvidence?.id === ev.id;
              const isEditing = editingReqId === ev.requirementId;
              return (
                <Card
                  key={ev.id}
                  padding="md"
                  className={`transition-all ${
                    isSelected ? 'ring-2 ring-[#1A1919]' : 'hover:border-[#9E9B98]'
                  }`}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedEvId(ev.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelectedEvId(ev.id);
                    }}
                    className="cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            ev.verificationStatus === 'verified'
                              ? 'success'
                              : ev.verificationStatus === 'partial'
                              ? 'warning'
                              : 'error'
                          }
                          dot
                        >
                          {ev.verificationStatus === 'verified'
                            ? 'Exact Match Verified'
                            : ev.verificationStatus === 'partial'
                            ? 'Partial / Needs Review'
                            : 'Unverified / No Quote'}
                        </Badge>
                        {ev.startIndex !== null && ev.endIndex !== null && (
                          <span className="text-[11px] font-mono text-[#6D6C6B]">
                            chars {ev.startIndex}–{ev.endIndex}
                          </span>
                        )}
                        <Badge tone={ev.evidenceSource === 'client_questionnaire' ? 'lime' : 'neutral'}>
                          {ev.evidenceSource === 'client_questionnaire'
                            ? 'Client Questionnaire'
                            : 'Original Request'}
                        </Badge>
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Link2 className="h-3.5 w-3.5" />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingReqId(ev.requirementId);
                          setQuoteInput(
                            ev.verificationStatus === 'unverified' ? '' : ev.quote
                          );
                        }}
                      >
                        Bind Quote
                      </Button>
                    </div>

                    <h3 className="text-[15px] font-semibold text-[#0C0A08]">
                      {ev.requirementTitle}
                    </h3>

                    <div
                      className={`rounded-lg p-3 text-[13px] ${
                        ev.verificationStatus === 'verified'
                          ? 'bg-[#EAF7F0] border border-[#BCE6CE] text-[#0C0A08]'
                          : ev.verificationStatus === 'partial'
                          ? 'bg-[#FDF5E8] border border-[#F4D9AC] text-[#0C0A08]'
                          : 'bg-[#FBEEED] border border-[#F2C6C4] text-[#A83834]'
                      }`}
                    >
                      <span className="font-semibold">
                        {ev.verificationStatus === 'unverified' ? 'Missing Evidence: ' : 'Source Quote: '}
                      </span>
                      {ev.verificationStatus === 'unverified' ? ev.quote : `"${ev.quote}"`}
                    </div>

                    {ev.note && (
                      <p className="text-[12px] text-[#6D6C6B] flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{ev.note}</span>
                      </p>
                    )}
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => void handleSaveQuote(e, ev.requirementId)}
                      className="mt-3 pt-3 border-t border-[#EEECE8] space-y-2"
                    >
                      <input
                        type="text"
                        value={quoteInput}
                        onChange={(e) => setQuoteInput(e.target.value)}
                        placeholder="Paste exact phrase from original client text..."
                        className="w-full h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingReqId(null)}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" variant="primary" size="sm">
                          Verify & Save Quote
                        </Button>
                      </div>
                    </form>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
