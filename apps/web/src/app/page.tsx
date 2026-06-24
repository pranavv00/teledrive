'use client';

import { motion } from 'framer-motion';
import { Cloud, ArrowRight, Shield, Zap, Folder, Lock } from 'lucide-react';
import Link from 'next/link';
import { useAuthStore } from '@/stores/auth-store';
import { redirect } from 'next/navigation';
import { useEffect } from 'react';

export default function HomePage() {
  const { isAuthenticated, isLoading } = useAuthStore();

  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      redirect('/drive');
    }
  }, [isAuthenticated, isLoading]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      {/* Gradient Background */}
      <div className="absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-blue-500/10 blur-[120px]" />
        <div className="absolute -right-40 top-1/2 h-[400px] w-[400px] rounded-full bg-indigo-500/10 blur-[120px]" />
        <div className="absolute bottom-0 left-1/2 h-[300px] w-[300px] -translate-x-1/2 rounded-full bg-purple-500/10 blur-[120px]" />
      </div>

      {/* Navigation */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-4 md:px-12 lg:px-20">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg gradient-primary">
            <Cloud className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight">TeleDrive</span>
        </div>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/25"
        >
          Get Started
          <ArrowRight className="h-4 w-4" />
        </Link>
      </nav>

      {/* Hero */}
      <main className="relative z-10 mx-auto max-w-6xl px-6 pt-20 md:pt-32">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="text-center"
        >
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/50 bg-muted/50 px-4 py-1.5 text-sm text-muted-foreground backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-green-500" />
            Unlimited cloud storage, powered by Telegram
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl">
            Your files,{' '}
            <span className="gradient-text">unlimited</span>{' '}
            and{' '}
            <span className="gradient-text">encrypted</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl">
            TeleDrive transforms Telegram's unlimited cloud into a modern file manager.
            Drag, drop, organize — just like Google Drive, but with no storage limits.
          </p>

          <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-8 py-3.5 text-base font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 hover:shadow-xl hover:shadow-primary/30"
            >
              <Cloud className="h-5 w-5" />
              Start Using TeleDrive
            </Link>
            <a
              href="#features"
              className="inline-flex items-center gap-2 rounded-xl border border-border px-8 py-3.5 text-base font-medium text-foreground transition-all hover:bg-accent"
            >
              Learn More
            </a>
          </div>
        </motion.div>

        {/* Features Grid */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3, ease: 'easeOut' }}
          id="features"
          className="mt-32 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {[
            {
              icon: Cloud,
              title: 'Unlimited Storage',
              description: 'Telegram provides unlimited cloud storage. Upload files of any size with automatic chunking.',
              gradient: 'from-blue-500 to-cyan-500',
            },
            {
              icon: Folder,
              title: 'Virtual Filesystem',
              description: 'Organize files in folders, search instantly, tag and favorite — just like any modern cloud drive.',
              gradient: 'from-violet-500 to-purple-500',
            },
            {
              icon: Lock,
              title: 'End-to-End Encryption',
              description: 'Optional AES-256-GCM encryption with Argon2 key derivation. Your keys never leave your device.',
              gradient: 'from-emerald-500 to-green-500',
            },
            {
              icon: Zap,
              title: 'Blazing Fast',
              description: 'Sub-100ms API responses, parallel chunk uploads, Redis caching, and optimistic UI updates.',
              gradient: 'from-amber-500 to-orange-500',
            },
            {
              icon: Shield,
              title: 'Enterprise Security',
              description: 'CSRF protection, rate limiting, audit logs, device management, and session revocation.',
              gradient: 'from-rose-500 to-pink-500',
            },
            {
              icon: ArrowRight,
              title: 'Cross-Platform Sync',
              description: 'Desktop apps for Windows and macOS with folder sync, tray icon, and background uploads.',
              gradient: 'from-indigo-500 to-blue-500',
            },
          ].map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.4 + i * 0.1 }}
              className="group relative rounded-2xl border border-border/50 bg-card/50 p-6 backdrop-blur-sm transition-all hover:border-border hover:bg-card hover:shadow-lg"
            >
              <div className={`mb-4 inline-flex rounded-xl bg-gradient-to-br ${feature.gradient} p-2.5`}>
                <feature.icon className="h-5 w-5 text-white" />
              </div>
              <h3 className="mb-2 text-lg font-semibold">{feature.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
            </motion.div>
          ))}
        </motion.div>

        {/* Footer */}
        <footer className="mt-32 border-t border-border/50 py-8 text-center text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} TeleDrive. Cloud storage powered by Telegram.</p>
        </footer>
      </main>
    </div>
  );
}
