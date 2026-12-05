import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  getClientPortalMetadataApi,
  requestPortalOtpApi,
  saveClientPortalDraftApi,
  submitClientPortalApi,
  verifyClientPortalApi,
} from '../services/api';
import type {
  BudgetFlexibility,
  BudgetPreference,
  ClientPortalMetadata,
  ClientPortalQuestionnairePayload,
  ClientPortalSubmitResponse,
  ClientQuestionResponse,
  FeaturePriorityChoice,
  PhasingWillingness,
} from '../types/brief';

const PRIORITY_OPTIONS: Array<{ value: FeaturePriorityChoice; label: string; hint: string }> = [
  { value: 'must_have', label: 'Must Have', hint: 'Essential for launch' },
  { value: 'should_have', label: 'Should Have', hint: 'Important if budget fits' },
  { value: 'could_have', label: 'Could Have', hint: 'Nice for Phase 2' },
  { value: 'not_needed', label: 'Not Needed', hint: 'Skip this' },
  { value: 'need_more_info', label: 'Need More Info', hint: 'Let’s discuss' },
];

const BUDGET_RANGES = [
  'Under $10,000',
  '$10,000 - $20,000',
  '$20,000 - $35,000',
  '$35,000 - $60,000',
  '$60,000+',
  'Not sure yet',
];

const TIMELINE_OPTIONS = [
  '2-4 weeks (Urgent MVP)',
  '1-2 months',
  '2-3 months',
  '3-6 months',
  'Flexible / Not sure yet',
];

