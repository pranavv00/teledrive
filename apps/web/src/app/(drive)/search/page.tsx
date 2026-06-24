'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Search as SearchIcon, Filter, X } from 'lucide-react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect, Suspense } from 'react';

import { cn, formatBytes, formatDate, getFileIcon } from '@/lib/utils';
import { getApiClient } from '@/stores/auth-store';
import { useFileStore } from '@/stores/file-store';

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const client = getApiClient();
  const { viewMode } = useFileStore();
  const query = searchParams.get('q') ?? '';
  const [localQuery, setLocalQuery] = useState(query);
  const [extensionFilter, setExtensionFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    setLocalQuery(query);
  }, [query]);

  const { data, isLoading } = useQuery({
    queryKey: ['search', query, extensionFilter],
    queryFn: () =>
      client.search(query, {
        ...(extensionFilter ? { extension: extensionFilter } : {}),
      }),
    enabled: query.length > 0,
  });

  const results = data?.results ?? [];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (localQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(localQuery)}`);
    }
  };

  const extensions = ['pdf', 'png', 'jpg', 'mp4', 'zip', 'doc', 'xlsx', 'psd', 'ai', 'fig'];

  return (
    <div>
      {/* Search bar */}
      <form onSubmit={handleSearch} className="mb-6">
        <div className="relative max-w-2xl">
          <SearchIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search files, folders, tags..."
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            className="w-full rounded-xl border border-border bg-card py-3 pl-12 pr-12 text-base outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
            autoFocus
          />
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              'absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 transition-colors',
              showFilters ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Filter className="h-4 w-4" />
          </button>
        </div>
      </form>

      {/* Filters */}
      {showFilters && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6"
        >
          <div className="flex flex-wrap gap-2">
            <span className="text-xs font-medium text-muted-foreground py-1.5">Extension:</span>
            {extensions.map((ext) => (
              <button
                key={ext}
                onClick={() => setExtensionFilter(extensionFilter === ext ? '' : ext)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-all',
                  extensionFilter === ext
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:bg-accent',
                )}
              >
                .{ext}
                {extensionFilter === ext && <X className="ml-1 inline h-3 w-3" />}
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* Results */}
      {query && (
        <p className="mb-4 text-sm text-muted-foreground">
          {isLoading ? 'Searching...' : `${results.length} result${results.length !== 1 ? 's' : ''} for "${query}"`}
        </p>
      )}

      {isLoading && (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      )}

      {!isLoading && results.length === 0 && query && (
        <div className="flex flex-col items-center py-24 text-center">
          <SearchIcon className="mb-4 h-16 w-16 text-muted-foreground/30" />
          <h2 className="text-xl font-semibold">No results found</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Try a different search term or adjust your filters.
          </p>
        </div>
      )}

      <div className={cn(viewMode === 'grid' ? 'file-grid' : 'space-y-1')}>
        {results.map((result, i) => {
          const item = result.item as unknown as Record<string, unknown>;
          const isFolder = result.type === 'folder';

          return (
            <motion.div
              key={item.id as string}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.02 }}
              className={cn(
                'group cursor-pointer rounded-xl border border-border/50 transition-all hover:border-border hover:bg-accent/50',
                viewMode === 'grid' ? 'p-4' : 'flex items-center gap-3 px-4 py-2.5',
              )}
            >
              {viewMode === 'grid' ? (
                <>
                  <div className="mb-3 flex h-20 items-center justify-center rounded-lg bg-muted/50">
                    <span className="text-3xl">
                      {isFolder ? '📁' : getFileIcon(item.mimeType as string, item.extension as string)}
                    </span>
                  </div>
                  <p className="truncate text-sm font-medium">{item.name as string}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isFolder ? 'Folder' : formatBytes(item.size as number)}
                    {' · '}
                    {formatDate(item.updatedAt as string)}
                  </p>
                </>
              ) : (
                <>
                  <span className="text-lg">
                    {isFolder ? '📁' : getFileIcon(item.mimeType as string, item.extension as string)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium">{item.name as string}</p>
                  </div>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {isFolder ? 'Folder' : (item.extension as string)?.toUpperCase()}
                  </span>
                  {!isFolder && (
                    <span className="text-xs text-muted-foreground">{formatBytes(item.size as number)}</span>
                  )}
                  <span className="text-xs text-muted-foreground">{formatDate(item.updatedAt as string)}</span>
                </>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="h-12 animate-pulse rounded-xl bg-muted" />}>
      <SearchContent />
    </Suspense>
  );
}
