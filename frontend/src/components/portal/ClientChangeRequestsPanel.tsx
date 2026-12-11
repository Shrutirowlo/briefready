import React, { useCallback, useEffect, useState } from 'react';
import { Check, GitPullRequestArrow, Loader2, MessageCircleQuestion, Send, X } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { useI18n } from '../../i18n';
import {
  decideClientChangeRequestApi,
  listClientChangeRequestsApi,
  submitClientChangeRequestApi,
} from '../../services/api';
import type { ClientChangeRequestItem } from '../../types/brief';

interface Props {
  token: string;
  accessCode: string;
  otpCode?: string;
}

type Decision = 'accept' | 'reject' | 'request_clarification';

const fieldClass =
  'w-full rounded-xl border border-[#e6e9f7] bg-white/85 px-3 py-2 text-[13px] text-[#171b3c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7769d8]/50';

/**
 * Client-side review of change requests the freelancer has sent (accept / decline / ask a question),
 * plus a form to submit a new request that is checked against the agreed scope.
 */
export function ClientChangeRequestsPanel({ token, accessCode, otpCode }: Props) {
  const { t, tx, formatNumber } = useI18n();
  const [items, setItems] = useState<ClientChangeRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newText, setNewText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const creds = { accessCode: accessCode.trim().toUpperCase(), otpCode: otpCode?.trim() || undefined };
  const credKey = `${creds.accessCode}|${creds.otpCode ?? ''}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [code, otp] = credKey.split('|');
      setItems(await listClientChangeRequestsApi(token, { accessCode: code, otpCode: otp || undefined }));
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('scopeCreep.clientLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [token, credKey, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const money = (amount: number, currency: string) => {
    try {
      return formatNumber(amount, { style: 'currency', currency, maximumFractionDigits: 0 });
    } catch {
      return `${currency} ${formatNumber(amount, { maximumFractionDigits: 0 })}`;
    }
  };

  const decide = async (item: ClientChangeRequestItem, decision: Decision, note?: string) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await decideClientChangeRequestApi(token, item.id, { ...creds, decision, note });
      setItems((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setNotice(tx(`scopeCreep.clientDecided_${decision}`));
      return true;
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('common.somethingWentWrong'));
      return false;
    }
  };

  const submitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newText.trim().length < 5) {
      setError(t('scopeCreep.textTooShort'));
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await submitClientChangeRequestApi(token, {
        ...creds,
        title: newTitle.trim() || t('scopeCreep.defaultTitle'),
        requestText: newText.trim(),
      });
      setNewTitle('');
      setNewText('');
      setNotice(t('scopeCreep.clientSubmitted'));
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('common.somethingWentWrong'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card padding="lg" className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[#171b3c]">
          <GitPullRequestArrow className="h-4 w-4 text-[#7769d8]" aria-hidden="true" />
          {t('scopeCreep.clientPanelTitle')}
        </h2>
        <p className="mt-1 text-[12.5px] text-[#66708f]">{t('scopeCreep.clientPanelDesc')}</p>
      </div>

      <div aria-live="polite" className="space-y-2">
        {notice && <p className="rounded-lg bg-[#eefaf2] px-3 py-2 text-[12.5px] text-[#2f5b40]">{notice}</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-[#fff6f6] px-3 py-2 text-[12.5px] text-[#a23b3b]">
            {error}
          </p>
        )}
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-[#66708f]" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-[#7769d8]" aria-hidden="true" />
          {t('common.loading')}
        </p>
      ) : items.length === 0 ? (
        <p className="text-[13px] text-[#66708f]">{t('scopeCreep.clientEmpty')}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <ClientItem key={item.id} item={item} money={money} onDecide={decide} />
          ))}
        </ul>
      )}

      <form onSubmit={(e) => void submitNew(e)} className="space-y-2 border-t border-[#eef0f8] pt-4" noValidate>
        <h3 className="text-[14px] font-semibold text-[#171b3c]">{t('scopeCreep.clientSubmitTitle')}</h3>
        <p className="text-[12px] text-[#66708f]">{t('scopeCreep.clientSubmitDesc')}</p>
        <label htmlFor="ccr-title" className="block text-[12px] font-medium text-[#4c5577]">
          {t('scopeCreep.clientSubmitTitleLabel')}
        </label>
        <input id="ccr-title" value={newTitle} maxLength={240} onChange={(e) => setNewTitle(e.target.value)} className={fieldClass} />
        <label htmlFor="ccr-text" className="block text-[12px] font-medium text-[#4c5577]">
          {t('scopeCreep.clientSubmitTextLabel')}
        </label>
        <textarea id="ccr-text" rows={3} value={newText} maxLength={8000} onChange={(e) => setNewText(e.target.value)} className={fieldClass} />
        <Button
          type="submit"
          size="sm"
          variant="primary"
          disabled={submitting || !newText.trim()}
          leftIcon={submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
        >
          {t('scopeCreep.clientSubmitButton')}
        </Button>
      </form>
    </Card>
  );
}

function ClientItem({
  item,
  money,
  onDecide,
}: {
  item: ClientChangeRequestItem;
  money: (amount: number, currency: string) => string;
  onDecide: (item: ClientChangeRequestItem, decision: Decision, note?: string) => Promise<boolean>;
}) {
  const { t, tx, formatNumber } = useI18n();
  const [busy, setBusy] = useState<Decision | null>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const awaiting = item.status === 'awaiting_client';

  const run = async (decision: Decision, text?: string) => {
    setBusy(decision);
    const ok = await onDecide(item, decision, text);
    setBusy(null);
    if (ok) {
      setAsking(false);
      setNote('');
    }
  };

  const days =
    item.estimatedDaysMin && item.estimatedDaysMax
      ? item.estimatedDaysMin === item.estimatedDaysMax
        ? t('scopeCreep.estimateDaysSingle', { days: item.estimatedDaysMin })
        : t('scopeCreep.estimateDays', { min: item.estimatedDaysMin, max: item.estimatedDaysMax })
      : null;

  return (
    <li className="space-y-2 rounded-xl border border-[#e6e9f7] bg-white/80 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={item.status === 'approved' ? 'success' : item.status === 'rejected' ? 'neutral' : 'warning'}>
          {tx(`scopeCreep.clientStatus_${item.status}`, item.status)}
        </Badge>
        {item.relatedRequirementCodes.map((c) => (
          <span key={c} className="rounded-md bg-[#eef0fc] px-2 py-0.5 text-[11px] font-semibold text-[#5148a9]">
            {c}
          </span>
        ))}
      </div>
      <p className="break-words text-[14px] font-semibold text-[#171b3c]">{item.title}</p>
      <p className="whitespace-pre-wrap break-words text-[12.5px] text-[#4c5577]">“{item.requestText}”</p>
      <p className="text-[12.5px] text-[#4c5577]">
        {item.estimateAvailable
          ? t('scopeCreep.clientEstimate', {
              hours: formatNumber(item.estimatedAdditionalHours),
              cost: money(item.estimatedAdditionalCost, item.currencyCode),
            })
          : t('scopeCreep.clientNoEstimate')}
        {days && <span className="block">{t('scopeCreep.clientEstimateDays', { days })}</span>}
      </p>
      {item.clarificationQuestions.length > 0 && (
        <ul className="list-disc pl-5 text-[12.5px] text-[#5e4a1a]">
          {item.clarificationQuestions.map((q, i) => (
            <li key={`${q.code}-${i}`}>{tx(`scopeCreep.q_${q.code}`, q.text, q.params)}</li>
          ))}
        </ul>
      )}
      {item.freelancerResponse && (
        <div className="rounded-lg bg-[#f4f6fc] px-3 py-2 text-[12.5px] text-[#4c5577]">
          <p className="text-[11px] font-semibold text-[#8a93b3]">{t('scopeCreep.clientFreelancerNote')}</p>
          <p className="whitespace-pre-wrap">{item.freelancerResponse}</p>
        </div>
      )}
      {item.clientResponse && (
        <div className="rounded-lg bg-[#eefaf2] px-3 py-2 text-[12.5px] text-[#2f5b40]">
          <p className="text-[11px] font-semibold text-[#5f8a70]">{t('scopeCreep.clientYourNote')}</p>
          <p className="whitespace-pre-wrap">{item.clientResponse}</p>
        </div>
      )}
      {awaiting && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            variant="primary"
            disabled={busy !== null}
            leftIcon={busy === 'accept' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            onClick={() => {
              if (window.confirm(t('scopeCreep.clientConfirmAccept'))) void run('accept');
            }}
          >
            {t('scopeCreep.clientAccept')}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy !== null} leftIcon={<X className="h-3.5 w-3.5" />} onClick={() => void run('reject')}>
            {t('scopeCreep.clientReject')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy !== null}
            aria-expanded={asking}
            leftIcon={<MessageCircleQuestion className="h-3.5 w-3.5" />}
            onClick={() => setAsking((v) => !v)}
          >
            {t('scopeCreep.clientAskQuestion')}
          </Button>
        </div>
      )}
      {awaiting && asking && (
        <div className="space-y-2">
          <label htmlFor={`ccr-note-${item.id}`} className="block text-[12px] font-medium text-[#4c5577]">
            {t('scopeCreep.clientNoteLabel')}
          </label>
          <textarea
            id={`ccr-note-${item.id}`}
            rows={2}
            maxLength={4000}
            value={note}
            aria-invalid={!!noteError}
            onChange={(e) => setNote(e.target.value)}
            className={fieldClass}
          />
          {noteError && (
            <p role="alert" className="text-[12px] text-[#a23b3b]">
              {noteError}
            </p>
          )}
          <Button
            size="sm"
            variant="primary"
            disabled={busy !== null}
            leftIcon={<Send className="h-3.5 w-3.5" />}
            onClick={() => {
              if (!note.trim()) {
                setNoteError(t('scopeCreep.clientNoteRequired'));
                return;
              }
              setNoteError(null);
              void run('request_clarification', note.trim());
            }}
          >
            {t('scopeCreep.clientSendQuestion')}
          </Button>
        </div>
      )}
    </li>
  );
}