export function ClientPortalPage() {
  const { token = '' } = useParams<{ token: string }>();

  const [meta, setMeta] = useState<ClientPortalMetadata | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  // Verification gate state
  const [accessCode, setAccessCode] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [simulatedOtp, setSimulatedOtp] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Verified questionnaire payload
  const [payload, setPayload] = useState<ClientPortalQuestionnairePayload | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Answers state
  const [responses, setResponses] = useState<Record<string, ClientQuestionResponse>>({});
  const [priorities, setPriorities] = useState<Record<string, FeaturePriorityChoice>>({});
  const [additionalFeatures, setAdditionalFeatures] = useState<
    Array<{ featureTitle: string; featureDescription: string; clientPriority: FeaturePriorityChoice }>
  >([]);
  const [newFeatureTitle, setNewFeatureTitle] = useState('');
  const [newFeatureDesc, setNewFeatureDesc] = useState('');

  const [budget, setBudget] = useState<BudgetPreference>({
    approximateBudget: '$10,000 - $20,000',
    budgetFlexibility: 'somewhat_flexible',
    preferredTimeline: '1-2 months',
    willingToPhase: 'open_to_it',
    essentialOverOptional: 'yes',
    additionalNotes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedMsg, setDraftSavedMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<ClientPortalSubmitResponse | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingMeta(true);
      setFatalError(null);
      try {
        const m = await getClientPortalMetadataApi(token);
        if (active) setMeta(m);
      } catch (err) {
        if (active) {
          setFatalError(
            err instanceof Error
              ? err.message
              : 'This project invitation link is invalid or unavailable.'
          );
        }
      } finally {
        if (active) setLoadingMeta(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleRequestOtp = async () => {
    setVerifyError(null);
    try {
      const res = await requestPortalOtpApi(token);
      setOtpNotice(res.message);
      if (res.simulatedOtpPreview) {
        setSimulatedOtp(res.simulatedOtpPreview);
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to send verification code.');
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    if (!accessCode.trim()) {
      setVerifyError('Please enter your 6-character access code.');
      return;
    }
    setVerifying(true);
    try {
      const data = await verifyClientPortalApi(token, {
        accessCode: accessCode.trim().toUpperCase(),
        otpCode: otpCode.trim() || undefined,
      });
      setPayload(data);

      // Initialize defaults
      const initResp: Record<string, ClientQuestionResponse> = {};
      data.questions.forEach((q) => {
        const existing = data.existingResponses.find((r) => r.questionId === q.id);
        initResp[q.id] = existing ?? {
          questionId: q.id,
          selectedOptions: [],
          otherText: '',
          textAnswer: '',
        };
      });
      setResponses(initResp);

      const initPrio: Record<string, FeaturePriorityChoice> = {};
      data.featurePriorities.forEach((fp) => {
        initPrio[fp.id] = fp.clientPriority ?? fp.suggestedPriority ?? 'should_have';
      });
      setPriorities(initPrio);

      if (data.existingBudgetPreference) {
        setBudget(data.existingBudgetPreference);
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const toggleOption = (questionId: string, questionType: string, value: string) => {
    setResponses((prev) => {
      const curr = prev[questionId] ?? {
        questionId,
        selectedOptions: [],
        otherText: '',
        textAnswer: '',
      };
      if (questionType === 'single_select') {
        return {
          ...prev,
          [questionId]: { ...curr, selectedOptions: [value] },
        };
      }
      const exists = curr.selectedOptions.includes(value);
      const nextOpts = exists
        ? curr.selectedOptions.filter((v) => v !== value)
        : [...curr.selectedOptions, value];
      return {
        ...prev,
        [questionId]: { ...curr, selectedOptions: nextOpts },
      };
    });
  };

  const handleAddExtraFeature = () => {
    if (!newFeatureTitle.trim()) return;
    setAdditionalFeatures((prev) => [
      ...prev,
      {
        featureTitle: newFeatureTitle.trim(),
        featureDescription: newFeatureDesc.trim() || 'Suggested during project onboarding.',
        clientPriority: 'should_have',
      },
    ]);
    setNewFeatureTitle('');
    setNewFeatureDesc('');
  };

  const handleSaveDraft = async () => {
    if (!payload) return;
    setSavingDraft(true);
    setDraftSavedMsg(null);
    setSubmitError(null);
    try {
      const res = await saveClientPortalDraftApi(token, {
        accessCode: accessCode.trim().toUpperCase(),
        otpCode: otpCode.trim() || undefined,
        responses: Object.values(responses),
        featurePriorities: payload.featurePriorities.map((fp) => ({
          id: fp.id,
          clientPriority: priorities[fp.id] ?? fp.suggestedPriority,
        })),
        budgetPreference: budget,
      });
      setDraftSavedMsg(`Progress saved (${res.answeredQuestions} answered)`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save progress.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async () => {
    if (!payload) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitClientPortalApi(token, {
        accessCode: accessCode.trim().toUpperCase(),
        otpCode: otpCode.trim() || undefined,
        responses: Object.values(responses),
        featurePriorities: payload.featurePriorities.map((fp) => ({
          id: fp.id,
          clientPriority: priorities[fp.id] ?? fp.suggestedPriority,
        })),
        additionalFeatures,
        budgetPreference: budget,
      });
      setSubmittedResult(res);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit questionnaire.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F2F0] text-[#0C0A08] flex flex-col">
      {/* Simple Client Header */}
      <header className="bg-white border-b border-[#D2CECB] px-4 sm:px-8 h-16 flex items-center justify-between">
        <BrandLogo />
        <div className="flex items-center gap-2 text-[12px] text-[#6D6C6B]">
          <Lock className="h-3.5 w-3.5 text-[#18A957]" />
          <span>Private Project Onboarding</span>
        </div>
      </header>

      <main className="flex-1 px-4 py-8 sm:py-10 max-w-3xl w-full mx-auto space-y-6">
        {loadingMeta ? (
          <Card padding="lg" className="text-center py-14 space-y-3">
            <Loader2 className="h-7 w-7 animate-spin mx-auto text-[#0C0A08]" />
            <p className="text-[14px] text-[#6D6C6B]">Loading your project onboarding portal...</p>
          </Card>
        ) : fatalError || !meta ? (
          <Card padding="lg" className="text-center py-12 space-y-3">
            <AlertTriangle className="h-8 w-8 text-[#D9534F] mx-auto" />
            <h1 className="text-[20px] font-semibold text-[#0C0A08]">Invitation Unavailable</h1>
            <p className="text-[14px] text-[#6D6C6B] max-w-md mx-auto">
              {fatalError || 'This invitation link is no longer valid.'}
            </p>
          </Card>
        ) : submittedResult ? (
          <Card padding="lg" className="text-center py-10 space-y-4">
            <div className="h-12 w-12 rounded-full bg-[#EAF7F0] text-[#18A957] flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="text-[24px] font-semibold text-[#0C0A08]">
              Thank you, {meta.clientName}!
            </h1>
            <p className="text-[14.5px] text-[#4B4947] max-w-lg mx-auto leading-relaxed">
              {submittedResult.message}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px] text-[#0C0A08]">
              <span>Project: <strong>{submittedResult.projectName}</strong></span>
              <span>·</span>
              <span>{submittedResult.answeredQuestions} questions recorded</span>
            </div>
            {submittedResult.mismatchWarnings.length > 0 && (
              <div className="text-left rounded-xl bg-[#FDF5E8] border border-[#F4D9AC] p-4 max-w-xl mx-auto space-y-1.5">
                <div className="text-[13px] font-semibold text-[#9E6814]">
                  Scope & Timeline Notes Shared With Your Team:
                </div>
                <ul className="text-[12.5px] text-[#4B4947] list-disc pl-5 space-y-1">
                  {submittedResult.mismatchWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        ) : !payload ? (
          /* Access Code + Optional Email OTP Verification Gate */
          <Card padding="lg" className="space-y-5 max-w-lg mx-auto">
            <div className="space-y-1.5">
              <Badge tone="lime">Project Clarification</Badge>
              <h1 className="text-[24px] font-semibold text-[#0C0A08]">{meta.projectName}</h1>
              <p className="text-[13.5px] text-[#6D6C6B]">
                Prepared for <strong className="text-[#0C0A08]">{meta.clientName}</strong>
              </p>
            </div>

            <div className="rounded-lg bg-[#F4F2F0] border border-[#D2CECB] p-3.5 text-[13.5px] text-[#3F3E3C]">
              {meta.projectSummaryForClient}
            </div>

            {meta.status === 'used' && (
              <div className="rounded-lg bg-[#EAF7F0] border border-[#BCE6CE] p-3 text-[13px] text-[#117A40]">
                This one-time invitation has already been completed and submitted. Contact your developer if you need a new invitation link.
              </div>
            )}

            {verifyError && (
              <div className="rounded-lg bg-[#FBEEED] border border-[#F2C6C4] p-3 text-[13px] text-[#A83834]">
                {verifyError}
              </div>
            )}

            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#0C0A08] mb-1.5">
                  6-Character Access Code
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-[#6D6C6B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    placeholder="e.g., A7K9P2"
                    className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] font-mono text-[15px] tracking-widest uppercase focus:outline-none focus:bg-white focus:border-[#1A1919]"
                    required
                  />
                </div>
              </div>

              {meta.requireEmailOtp && !meta.otpVerified && (
                <div className="rounded-xl border border-[#D2CECB] p-4 space-y-3 bg-[#FAF9F7]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold text-[#0C0A08] flex items-center gap-1.5">
                      <MailCheck className="h-4 w-4 text-[#18A957]" />
                      Email Verification ({meta.maskedEmail})
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void handleRequestOtp()}>
                      Send Code
                    </Button>
                  </div>

                  {otpNotice && (
                    <p className="text-[12px] text-[#117A40]">{otpNotice}</p>
                  )}
                  {simulatedOtp && (
                    <div className="rounded-md bg-[#E4F222] text-[#0C0A08] px-3 py-1.5 text-[12px] font-medium">
                      Demo Email OTP Preview: <strong className="font-mono">{simulatedOtp}</strong>
                    </div>
                  )}

                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit email verification code"
                    className="w-full h-10 px-3 rounded-lg bg-white border border-[#D2CECB] font-mono text-[14px]"
                  />
                </div>
              )}

              <Button
                type="submit"
                variant="lime"
                size="lg"
                disabled={verifying}
                className="w-full"
                rightIcon={!verifying ? <ArrowRight className="h-4 w-4" /> : undefined}
              >
                {verifying ? 'Verifying...' : 'Open Project Questions'}
              </Button>
            </form>
          </Card>
        ) : (
          /* Guided 4-Step Onboarding Wizard */
          <div className="space-y-6">
            {/* Project Banner & Progress */}
            <Card padding="md" className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h1 className="text-[20px] font-semibold text-[#0C0A08]">
                    {payload.projectName}
                  </h1>
                  <p className="text-[13px] text-[#6D6C6B]">
                    {payload.projectSummary}
                  </p>
                </div>
                <Badge tone="dark">Step {step} of 4</Badge>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1">
                {[
                  { n: 1 as const, label: '1. Questions' },
                  { n: 2 as const, label: '2. Priorities' },
                  { n: 3 as const, label: '3. Budget & Time' },
                  { n: 4 as const, label: '4. Review' },
                ].map((s) => (
                  <button
                    key={s.n}
                    type="button"
                    onClick={() => setStep(s.n)}
                    className={`py-2 px-2 rounded-lg text-[12px] font-semibold text-center transition-colors cursor-pointer ${
                      step === s.n
                        ? 'bg-[#1A1919] text-[#E4F222]'
                        : step > s.n
                        ? 'bg-[#EAF7F0] text-[#117A40]'
                        : 'bg-[#F4F2F0] text-[#6D6C6B]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </Card>

            {/* Step 1: Questions */}
            {step === 1 && (
              <div className="space-y-4">
                {payload.questions.map((q, idx) => {
                  const ans = responses[q.id] ?? {
                    questionId: q.id,
                    selectedOptions: [],
                    otherText: '',
                    textAnswer: '',
                  };
                  const hasOtherSelected = ans.selectedOptions.includes('Other');

                  return (
                    <Card key={q.id} padding="lg" className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="neutral">{q.category.replace('_', ' ')}</Badge>
                        <span className="text-[12px] text-[#6D6C6B]">
                          Question {idx + 1} of {payload.questions.length}
                        </span>
                      </div>

                      <h2 className="text-[16.5px] font-semibold text-[#0C0A08] leading-snug">
                        {q.prompt}
                      </h2>
                      {q.helperText && (
                        <p className="text-[13px] text-[#6D6C6B]">{q.helperText}</p>
                      )}

                      {q.questionType === 'text' ? (
                        <textarea
                          rows={3}
                          value={ans.textAnswer ?? ''}
                          onChange={(e) =>
                            setResponses((prev) => ({
                              ...prev,
                              [q.id]: { ...ans, textAnswer: e.target.value },
                            }))
                          }
                          placeholder="Optional short notes..."
                          className="w-full p-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13.5px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                        />
                      ) : (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt) => {
                              const selected = ans.selectedOptions.includes(opt.value);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => toggleOption(q.id, q.questionType, opt.value)}
                                  className={`text-left px-3.5 py-2.5 rounded-lg border text-[13.5px] transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                    selected
                                      ? 'bg-[#1A1919] text-white border-[#1A1919] font-medium'
                                      : opt.isSpecial
                                      ? 'bg-[#FAF9F7] text-[#4B4947] border-dashed border-[#D2CECB] hover:bg-[#EEECE8]'
                                      : 'bg-white text-[#0C0A08] border-[#D2CECB] hover:bg-[#F4F2F0]'
                                  }`}
                                >
                                  <span>{opt.label}</span>
                                  {selected && <Check className="h-4 w-4 text-[#E4F222] shrink-0" />}
                                </button>
                              );
                            })}
                          </div>

                          {hasOtherSelected && (
                            <input
                              type="text"
                              value={ans.otherText ?? ''}
                              onChange={(e) =>
                                setResponses((prev) => ({
                                  ...prev,
                                  [q.id]: { ...ans, otherText: e.target.value },
                                }))
                              }
                              placeholder="Please specify briefly..."
                              className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13.5px]"
                            />
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Step 2: Feature Priorities */}
            {step === 2 && (
              <div className="space-y-4">
                <Card padding="md" className="bg-[#FAF9F7]">
                  <h2 className="text-[16px] font-semibold text-[#0C0A08]">
                    Select Feature Priorities
                  </h2>
                  <p className="text-[13px] text-[#6D6C6B] mt-0.5">
                    Tap how important each proposed feature is for your initial launch.
                  </p>
                </Card>

                {payload.featurePriorities.map((fp) => {
                  const current = priorities[fp.id] ?? fp.suggestedPriority;
                  return (
                    <Card key={fp.id} padding="md" className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[15.5px] font-semibold text-[#0C0A08]">
                          {fp.featureTitle}
                        </h3>
                        {fp.origin === 'ai_suggested' && (
                          <Badge tone="neutral">
                            <span className="flex items-center gap-1">
                              <Sparkles className="h-3 w-3" />
                              Suggested Add-On
                            </span>
                          </Badge>
                        )}
                      </div>
                      <p className="text-[13px] text-[#6D6C6B]">{fp.featureDescription}</p>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {PRIORITY_OPTIONS.map((opt) => {
                          const active = current === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setPriorities((prev) => ({ ...prev, [fp.id]: opt.value }))
                              }
                              className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#1A1919] text-white border-[#1A1919]'
                                  : 'bg-[#F4F2F0] text-[#0C0A08] border-[#D2CECB] hover:bg-[#EEECE8]'
                              }`}
                            >
                              <div className="text-[12.5px] font-semibold">{opt.label}</div>
                              <div
                                className={`text-[10.5px] mt-0.5 ${
                                  active ? 'text-[#E4F222]' : 'text-[#6D6C6B]'
                                }`}
                              >
                                {opt.hint}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })}

                {/* Add custom feature */}
                <Card padding="md" className="space-y-3 border-dashed">
                  <div className="text-[14px] font-semibold text-[#0C0A08]">
                    Anything missing from this feature list? (Optional)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={newFeatureTitle}
                      onChange={(e) => setNewFeatureTitle(e.target.value)}
                      placeholder="Feature name"
                      className="h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                    />
                    <input
                      type="text"
                      value={newFeatureDesc}
                      onChange={(e) => setNewFeatureDesc(e.target.value)}
                      placeholder="Short description (optional)"
                      className="h-9 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={handleAddExtraFeature}
                  >
                    Add Feature to List
                  </Button>
                  {additionalFeatures.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {additionalFeatures.map((af, idx) => (
                        <Badge key={idx} tone="lime">
                          + {af.featureTitle}
                        </Badge>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* Step 3: Budget & Timeline */}
            {step === 3 && (
              <Card padding="lg" className="space-y-5">
                <div>
                  <h2 className="text-[17px] font-semibold text-[#0C0A08]">
                    Budget & Launch Preferences
                  </h2>
                  <p className="text-[13px] text-[#6D6C6B] mt-0.5">
                    Helps us align scope and phasing cleanly with your timeline and budget goals.
                  </p>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#0C0A08] mb-2">
                    1. Approximate Total Budget
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BUDGET_RANGES.map((range) => (
                      <button
                        key={range}
                        type="button"
                        onClick={() => setBudget((b) => ({ ...b, approximateBudget: range }))}
                        className={`p-2.5 rounded-lg border text-[13px] font-medium cursor-pointer ${
                          budget.approximateBudget === range
                            ? 'bg-[#1A1919] text-white border-[#1A1919]'
                            : 'bg-[#F4F2F0] text-[#0C0A08] border-[#D2CECB]'
                        }`}
                      >
                        {range}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-semibold text-[#0C0A08] mb-1.5">
                      2. Budget Flexibility
                    </label>
                    <select
                      value={budget.budgetFlexibility}
                      onChange={(e) =>
                        setBudget((b) => ({
                          ...b,
                          budgetFlexibility: e.target.value as BudgetFlexibility,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                    >
                      <option value="strict">Strict (Fixed cap)</option>
                      <option value="somewhat_flexible">Somewhat flexible for key features</option>
                      <option value="flexible">Flexible based on scope value</option>
                      <option value="not_sure">Not sure yet</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[13px] font-semibold text-[#0C0A08] mb-1.5">
                      3. Preferred Delivery Timeline
                    </label>
                    <select
                      value={budget.preferredTimeline}
                      onChange={(e) =>
                        setBudget((b) => ({ ...b, preferredTimeline: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                    >
                      {TIMELINE_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-semibold text-[#0C0A08] mb-1.5">
                      4. Do you prefer a smaller first release (v1 + v2)?
                    </label>
                    <select
                      value={budget.willingToPhase}
                      onChange={(e) =>
                        setBudget((b) => ({
                          ...b,
                          willingToPhase: e.target.value as PhasingWillingness,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                    >
                      <option value="yes">Yes — launch a smaller core v1 first</option>
                      <option value="open_to_it">Open to recommendations</option>
                      <option value="no">No — everything must launch together</option>
                      <option value="not_sure">Not sure yet</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[13px] font-semibold text-[#0C0A08] mb-1.5">
                      5. Can advanced features be developed later?
                    </label>
                    <select
                      value={budget.essentialOverOptional}
                      onChange={(e) =>
                        setBudget((b) => ({
                          ...b,
                          essentialOverOptional: e.target.value as PhasingWillingness,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                    >
                      <option value="yes">Yes — focus on essential features first</option>
                      <option value="open_to_it">Open to recommendations</option>
                      <option value="no">No — advanced features are needed in v1</option>
                      <option value="not_sure">Not sure yet</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#0C0A08] mb-1.5">
                    Additional Notes on Budget or Timeline (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={budget.additionalNotes ?? ''}
                    onChange={(e) => setBudget((b) => ({ ...b, additionalNotes: e.target.value }))}
                    placeholder="Any fixed launch events, board dates, or grant deadlines?"
                    className="w-full p-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px]"
                  />
                </div>
              </Card>
            )}

            {/* Step 4: Review & Submit */}
            {step === 4 && (
              <Card padding="lg" className="space-y-5">
                <div>
                  <h2 className="text-[18px] font-semibold text-[#0C0A08]">
                    Review & Submit Your Responses
                  </h2>
                  <p className="text-[13.5px] text-[#6D6C6B] mt-0.5">
                    Review your answers below before final submission. This one-time link will lock once submitted.
                  </p>
                </div>

                {submitError && (
                  <div className="rounded-lg bg-[#FBEEED] border border-[#F2C6C4] p-3 text-[13px] text-[#A83834]">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
                  <div className="rounded-lg bg-[#F4F2F0] p-3.5">
                    <div className="text-[#6D6C6B]">Questions Answered</div>
                    <div className="text-[20px] font-semibold text-[#0C0A08] tabular-nums mt-0.5">
                      {
                        Object.values(responses).filter(
                          (r) => r.selectedOptions.length > 0 || r.textAnswer?.trim()
                        ).length
                      }{' '}
                      / {payload.questions.length}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F4F2F0] p-3.5">
                    <div className="text-[#6D6C6B]">Must-Have Features</div>
                    <div className="text-[20px] font-semibold text-[#0C0A08] tabular-nums mt-0.5">
                      {Object.values(priorities).filter((p) => p === 'must_have').length +
                        additionalFeatures.filter((a) => a.clientPriority === 'must_have').length}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F4F2F0] p-3.5">
                    <div className="text-[#6D6C6B]">Budget & Timeline</div>
                    <div className="text-[14px] font-semibold text-[#0C0A08] mt-1">
                      {budget.approximateBudget} · {budget.preferredTimeline}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[#EEECE8] border border-[#EEECE8] rounded-xl px-4">
                  {payload.questions.map((q) => {
                    const ans = responses[q.id];
                    const txt =
                      ans?.selectedOptions.join(', ') ||
                      ans?.textAnswer?.trim() ||
                      'Not answered';
                    return (
                      <div key={q.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[13px]">
                        <span className="text-[#6D6C6B]">{q.prompt}</span>
                        <span className="font-medium text-[#0C0A08] shrink-0">
                          {txt}
                          {ans?.otherText ? ` (${ans.otherText})` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Navigation Footer */}
            {draftSavedMsg && (
              <div className="text-right text-[12.5px] font-medium text-[#117A40]">
                {draftSavedMsg}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={step === 1}
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
              >
                Back
              </Button>

              <div className="flex items-center gap-2">
                {step < 4 && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={savingDraft}
                    onClick={() => void handleSaveDraft()}
                  >
                    {savingDraft ? 'Saving...' : 'Save Progress'}
                  </Button>
                )}

                {step < 4 ? (
                  <Button
                    type="button"
                    variant="primary"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    onClick={() => setStep((s) => ((s + 1) as 1 | 2 | 3 | 4))}
                  >
                    Continue
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="lime"
                    size="lg"
                    disabled={submitting || payload.status === 'used'}
                    leftIcon={
                      submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )
                    }
                    onClick={() => void handleSubmit()}
                  >
                    {payload.status === 'used'
                      ? 'Already Submitted'
                      : submitting
                      ? 'Submitting & Updating Scope...'
                      : 'Submit Clarification Form'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
