'use client';

import { motion } from 'framer-motion';
import { Cloud, ArrowRight, Shield, Zap, Folder, Lock, Check } from 'lucide-react';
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
    // Force dark mode aesthetic on the landing page
    <div className="dark relative min-h-screen bg-neutral-950 text-neutral-200 antialiased selection:bg-white/30 selection:text-white">
      
      {/* Sticky Header */}
      <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex h-16 items-center justify-between gap-4 rounded-full border border-white/10 bg-neutral-950/50 px-4 shadow-2xl backdrop-blur-md sm:h-[4.25rem] sm:px-6">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 transition-colors hover:bg-white/20">
                <Cloud className="h-5 w-5 text-white" />
              </div>
            </Link>
            
            <nav className="hidden items-center gap-2 md:flex">
              {['Features', 'Architecture', 'Pricing', 'Docs'].map((item) => (
                <Link
                  key={item}
                  href={`#${item.toLowerCase()}`}
                  className="rounded-full px-4 py-2 text-sm font-medium text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {item}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                href="/login"
                className="hidden rounded-full px-4 py-2.5 text-sm font-medium text-neutral-400 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-transform hover:scale-[0.98] active:scale-95"
              >
                Start for free
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-hidden">
        {/* Background Image & Gradient */}
        {/* Background Gradient */}
        <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-neutral-900 via-neutral-950 to-neutral-950"></div>

        {/* Hero Content */}
        <div className="relative z-10 mx-auto mt-20 flex max-w-5xl flex-col items-center px-4 text-center sm:px-6">
          <motion.p 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-4 text-sm font-medium text-neutral-400 sm:text-base"
          >
            Unlimited cloud storage from <span className="underline decoration-white/30 decoration-dashed underline-offset-4">TeleDrive</span>
          </motion.p>
          
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="flex flex-col gap-2 text-balance font-bold leading-[1.05] tracking-tight text-white"
          >
            <span className="text-[clamp(40px,8vw,100px)]">Cloud storage is infinite.</span>
            <span className="text-[clamp(40px,8vw,100px)] text-white/40">Your monthly bill is zero.</span>
          </motion.h1>
          
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="mt-6 max-w-2xl text-pretty text-base font-normal leading-relaxed text-neutral-300 sm:text-lg"
          >
            Transform Telegram's unlimited cloud into a modern, encrypted file manager. 
            Upload huge files at blistering speeds, stream media natively, and never worry about running out of space again.
          </motion.p>
          
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="mt-10"
          >
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-full bg-white px-8 py-4 text-base font-semibold text-neutral-950 shadow-2xl shadow-white/10 transition-transform hover:scale-[1.02] active:scale-95"
            >
              Get Started
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Highlights Strip */}
      <section className="border-y border-white/10 bg-neutral-950 px-6 py-12 md:py-16">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-12 gap-y-6 text-sm font-medium tracking-wide text-neutral-400 sm:text-base">
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-white/20"></span>
            Streaming Uploads
          </div>
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-white/20"></span>
            Auto-Chunking
          </div>
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-white/20"></span>
            E2E Encrypted
          </div>
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-white/20"></span>
            Virtual Filesystem
          </div>
          <div className="flex items-center gap-3 text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white"></span>
            Unlimited Space
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="border-b border-white/10 bg-neutral-950 px-6 py-24 md:py-32">
        <div className="mx-auto max-w-6xl">
          <header className="mb-16 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-white">
              <Zap className="h-5 w-5" />
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-white">Engineered for speed.</h2>
          </header>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Cloud,
                title: 'Unlimited Storage',
                desc: 'Telegram provides unlimited cloud storage. Upload files of any size with automatic chunking.',
              },
              {
                icon: Folder,
                title: 'Virtual Filesystem',
                desc: 'Organize files in folders, search instantly, tag and favorite — just like any modern cloud drive.',
              },
              {
                icon: Lock,
                title: 'Ironclad Security',
                desc: 'Optional AES-256-GCM encryption with Argon2 key derivation. Your keys never leave your device.',
              },
              {
                icon: Zap,
                title: 'Blazing Fast',
                desc: 'Sub-100ms API responses, parallel chunk uploads, Redis caching, and optimistic UI updates.',
              },
              {
                icon: ArrowRight,
                title: 'Cross-Platform Sync',
                desc: 'Desktop apps for Windows and macOS with folder sync, tray icon, and background uploads.',
              },
              {
                icon: Shield,
                title: 'Native Media Streaming',
                desc: 'Stream 4K videos, view PDFs, and listen to music directly in the browser without downloading.',
              },
            ].map((feature, i) => (
              <div
                key={i}
                className="group flex flex-col gap-4 rounded-[2rem] border border-white/10 bg-white/[0.02] p-8 transition-colors hover:bg-white/[0.04]"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-white">
                  <feature.icon className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-white">{feature.title}</h3>
                <p className="leading-relaxed text-neutral-400">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="bg-neutral-950 px-6 py-24 md:py-32">
        <div className="mx-auto max-w-5xl">
          <header className="mb-16 text-center">
            <span className="mb-4 inline-block rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-sm font-medium text-neutral-300">
              Pricing
            </span>
            <h2 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Honest pricing. Start free.
            </h2>
            <p className="mt-4 text-lg text-neutral-400">
              No hidden seat fees. No arbitrary storage limits. 
            </p>
          </header>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
            {/* Standard Cloud Ticket */}
            <div className="relative flex flex-col rounded-[2.5rem] border border-white/10 bg-white/[0.02] p-8 sm:p-10">
              <h3 className="text-2xl font-semibold text-white">Standard Cloud</h3>
              <p className="mt-2 text-neutral-400">Google Drive, Dropbox, iCloud</p>
              
              <div className="my-8 flex items-baseline gap-2">
                <span className="text-5xl font-bold text-white">$10+</span>
                <span className="text-neutral-500">per month</span>
              </div>
              
              <ul className="mb-10 flex flex-col gap-4 text-neutral-300">
                <li className="flex items-center gap-3">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500/20 text-red-400">×</span>
                  Strict storage limits (2TB max)
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500/20 text-red-400">×</span>
                  Proprietary vendor lock-in
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500/20 text-red-400">×</span>
                  They can read your files
                </li>
              </ul>
            </div>

            {/* TeleDrive Ticket */}
            <div className="relative flex flex-col overflow-hidden rounded-[2.5rem] border border-white/20 bg-white/[0.05] p-8 sm:p-10">
              <div className="absolute inset-0 bg-gradient-to-b from-white/[0.08] to-transparent"></div>
              <div className="relative z-10">
                <div className="flex items-center justify-between">
                  <h3 className="text-2xl font-semibold text-white">TeleDrive</h3>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-black">
                    Popular
                  </span>
                </div>
                <p className="mt-2 text-neutral-400">Powered by Telegram Cloud</p>
                
                <div className="my-8 flex items-baseline gap-2">
                  <span className="text-5xl font-bold text-white">$0</span>
                  <span className="text-neutral-500">forever</span>
                </div>
                
                <ul className="mb-10 flex flex-col gap-4 text-neutral-300">
                  <li className="flex items-center gap-3">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-white"><Check className="h-3 w-3" /></span>
                    Unlimited 10TB+ storage
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-white"><Check className="h-3 w-3" /></span>
                    Upload massive files for free
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-white"><Check className="h-3 w-3" /></span>
                    E2E AES-256 encryption
                  </li>
                </ul>
                
                <Link
                  href="/login"
                  className="mt-auto flex w-full items-center justify-center rounded-full bg-white py-4 text-base font-semibold text-neutral-950 transition-transform hover:scale-[1.02] active:scale-95"
                >
                  Get Started for Free
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-neutral-950 px-6 py-12">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-white/50" />
            <span className="font-semibold text-white/50">TeleDrive</span>
          </div>
          <p className="text-sm text-neutral-500">
            © {new Date().getFullYear()} TeleDrive. Not affiliated with Telegram FZ-LLC.
          </p>
          <div className="flex gap-4 text-sm font-medium text-neutral-500">
            <a href="#" className="hover:text-white transition-colors">Twitter</a>
            <a href="https://github.com/pranavv00/teledrive" className="hover:text-white transition-colors">GitHub</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
