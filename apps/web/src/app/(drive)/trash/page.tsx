'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Trash2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { formatBytes, formatDate, getFileIcon } from '@/lib/utils';
import { getApiClient } from '@/stores/auth-store';

export default function TrashPage() {
  const client = getApiClient();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['files', 'trash'],
    queryFn: () => client.getTrashFiles(1, 50),
  });

  const restoreMutation = useMutation({
    mutationFn: (fileId: string) => client.restoreFile(fileId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['files', 'trash'] });
      toast.success('File restored');
    },
  });

  const files = data?.files ?? [];

  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <Trash2 className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-xl font-semibold">Trash</h1>
        {files.length > 0 && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {files.length} items
          </span>
        )}
      </div>

      {isLoading && (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      )}

      {!isLoading && files.length === 0 && (
        <div className="flex flex-col items-center py-32 text-center">
          <Trash2 className="mb-4 h-16 w-16 text-muted-foreground/30" />
          <h2 className="text-xl font-semibold">Trash is empty</h2>
          <p className="mt-2 text-sm text-muted-foreground">Items you delete will appear here.</p>
        </div>
      )}

      <div className="space-y-1">
        {files.map((file, i) => (
          <motion.div
            key={file.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.02 }}
            className="group flex items-center gap-3 rounded-xl border border-border/50 px-4 py-2.5 transition-all hover:border-border hover:bg-accent/50"
          >
            <span className="text-lg opacity-50">{getFileIcon(file.mimeType, file.extension)}</span>
            <p className="flex-1 truncate text-sm font-medium text-muted-foreground">{file.name}</p>
            <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
            <span className="text-xs text-muted-foreground">
              Deleted {file.trashedAt ? formatDate(file.trashedAt) : ''}
            </span>
            <button
              onClick={() => restoreMutation.mutate(file.id)}
              className="rounded-lg p-1.5 text-muted-foreground opacity-0 transition-all hover:bg-accent hover:text-foreground group-hover:opacity-100"
              title="Restore"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
