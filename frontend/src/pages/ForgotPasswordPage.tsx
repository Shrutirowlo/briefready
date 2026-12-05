import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
} from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { forgotPasswordApi, resetPasswordApi } from '../services/api';

export function ForgotPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [step, setStep] = useState<'request' | 'reset' | 'done'>(
    initialToken ? 'reset' : 'request'
  );
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [simulatedPreview, setSimulatedPreview] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setIsSubmitting(true);
    try {
      const res = await forgotPasswordApi(email.trim());
      setInfoMessage(res.message);
      if (res.simulatedResetToken) {
        setSimulatedPreview(res.simulatedResetToken);
        setToken(res.simulatedResetToken);
      }
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request password reset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await resetPasswordApi({
        token: token.trim(),
        newPassword,
        confirmPassword,
      });
      setInfoMessage(res.message);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F2F0] text-[#0C0A08] flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <BrandLogo size="md" />
          <p className="text-[13.5px] text-[#6D6C6B]">Account recovery for freelancers</p>
        </div>

        <Card padding="lg" className="space-y-5">
          {step === 'request' && (
            <>
              <div>
                <h1 className="text-[20px] font-semibold text-[#0C0A08]">Reset your password</h1>
                <p className="text-[13px] text-[#6D6C6B] mt-1">
                  Enter your account email to generate a 20-minute single-use password reset token.
                </p>
              </div>

              {error && (
                <div className="rounded-lg bg-[#FBEEED] border border-[#F2C6C4] px-3.5 py-2.5 flex items-start gap-2 text-[13px] text-[#A83834]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-[12.5px] font-semibold text-[#0C0A08] mb-1">
                    Email address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.com"
                    className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13.5px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full justify-center"
                  disabled={isSubmitting}
                  leftIcon={isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                >
                  {isSubmitting ? 'Sending reset link...' : 'Send reset token'}
                </Button>
              </form>
            </>
          )}

          {step === 'reset' && (
            <>
              <div>
                <h1 className="text-[20px] font-semibold text-[#0C0A08]">Choose a new password</h1>
                <p className="text-[13px] text-[#6D6C6B] mt-1">
                  {infoMessage || 'Paste your reset token and set a new password.'}
                </p>
              </div>

              {simulatedPreview && (
                <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] p-3 text-[12px] text-[#92400E] space-y-1">
                  <div className="font-semibold">Simulated local email delivery</div>
                  <div className="text-[#78350F]">
                    No outbound SMTP server is configured, so your one-time token was pre-filled below:
                  </div>
                  <div className="font-mono text-[11px] break-all bg-white/80 rounded px-2 py-1 border border-[#FDE68A]">
                    {simulatedPreview}
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-[#FBEEED] border border-[#F2C6C4] px-3.5 py-2.5 flex items-start gap-2 text-[13px] text-[#A83834]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleCompleteReset} className="space-y-3.5">
                <div>
                  <label htmlFor="reset-token" className="block text-[12.5px] font-semibold text-[#0C0A08] mb-1">
                    Reset token
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste one-time reset token"
                    className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] font-mono text-[12.5px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="reset-new-pw" className="block text-[12.5px] font-semibold text-[#0C0A08] mb-1">
                    New password
                  </label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13.5px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="reset-confirm-pw" className="block text-[12.5px] font-semibold text-[#0C0A08] mb-1">
                    Confirm new password
                  </label>
                  <input
                    id="reset-confirm-pw"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full h-10 px-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13.5px] focus:outline-none focus:bg-white focus:border-[#1A1919]"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="lime"
                  size="lg"
                  className="w-full justify-center"
                  disabled={isSubmitting}
                  leftIcon={isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                >
                  {isSubmitting ? 'Updating password...' : 'Update password'}
                </Button>
              </form>
            </>
          )}

          {step === 'done' && (
            <div className="space-y-4 text-center py-2">
              <div className="h-11 w-11 rounded-full bg-[#EAF7EE] text-[#18A957] flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-[19px] font-semibold text-[#0C0A08]">Password updated</h1>
                <p className="text-[13px] text-[#6D6C6B] mt-1">
                  {infoMessage || 'All prior sessions were signed out for your security.'}
                </p>
              </div>
              <Link to="/login" className="block">
                <Button variant="lime" size="lg" className="w-full justify-center">
                  Continue to Sign in
                </Button>
              </Link>
            </div>
          )}

          <div className="pt-3 border-t border-[#EEECE8] flex items-center justify-between text-[13px]">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-[#4B4947] hover:text-[#0C0A08] font-medium"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign in
            </Link>
            {step === 'reset' && (
              <button
                type="button"
                onClick={() => setStep('request')}
                className="text-[#6D6C6B] hover:text-[#0C0A08] cursor-pointer"
              >
                Request another token
              </button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
