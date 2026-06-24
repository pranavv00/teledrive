'use client';

import { useQuery } from '@tanstack/react-query';
import { Settings, User, Shield, Monitor, Palette, Keyboard, HardDrive } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';

import { cn, formatBytes } from '@/lib/utils';
import { getApiClient, useAuthStore } from '@/stores/auth-store';

const settingsNav = [
  { href: '/settings', icon: User, label: 'Account' },
  { href: '/settings/encryption', icon: Shield, label: 'Encryption' },
  { href: '/settings/devices', icon: Monitor, label: 'Devices' },
  { href: '/settings/appearance', icon: Palette, label: 'Appearance' },
  { href: '/settings/shortcuts', icon: Keyboard, label: 'Shortcuts' },
];

export default function SettingsPage() {
  const { user } = useAuthStore();
  const { theme, setTheme } = useTheme();
  const client = getApiClient();

  const { data: storage } = useQuery({
    queryKey: ['storage'],
    queryFn: () => client.getStorageUsage(),
  });

  return (
    <div>
      <div className="mb-8 flex items-center gap-2">
        <Settings className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Settings</h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-[240px,1fr]">
        {/* Sidebar */}
        <nav className="space-y-1">
          {settingsNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Content */}
        <div className="space-y-8">
          {/* Account */}
          <section className="rounded-xl border border-border p-6">
            <h2 className="mb-4 text-lg font-semibold">Account</h2>
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                  {user?.firstName?.charAt(0) ?? '?'}
                </div>
                <div>
                  <p className="font-medium">
                    {user?.firstName} {user?.lastName ?? ''}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    @{user?.username ?? 'No username'} · Telegram ID: {user?.telegramId}
                  </p>
                  {user?.isPremium && (
                    <span className="mt-1 inline-flex items-center rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2 py-0.5 text-xs font-medium text-white">
                      ⭐ Premium
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Storage */}
          <section className="rounded-xl border border-border p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <HardDrive className="h-5 w-5" />
              Storage
            </h2>
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {formatBytes(storage?.used ?? 0)} used
                  </span>
                  <span className="font-medium text-emerald-500">Unlimited</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full gradient-primary transition-all"
                    style={{ width: '2%' }}
                  />
                </div>
              </div>

              <div className="text-sm text-muted-foreground">
                <p>{storage?.totalFiles ?? 0} files stored</p>
              </div>

              {storage?.byExtension && storage.byExtension.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {storage.byExtension.slice(0, 6).map((ext) => (
                    <div key={ext.extension} className="rounded-lg bg-muted/50 p-3">
                      <p className="text-xs font-medium uppercase text-muted-foreground">
                        .{ext.extension}
                      </p>
                      <p className="mt-1 text-sm font-semibold">{ext.count} files</p>
                      <p className="text-xs text-muted-foreground">{formatBytes(ext.totalSize)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Appearance */}
          <section className="rounded-xl border border-border p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Palette className="h-5 w-5" />
              Appearance
            </h2>
            <div className="flex gap-3">
              {(['light', 'dark', 'system'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className={cn(
                    'rounded-lg border px-4 py-2 text-sm font-medium capitalize transition-all',
                    theme === t
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-border text-muted-foreground hover:bg-accent',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
