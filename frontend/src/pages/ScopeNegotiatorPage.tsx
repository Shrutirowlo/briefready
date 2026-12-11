import { Layers } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { HelpTip } from '../components/ui/HelpTip';
import { ImpactBadge } from '../components/ui/StatusBadge';
import { useBriefStore } from '../hooks/briefContext';
import { useI18n, type TranslationKey } from '../i18n';
import type { RequirementItem, ScopeBucket } from '../types/brief';

const BUCKETS: Array<{
  id: ScopeBucket;
  titleKey: TranslationKey;
  subtitleKey: TranslationKey;
  tone: 'dark' | 'success' | 'neutral' | 'warning';
}> = [
  {
    id: 'must_have',
    titleKey: 'negotiator.bucketEssential',
    subtitleKey: 'negotiator.bucketEssentialHint',
    tone: 'dark',
  },
  {
    id: 'should_have',
    titleKey: 'negotiator.bucketImportant',
    subtitleKey: 'negotiator.bucketImportantHint',
    tone: 'success',
  },
  {
    id: 'could_have',
    titleKey: 'negotiator.bucketNiceToHave',
    subtitleKey: 'negotiator.bucketNiceToHaveHint',
    tone: 'neutral',
  },
  {
    id: 'needs_clarification',
    titleKey: 'negotiator.bucketNeedsDiscussion',
    subtitleKey: 'negotiator.bucketNeedsDiscussionHint',
    tone: 'warning',
  },
];

const CATEGORY_LABEL_KEYS: Record<RequirementItem['category'], TranslationKey> = {
  confirmed: 'common.statusConfirmed',
  unclear: 'common.statusUnclear',
  missing: 'common.statusMissing',
};

export function ScopeNegotiatorPage() {
  const { t, tx } = useI18n();
  const { activeBrief, updateRequirement } = useBriefStore();
  if (!activeBrief) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] font-semibold text-[#171b3c]">{t('negotiator.title')}</h1>
            <HelpTip
              term={t('negotiator.title')}
              explanation={t('negotiator.help')}
            />
          </div>
          <p className="text-[14px] text-[#66708f] mt-1">
            {t('negotiator.subtitle')}
          </p>
        </div>
        <Badge tone="neutral" dot>
          <span className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-[#7769d8]" />
            {t('negotiator.totalRequirements', { count: activeBrief.requirements.length })}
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
                    ? 'bg-gradient-to-r from-[#26264f] to-[#5148a9] text-white border-white/15'
                    : 'bg-[#f4f6ff]/75 text-[#171b3c] border-[#e6e9f7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold">{t(bucket.titleKey)}</h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11.5px] font-semibold tabular-nums ${
                      bucket.id === 'must_have'
                        ? 'bg-white/20 text-white'
                        : 'bg-white/85 border border-[#d6dbf3] text-[#171b3c]'
                    }`}
                  >
                    {items.length}
                  </span>
                </div>
                <p
                  className={`text-[12px] mt-0.5 ${
                    bucket.id === 'must_have' ? 'text-[#c3cae8]' : 'text-[#66708f]'
                  }`}
                >
                  {t(bucket.subtitleKey)}
                </p>
              </div>

              <div className="p-3 space-y-2.5 min-h-[240px] bg-[#f4f6ff]/45">
                {items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#c9d1ee] p-6 text-center text-[12.5px] text-[#66708f]">
                    {t('negotiator.emptyBucket', { bucket: t(bucket.titleKey) })}
                  </div>
                ) : (
                  items.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl bg-white/85 backdrop-blur-sm border border-white/95 p-3.5 space-y-2.5 shadow-[0_4px_14px_rgba(76,91,150,0.06)]"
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
                          {tx(CATEGORY_LABEL_KEYS[req.category] ?? '', req.category)}
                        </Badge>
                        <ImpactBadge level={req.impactLevel} />
                      </div>

                      <h3 className="text-[13.5px] font-semibold text-[#171b3c] leading-snug">
                        {req.title}
                      </h3>
                      <p className="text-[12px] text-[#66708f] line-clamp-2">{req.explanation}</p>

                      <div className="pt-2 border-t border-[#e6e9f7]">
                        <label
                          htmlFor={`bucket-${req.id}`}
                          className="sr-only"
                        >
                          {t('negotiator.moveLabel', { title: req.title })}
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
                          className="w-full h-8 px-2.5 rounded-lg bg-[#f4f6ff] border border-[#d6dbf3] text-[12px] font-medium text-[#171b3c] focus:outline-none focus:border-[#7769d8] cursor-pointer"
                        >
                          <option value="must_have">
                            {t('negotiator.moveTo', { bucket: t('negotiator.bucketEssential') })}
                          </option>
                          <option value="should_have">
                            {t('negotiator.moveTo', { bucket: t('negotiator.bucketImportant') })}
                          </option>
                          <option value="could_have">
                            {t('negotiator.moveTo', { bucket: t('negotiator.bucketNiceToHave') })}
                          </option>
                          <option value="needs_clarification">
                            {t('negotiator.moveTo', { bucket: t('negotiator.bucketNeedsDiscussion') })}
                          </option>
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
