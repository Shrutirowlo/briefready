import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { useAuth } from '../hooks/authContext';
import { useI18n } from '../i18n';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isAuthLoading, login } = useAuth();
  const { t } = useI18n();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isAuthLoading && isAuthenticated) {
    return <Navigate to="/app" replace />;
  }

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/app';
  const resetSuccessMessage =
    (location.state as { resetSuccess?: string } | null)?.resetSuccess || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError(t('auth.loginMissingFields'));
      return;
    }

    setIsSubmitting(true);
    try {
      await login({
        email: email.trim(),
        password,
        rememberMe,
      });
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen br-app-bg text-[#171b3c] flex flex-col justify-between px-4 py-8 sm:px-6 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#c9d2ff]/35 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-[#d7d0ff]/35 blur-3xl" />
      <div className="max-w-md w-full mx-auto my-auto space-y-6 relative z-10">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/85 bg-white/70 px-3 py-1.5 text-[13px] font-medium text-[#414b70] shadow-xs hover:bg-white hover:text-[#171b3c] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('auth.backToHome')}</span>
          </Link>
          <Link
            to="/register"
            className="text-[13px] font-medium text-[#6258bb] hover:text-[#5148a9] hover:underline underline-offset-2"
          >
            {t('auth.createAccount')}
          </Link>
        </div>

        <div className="flex flex-col items-center text-center space-y-2">
          <Link to="/" className="hover:opacity-90 transition-opacity">
            <BrandLogo size="md" />
          </Link>
          <p className="text-[13.5px] text-[#66708f]">
            {t('auth.loginSubtitle')}
          </p>
        </div>

        <Card padding="lg" className="space-y-5">
          <div>
            <h1 className="text-[20px] font-semibold text-[#171b3c]">{t('auth.welcomeBack')}</h1>
            <p className="text-[13px] text-[#66708f] mt-0.5">
              {t('auth.loginDescription')}
            </p>
          </div>

          {resetSuccessMessage && (
            <div className="rounded-xl bg-[#EAF7F0] border border-[#BCE6CE] px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-[#117A40]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{resetSuccessMessage}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#FBEEED] border border-[#F2C6C4] px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-[#A83834]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-[12.5px] font-semibold text-[#171b3c] mb-1">
                {t('auth.emailAddress')}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com" // i18n-ignore -- example address
                className="w-full h-10 px-3 rounded-xl bg-white/75 border border-[#d6dbf3] text-[13.5px] text-[#171b3c] placeholder:text-[#8a91aa] focus:outline-none focus:bg-white focus:border-[#7769d8] transition-colors"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="block text-[12.5px] font-semibold text-[#171b3c] mb-0">
                  {t('auth.password')}
                </label>
                <Link
                  to="/forgot-password"
                  className="text-[12px] font-medium text-[#6258bb] hover:text-[#5148a9] underline underline-offset-2"
                >
                  {t('auth.forgotPassword')}
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  className="w-full h-10 pl-3 pr-10 rounded-xl bg-white/75 border border-[#d6dbf3] text-[13.5px] text-[#171b3c] placeholder:text-[#8a91aa] focus:outline-none focus:bg-white focus:border-[#7769d8] transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#66708f] hover:text-[#171b3c] cursor-pointer"
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[13px] text-[#414b70] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded accent-[#7769d8] cursor-pointer"
              />
              <span>{t('auth.rememberMe')}</span>
            </label>

            <Button
              type="submit"
              variant="lime"
              size="lg"
              className="w-full justify-center"
              disabled={isSubmitting}
              rightIcon={
                isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )
              }
            >
              {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
          </form>

          <div className="pt-3 border-t border-[#e6e9f7] text-center text-[13px] text-[#66708f]">
            {t('auth.newToBriefReady')}{' '}
            <Link
              to="/register"
              className="font-semibold text-[#6258bb] hover:text-[#5148a9] hover:underline underline-offset-2"
            >
              {t('auth.createFreelancerAccount')}
            </Link>
          </div>
        </Card>

        <div className="flex items-center justify-center gap-1.5 text-[12px] text-[#66708f]">
          <Lock className="h-3.5 w-3.5 text-[#7769d8]" />
          <span>{t('auth.loginPrivacyNote')}</span>
        </div>
      </div>
    </div>
  );
}
