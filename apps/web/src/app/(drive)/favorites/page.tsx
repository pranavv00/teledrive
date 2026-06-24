'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Star } from 'lucide-react';

import { cn, formatBytes, formatDate, getFileIcon } from '@/lib/utils';
import { getApiClient } from '@/stores/auth-store';
import { useFileStore } from '@/stores/file-store';

export default function FavoritesPage() {
  const client = getApiClient();
  const { viewMode } = useFileStore();

  const { data, isLoading } = useQuery({
    queryKey: ['files', 'favorites'],
    queryFn: () => client.getFavoriteFiles(1, 50),
  });

  const files = data?.files ?? [];

  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <Star className="h-5 w-5 text-yellow-500" />
        <h1 className="text-xl font-semibold">Favorites</h1>
      </div>

      {isLoading && (
        <div className="file-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      )}

      {!isLoading && files.length === 0 && (
        <div className="flex flex-col items-center py-32 text-center">
          <Star className="mb-4 h-16 w-16 text-muted-foreground/30" />
          <h2 className="text-xl font-semibold">No favorites yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Star files to access them quickly from here.</p>
        </div>
      )}

      <div className={cn(viewMode === 'grid' ? 'file-grid' : 'space-y-1')}>
        {files.map((file, i) => (
          <motion.div
            key={file.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.02 }}
            className={cn(
              'group cursor-pointer rounded-xl border border-border/50 p-4 transition-all hover:border-border hover:bg-accent/50',
            )}
          >
            <div className="mb-3 flex h-20 items-center justify-center rounded-lg bg-muted/50">
              <span className="text-3xl">{getFileIcon(file.mimeType, file.extension)}</span>
            </div>
            <div className="flex items-center gap-1">
              <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />
              <p className="truncate text-sm font-medium">{file.name}</p>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatBytes(file.size)} · {formatDate(file.updatedAt)}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
