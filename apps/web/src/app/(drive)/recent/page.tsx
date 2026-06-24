'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Clock } from 'lucide-react';

import { cn, formatBytes, formatDate, getFileIcon } from '@/lib/utils';
import { getApiClient } from '@/stores/auth-store';
import { useFileStore } from '@/stores/file-store';

export default function RecentPage() {
  const client = getApiClient();
  const { viewMode } = useFileStore();

  const { data, isLoading } = useQuery({
    queryKey: ['files', 'recent'],
    queryFn: () => client.getRecentFiles(1, 50),
  });

  const files = data?.files ?? [];

  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <Clock className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Recent</h1>
      </div>

      {isLoading && (
        <div className="file-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      )}

      {!isLoading && files.length === 0 && (
        <div className="flex flex-col items-center py-32 text-center">
          <Clock className="mb-4 h-16 w-16 text-muted-foreground/30" />
          <h2 className="text-xl font-semibold">No recent files</h2>
          <p className="mt-2 text-sm text-muted-foreground">Files you open will appear here.</p>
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
              'group cursor-pointer rounded-xl border border-border/50 transition-all hover:border-border hover:bg-accent/50',
              viewMode === 'grid' ? 'p-4' : 'flex items-center gap-3 px-4 py-2.5',
            )}
          >
            {viewMode === 'grid' ? (
              <>
                <div className="mb-3 flex h-20 items-center justify-center rounded-lg bg-muted/50">
                  <span className="text-3xl">{getFileIcon(file.mimeType, file.extension)}</span>
                </div>
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatBytes(file.size)} · {formatDate(file.updatedAt)}
                </p>
              </>
            ) : (
              <>
                <span className="text-lg">{getFileIcon(file.mimeType, file.extension)}</span>
                <p className="flex-1 truncate text-sm font-medium">{file.name}</p>
                <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
                <span className="text-xs text-muted-foreground">{formatDate(file.updatedAt)}</span>
              </>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
