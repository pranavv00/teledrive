'use client';

import { useEffect, useState, useCallback, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Cloud, FolderOpen, Clock, Star, Trash2, Share2, Settings,
  Search, Upload, Moon, Sun, Grid3X3, List,
  LogOut, HardDrive, Menu, X, FolderPlus
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useDropzone } from 'react-dropzone';
import { useQueryClient } from '@tanstack/react-query';

import { cn, formatBytes } from '@/lib/utils';
import { useAuthStore, getApiClient } from '@/stores/auth-store';
import { UploadQueue } from '@/components/UploadQueue';
import { useFileStore } from '@/stores/file-store';
import { useUploadStore } from '@/stores/upload-store';

const navItems = [
  { href: '/drive', icon: FolderOpen, label: 'My Drive' },
  { href: '/recent', icon: Clock, label: 'Recent' },
  { href: '/favorites', icon: Star, label: 'Favorites' },
  { href: '/shared', icon: Share2, label: 'Shared' },
  { href: '/trash', icon: Trash2, label: 'Trash' },
];

export default function DriveLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { viewMode, setViewMode } = useFileStore();
  const { addToQueue, togglePanel, queue } = useUploadStore();
  const { theme, setTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, hasHydrated, router]);

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const { currentFolderId } = useFileStore.getState();
      addToQueue(acceptedFiles, currentFolderId);
    },
    [addToQueue],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    noClick: true,
    noKeyboard: true,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  const handleLogout = async () => {
    try {
      const client = getApiClient();
      await client.logout();
    } catch {
      // Logout locally even if API fails
    }
    logout();
    router.push('/login');
  };

  const activeUploads = queue.filter(
    (u) => u.status === 'uploading' || u.status === 'pending',
  ).length;

  if (!hasHydrated || !isAuthenticated) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-background" {...getRootProps()}>
      <input {...getInputProps()} />

      {/* Drag overlay */}
      <AnimatePresence>
        {isDragActive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.9 }}
              className="flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed border-primary bg-primary/5 p-16"
            >
              <Upload className="h-16 w-16 text-primary" />
              <p className="text-xl font-semibold">Drop files to upload</p>
              <p className="text-sm text-muted-foreground">
                Files will be uploaded to your current folder
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 260 : 0 }}
        className="flex flex-col overflow-hidden border-r border-sidebar-border bg-sidebar"
      >
        <div className="min-w-[260px]">
          {/* Logo */}
          <div className="flex h-14 items-center gap-2.5 px-5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-primary">
              <Cloud className="h-4 w-4 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight">TeleDrive</span>
          </div>

          {/* New Actions */}
          <div className="px-3 py-2 space-y-1.5">
            <button
              onClick={() => {
                const input = document.createElement('input');
                input.type = 'file';
                input.multiple = true;
                input.onchange = (e) => {
                  const files = (e.target as HTMLInputElement).files;
                  if (files) {
                    const { currentFolderId } = useFileStore.getState();
                    addToQueue(Array.from(files), currentFolderId);
                  }
                };
                input.click();
              }}
              className="flex w-full items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md hover:shadow-primary/20"
            >
              <Upload className="h-4 w-4" />
              Upload Files
            </button>
            <button
              onClick={async () => {
                const name = window.prompt('Enter folder name:');
                if (name && name.trim()) {
                  try {
                    const { currentFolderId } = useFileStore.getState();
                    const client = getApiClient();
                    await client.createFolder(name.trim(), currentFolderId);
                    queryClient.invalidateQueries({ queryKey: ['folder'] });
                  } catch (err) {
                    console.error(err);
                    window.alert('Failed to create folder');
                  }
                }
              }}
              className="flex w-full items-center gap-2 rounded-xl bg-sidebar-accent/50 px-4 py-2 text-sm font-medium text-sidebar-foreground transition-all hover:bg-sidebar-accent hover:text-foreground"
            >
              <FolderPlus className="h-4 w-4" />
              New Folder
            </button>
          </div>

          {/* Navigation */}
          <nav className="mt-2 space-y-0.5 px-3">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                      : 'text-sidebar-foreground hover:bg-sidebar-accent/50',
                  )}
                >
                  <item.icon className={cn('h-4 w-4', isActive && 'text-primary')} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Storage */}
          <div className="mt-auto px-3 py-4">
            <div className="rounded-xl border border-sidebar-border bg-sidebar-accent/30 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-sidebar-foreground">
                <HardDrive className="h-3.5 w-3.5" />
                Storage
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-sidebar-border">
                <div
                  className="h-full rounded-full gradient-primary transition-all"
                  style={{ width: `${Math.min(((user?.storageUsed ?? 0) / (1024 * 1024 * 1024 * 100)) * 100, 100)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {formatBytes(user?.storageUsed ?? 0)} used · Unlimited
              </p>
            </div>
          </div>
        </div>
      </motion.aside>

      {/* Main */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="flex h-14 items-center gap-4 border-b border-border bg-background/95 px-4 backdrop-blur-sm">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Search */}
          <form onSubmit={handleSearch} className="relative flex-1 max-w-xl">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search files, folders, tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              className={cn(
                'w-full rounded-lg border bg-muted/50 py-2 pl-9 pr-4 text-sm outline-none transition-all',
                searchFocused
                  ? 'border-primary bg-background ring-2 ring-primary/20'
                  : 'border-transparent hover:bg-muted',
              )}
            />
            <kbd className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground sm:block">
              ⌘K
            </kbd>
          </form>

          {/* Actions */}
          <div className="flex items-center gap-1">
            {/* View toggle */}
            <div className="flex items-center rounded-lg border border-border">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  'rounded-l-lg p-1.5 transition-colors',
                  viewMode === 'grid' ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Grid3X3 className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={cn(
                  'rounded-r-lg p-1.5 transition-colors',
                  viewMode === 'list' ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            {/* Upload badge */}
            {activeUploads > 0 && (
              <button
                onClick={togglePanel}
                className="relative rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Upload className="h-5 w-5" />
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                  {activeUploads}
                </span>
              </button>
            )}

            {/* Theme toggle */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            {/* Settings */}
            <Link
              href="/settings"
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Settings className="h-5 w-5" />
            </Link>

            {/* User menu */}
            <div className="relative ml-2 flex items-center gap-2 rounded-lg border border-border px-2.5 py-1">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {user?.firstName?.charAt(0) ?? '?'}
              </div>
              <span className="hidden text-sm font-medium sm:block">
                {user?.firstName ?? 'User'}
              </span>
              <button onClick={handleLogout} className="ml-1 text-muted-foreground hover:text-destructive">
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      
      <UploadQueue />
    </div>
  );
}
