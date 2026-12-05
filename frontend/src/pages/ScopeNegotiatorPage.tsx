import { Layers } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { ImpactBadge } from '../components/ui/StatusBadge';
import { useBriefStore } from '../hooks/briefContext';
import type { ScopeBucket } from '../types/brief';

const BUCKETS: Array<{
  id: ScopeBucket;
  title: string;
  subtitle: string;
  tone: 'dark' | 'success' | 'neutral' | 'warning';
}> = [
  {
    id: 'must_have',
    title: 'Must Have',
    subtitle: 'Non-negotiable v1 launch scope',
    tone: 'dark',
  },
  {
    id: 'should_have',
    title: 'Should Have',
    subtitle: 'Important if timeline permits',
    tone: 'success',
  },
  {
    id: 'could_have',
    title: 'Could Have',
    subtitle: 'Phase 2 / nice-to-have backlog',
    tone: 'neutral',
  },
  {
    id: 'needs_clarification',
    title: 'Needs Clarification',
    subtitle: 'Blocked until client confirms',
    tone: 'warning',
  },
];

export function ScopeNegotiatorPage() {
  const { activeBrief, updateRequirement } = useBriefStore();
  if (!activeBrief) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#0C0A08]">Scope Negotiator</h1>
          <p className="text-[14px] text-[#6D6C6B] mt-1">
            Categorize extracted requirements across MoSCoW buckets and quarantine unverified items into Needs Clarification.
          </p>
        </div>
        <Badge tone="neutral" dot>
          <span className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5" />
            {activeBrief.requirements.length} total requirements
          </span>
        </Badge>
      </div>

      {/* 4-Column Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {BUCKETS.map((bucket) => {
          const items = activeBrief.requirements.filter((r) => r.scopeBucket === bucket.id);
          return (
            <Card key={bucket.id} padding="none" className="overflow-hidden flex flex-col">
              <div
                className={`p-4 border-b ${
                  bucket.id === 'must_have'
                    ? 'bg-[#1A1919] text-white border-[#2E2C2A]'
                    : 'bg-[#FAF9F7] text-[#0C0A08] border-[#EEECE8]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold">{bucket.title}</h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11.5px] font-semibold tabular-nums ${
                      bucket.id === 'must_have'
                        ? 'bg-[#E4F222] text-[#0C0A08]'
                        : 'bg-[#EEECE8] text-[#0C0A08]'
                    }`}
                  >
                    {items.length}
                  </span>
                </div>
                <p
                  className={`text-[12px] mt-0.5 ${
                    bucket.id === 'must_have' ? 'text-[#A8A4A0]' : 'text-[#6D6C6B]'
                  }`}
                >
                  {bucket.subtitle}
                </p>
              </div>

              <div className="p-3 space-y-2.5 min-h-[240px] bg-[#F4F2F0]/50">
                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#D2CECB] p-6 text-center text-[12.5px] text-[#6D6C6B]">
                    No requirements in {bucket.title}.
                  </div>
                ) : (
                  items.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-lg bg-white border border-[#D2CECB] p-3.5 space-y-2.5 shadow-[0_1px_2px_rgba(12,10,8,0.02)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Badge
                          tone={
                            req.category === 'confirmed'
                              ? 'success'
                              : req.category === 'unclear'
                              ? 'warning'
                              : 'error'
                          }
                        >
                          {req.category}
                        </Badge>
                        <ImpactBadge level={req.impactLevel} />
                      </div>

                      <h3 className="text-[13.5px] font-semibold text-[#0C0A08] leading-snug">
                        {req.title}
                      </h3>
                      <p className="text-[12px] text-[#6D6C6B] line-clamp-2">{req.explanation}</p>

                      <div className="pt-2 border-t border-[#EEECE8]">
                        <label
                          htmlFor={`bucket-${req.id}`}
                          className="sr-only"
                        >
                          Move {req.title} to bucket
                        </label>
                        <select
                          id={`bucket-${req.id}`}
                          value={req.scopeBucket}
                          onChange={(e) =>
                            void updateRequirement(activeBrief.id, req.id, {
                              scopeBucket: e.target.value as ScopeBucket,
                              origin: 'user_edited',
                            })
                          }
                          className="w-full h-8 px-2.5 rounded-md bg-[#F4F2F0] border border-[#D2CECB] text-[12px] font-medium text-[#0C0A08] cursor-pointer"
                        >
                          <option value="must_have">Move to: Must Have</option>
                          <option value="should_have">Move to: Should Have</option>
                          <option value="could_have">Move to: Could Have</option>
                          <option value="needs_clarification">Move to: Needs Clarification</option>
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
