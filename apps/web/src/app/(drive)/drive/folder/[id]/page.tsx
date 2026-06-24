'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { FolderOpen, ChevronRight, Edit2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { use, useState, useEffect } from 'react';

import { cn, formatBytes, formatDate, getFileIcon } from '@/lib/utils';
import { getApiClient } from '@/stores/auth-store';
import { useFileStore } from '@/stores/file-store';
import type { FolderContents, FileItem } from '@teledrive/sdk';
import { FilePreviewModal } from '@/components/FilePreviewModal';
import { useQueryClient } from '@tanstack/react-query';

export default function FolderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const client = getApiClient();
  const queryClient = useQueryClient();
  const { viewMode, selectedIds, selectItem, clearSelection, setCurrentFolder } = useFileStore();
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);

  const { data, isLoading } = useQuery<FolderContents>({
    queryKey: ['folder', id],
    queryFn: () => client.getFolder(id),
  });

  useEffect(() => {
    if (data) {
      setCurrentFolder(id, data.breadcrumb);
    }
  }, [data, id, setCurrentFolder]);

  const handleRenameFile = async (file: FileItem) => {
    const newName = window.prompt('Enter new name:', file.name);
    if (newName && newName !== file.name) {
      try {
        await client.updateFile(file.id, { name: newName });
        queryClient.invalidateQueries({ queryKey: ['folder'] });
      } catch (err) {
        window.alert('Failed to rename file');
      }
    }
  };

  const handleDeleteFile = async (file: FileItem) => {
    if (window.confirm(`Permanently delete ${file.name} from TeleDrive and Telegram?`)) {
      try {
        await client.permanentDeleteFile(file.id);
        queryClient.invalidateQueries({ queryKey: ['folder'] });
      } catch (err) {
        window.alert('Failed to delete file');
      }
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="file-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  const folders = data?.folders ?? [];
  const files = data?.files ?? [];
  const breadcrumb = data?.breadcrumb ?? [];

  return (
    <div onClick={() => clearSelection()}>
      {/* Breadcrumb */}
      <div className="mb-6 flex items-center gap-1 text-sm">
        {breadcrumb.map((crumb, i) => (
          <span key={crumb.id ?? 'root'} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
            {crumb.id ? (
              <Link
                href={`/drive/folder/${crumb.id}`}
                className={cn(
                  'hover:text-primary transition-colors',
                  i === breadcrumb.length - 1 ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                {crumb.name}
              </Link>
            ) : (
              <Link href="/drive" className="text-muted-foreground hover:text-primary transition-colors">
                {crumb.name}
              </Link>
            )}
          </span>
        ))}
      </div>

      {/* Folders */}
      {folders.length > 0 && (
        <div className="mb-8">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Folders</h3>
          <div className={cn(viewMode === 'grid' ? 'file-grid' : 'space-y-1')}>
            {folders.map((f, i) => (
              <motion.div
                key={f.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
              >
                <Link
                  href={`/drive/folder/${f.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    'group flex items-center gap-3 rounded-xl border border-border/50 transition-all hover:border-border hover:bg-accent/50',
                    viewMode === 'grid' ? 'flex-col p-4' : 'px-4 py-2.5',
                  )}
                >
                  <div className={cn('flex items-center justify-center rounded-lg bg-blue-500/10', viewMode === 'grid' ? 'h-12 w-12' : 'h-8 w-8')}>
                    <FolderOpen className={cn('text-blue-500', viewMode === 'grid' ? 'h-6 w-6' : 'h-4 w-4')} />
                  </div>
                  <p className="text-sm font-medium truncate">{f.name}</p>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Files */}
      {files.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Files</h3>
          <div className={cn(viewMode === 'grid' ? 'file-grid' : 'space-y-1')}>
            {files.map((file, i) => (
              <motion.div
                key={file.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.02 }}
                onClick={(e) => { e.stopPropagation(); selectItem(file.id, e.metaKey || e.ctrlKey); }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setPreviewFile(file);
                }}
                className={cn(
                  'group cursor-pointer rounded-xl border border-border/50 transition-all hover:border-border hover:bg-accent/50',
                  viewMode === 'grid' ? 'p-4' : 'flex items-center gap-3 px-4 py-2.5',
                  selectedIds.has(file.id) && 'border-primary bg-primary/5',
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
                    <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <button 
                        className="rounded p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground"
                        onClick={(e) => { e.stopPropagation(); handleRenameFile(file); }}
                        title="Rename"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button 
                        className="rounded p-1.5 hover:bg-muted text-muted-foreground hover:text-destructive"
                        onClick={(e) => { e.stopPropagation(); handleDeleteFile(file); }}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                )}
                {viewMode === 'grid' && (
                  <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 bg-background/80 backdrop-blur p-1 rounded-lg border border-border/50">
                    <button 
                      className="rounded p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground"
                      onClick={(e) => { e.stopPropagation(); handleRenameFile(file); }}
                      title="Rename"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button 
                      className="rounded p-1.5 hover:bg-muted text-muted-foreground hover:text-destructive"
                      onClick={(e) => { e.stopPropagation(); handleDeleteFile(file); }}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {folders.length === 0 && files.length === 0 && (
        <div className="flex flex-col items-center justify-center py-32 text-center">
          <FolderOpen className="mb-4 h-16 w-16 text-muted-foreground/30" />
          <h2 className="text-xl font-semibold">This folder is empty</h2>
          <p className="mt-2 text-sm text-muted-foreground">Drop files here to upload them to this folder.</p>
        </div>
      )}

      <FilePreviewModal
        isOpen={!!previewFile}
        onClose={() => setPreviewFile(null)}
        file={previewFile}
      />
    </div>
  );
}
