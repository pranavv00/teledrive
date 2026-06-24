'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cloud, Phone, ArrowRight, Loader2, KeyRound, QrCode } from 'lucide-react';
import { useAuthStore, getApiClient } from '@/stores/auth-store';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';

type LoginStep = 'phone' | 'code' | '2fa';

export default function LoginPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const [step, setStep] = useState<LoginStep>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneCodeHash, setPhoneCodeHash] = useState('');
  const [password, setPassword] = useState('');
  const [loginMode, setLoginMode] = useState<'phone' | 'qr'>('qr');
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const qrPollRef = useRef<NodeJS.Timeout | null>(null);

  const initQr = async () => {
    try {
      const client = getApiClient();
      const res = await client.initQrAuth();
      setQrToken(res.token);
    } catch (err) {
      toast.error('Failed to load QR code');
    }
  };

  useEffect(() => {
    if (loginMode === 'qr') {
      initQr();
    } else {
      if (qrPollRef.current) clearInterval(qrPollRef.current);
    }
    return () => {
      if (qrPollRef.current) clearInterval(qrPollRef.current);
    };
  }, [loginMode]);

  useEffect(() => {
    if (loginMode !== 'qr' || !qrToken) return;

    qrPollRef.current = setInterval(async () => {
      try {
        const client = getApiClient();
        const res = await client.checkQrStatus(qrToken);
        if (res.status === 'success' && res.user && res.tokens && res.sessionId) {
          if (qrPollRef.current) clearInterval(qrPollRef.current);
          setAuth(res.user, res.tokens, res.sessionId);
          toast.success(`Welcome, ${res.user.firstName}!`);
          router.push('/drive');
        }
      } catch (err) {
        // If expired, re-init
        const error = err as Error;
        if (error.message?.toLowerCase().includes('expired')) {
          initQr();
        }
      }
    }, 2500);

    return () => {
      if (qrPollRef.current) clearInterval(qrPollRef.current);
    };
  }, [qrToken, loginMode, router, setAuth]);

  const handleSendCode = async () => {
    if (!phoneNumber.trim()) {
      toast.error('Please enter your phone number');
      return;
    }

    setIsSubmitting(true);
    try {
      const client = getApiClient();
      const result = await client.initMtproto(phoneNumber);
      setPhoneCodeHash(result.phoneCodeHash);
      setStep('code');
      toast.success('Verification code sent to your Telegram app');
    } catch (err) {
      const error = err as { message?: string };
      toast.error(error.message ?? 'Failed to send verification code');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async () => {
    if (!phoneCode.trim()) {
      toast.error('Please enter the verification code');
      return;
    }

    setIsSubmitting(true);
    try {
      const client = getApiClient();
      const result = await client.verifyMtproto(phoneNumber, phoneCode, phoneCodeHash);
      setAuth(result.user, result.tokens, result.sessionId);
      toast.success(`Welcome, ${result.user.firstName}!`);
      router.push('/drive');
    } catch (err) {
      const error = err as { message?: string };
      if (error.message?.includes('2FA') || error.message?.includes('password')) {
        setStep('2fa');
      } else {
        toast.error(error.message ?? 'Verification failed');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background">
      {/* Background gradients */}
      <div className="absolute inset-0">
        <div className="absolute -left-40 top-20 h-[600px] w-[600px] rounded-full bg-blue-500/5 blur-[150px]" />
        <div className="absolute -right-40 bottom-20 h-[500px] w-[500px] rounded-full bg-indigo-500/5 blur-[150px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md px-6"
      >
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl gradient-primary shadow-lg shadow-primary/25">
            <Cloud className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold">Sign in to TeleDrive</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Connect your Telegram account to get started
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xl shadow-black/5">
          {/* Mode Switcher */}
          <div className="mb-6 flex rounded-lg bg-muted/50 p-1">
            <button
              onClick={() => setLoginMode('qr')}
              className={`flex flex-1 items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition-all ${
                loginMode === 'qr'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <QrCode className="h-4 w-4" />
              QR Code
            </button>
            <button
              onClick={() => setLoginMode('phone')}
              className={`flex flex-1 items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition-all ${
                loginMode === 'phone'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Phone className="h-4 w-4" />
              Phone
            </button>
          </div>

          <AnimatePresence mode="wait">
            {loginMode === 'qr' && (
              <motion.div
                key="qr"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col items-center justify-center space-y-6 py-4"
              >
                <div className="relative flex items-center justify-center rounded-2xl bg-white p-4 shadow-sm ring-1 ring-border">
                  {qrToken ? (
                    <QRCodeSVG
                      value={`tg://login?token=${qrToken}`}
                      size={200}
                      level="L"
                      includeMargin={false}
                    />
                  ) : (
                    <div className="flex h-[200px] w-[200px] items-center justify-center">
                      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="text-center">
                  <h3 className="font-medium">Log in by QR Code</h3>
                  <ol className="mt-4 space-y-2 text-left text-sm text-muted-foreground">
                    <li>1. Open Telegram on your phone</li>
                    <li>2. Go to <strong>Settings</strong> &gt; <strong>Devices</strong></li>
                    <li>3. Tap <strong>Link Desktop Device</strong></li>
                  </ol>
                </div>
              </motion.div>
            )}

            {loginMode === 'phone' && step === 'phone' && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="phone" className="mb-1.5 block text-sm font-medium">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="phone"
                    type="tel"
                    placeholder="+1 234 567 8900"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendCode()}
                    className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-4 text-sm outline-none ring-ring transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoFocus
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Include your country code. We'll send a code to your Telegram app.
                </p>
              </div>

              <button
                onClick={handleSendCode}
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Send Code
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </motion.div>
          )}

          {step === 'code' && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="code" className="mb-1.5 block text-sm font-medium">
                  Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="code"
                    type="text"
                    placeholder="12345"
                    value={phoneCode}
                    onChange={(e) => setPhoneCode(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleVerifyCode()}
                    maxLength={6}
                    className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-4 text-center text-lg font-mono tracking-[0.5em] outline-none ring-ring transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                    autoFocus
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Check your Telegram app for the verification code.
                </p>
              </div>

              <button
                onClick={handleVerifyCode}
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Verify & Sign In
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <button
                onClick={() => setStep('phone')}
                className="w-full text-center text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                ← Back to phone number
              </button>
            </motion.div>
          )}

          {step === '2fa' && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
                  Two-Factor Password
                </label>
                <input
                  id="password"
                  type="password"
                  placeholder="Your 2FA password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background py-2.5 px-4 text-sm outline-none ring-ring transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                  autoFocus
                />
              </div>

              <button
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Sign In'
                )}
              </button>
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          By signing in, you agree to allow TeleDrive to access your Telegram account for file storage purposes only.
        </p>
      </motion.div>
    </div>
  );
}
