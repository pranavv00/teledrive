'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { FolderOpen, MoreHorizontal, Star, Edit2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect } from 'react';

import { cn, formatBytes, formatDate, getFileIcon } from '@/lib/utils';
import { getApiClient } from '@/stores/auth-store';
import { useFileStore } from '@/stores/file-store';
import type { FolderContents, FileItem } from '@teledrive/sdk';
import { FilePreviewModal } from '@/components/FilePreviewModal';
import { useQueryClient } from '@tanstack/react-query';

export default function DrivePage() {
  const client = getApiClient();
  const queryClient = useQueryClient();
  const { viewMode, selectedIds, selectItem, clearSelection, setCurrentFolder } = useFileStore();
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);

  useEffect(() => {
    setCurrentFolder(null, [{ id: null, name: 'My Drive', path: '/' }]);
  }, [setCurrentFolder]);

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

  const { data, isLoading } = useQuery<FolderContents>({
    queryKey: ['folder', 'root'],
    queryFn: () => client.getRootFolder(),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="file-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  const folders = data?.folders ?? [];
  const files = data?.files ?? [];

  return (
    <div onClick={() => clearSelection()}>
      {/* Breadcrumb */}
      <div className="mb-6 flex items-center gap-1 text-sm">
        <span className="font-semibold text-foreground">My Drive</span>
      </div>

      {/* Empty state */}
      {folders.length === 0 && files.length === 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-32 text-center"
        >
          <div className="mb-4 rounded-2xl bg-muted/50 p-6">
            <FolderOpen className="h-16 w-16 text-muted-foreground/50" />
          </div>
          <h2 className="text-xl font-semibold">Your drive is empty</h2>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Drag and drop files here, or click the "New Upload" button to get started.
          </p>
        </motion.div>
      )}

      {/* Folders Section */}
      {folders.length > 0 && (
        <div className="mb-8">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Folders
          </h3>
          <div className={cn(viewMode === 'grid' ? 'file-grid' : 'space-y-1')}>
            {folders.map((folder, index) => (
              <motion.div
                key={folder.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
              >
                <Link
                  href={`/drive/folder/${folder.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    'group flex items-center gap-3 rounded-xl border border-border/50 transition-all hover:border-border hover:bg-accent/50 hover:shadow-sm',
                    viewMode === 'grid' ? 'flex-col p-4' : 'px-4 py-2.5',
                    selectedIds.has(folder.id) && 'border-primary bg-primary/5',
                  )}
                >
                  <div className={cn(
                    'flex items-center justify-center rounded-lg',
                    viewMode === 'grid' ? 'h-12 w-12 bg-blue-500/10' : 'h-8 w-8 bg-blue-500/10',
                  )}>
                    <FolderOpen className={cn(
                      'text-blue-500',
                      viewMode === 'grid' ? 'h-6 w-6' : 'h-4 w-4',
                    )} />
                  </div>
                  <div className={cn(
                    viewMode === 'grid' ? 'text-center' : 'flex-1',
                  )}>
                    <p className="text-sm font-medium truncate">{folder.name}</p>
                    {viewMode === 'list' && (
                      <p className="text-xs text-muted-foreground">{formatDate(folder.updatedAt)}</p>
                    )}
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Files Section */}
      {files.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Files
          </h3>
          <div className={cn(viewMode === 'grid' ? 'file-grid' : 'space-y-1')}>
            {files.map((file, index) => (
              <motion.div
                key={file.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.02 }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectItem(file.id, e.metaKey || e.ctrlKey);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setPreviewFile(file);
                }}
                className={cn(
                  'group cursor-pointer rounded-xl border border-border/50 transition-all hover:border-border hover:bg-accent/50 hover:shadow-sm',
                  viewMode === 'grid' ? 'p-4' : 'flex items-center gap-3 px-4 py-2.5',
                  selectedIds.has(file.id) && 'border-primary bg-primary/5 ring-1 ring-primary/20',
                )}
              >
                {viewMode === 'grid' ? (
                  <>
                    <div className="mb-3 flex h-20 items-center justify-center rounded-lg bg-muted/50">
                      <span className="text-3xl">{getFileIcon(file.mimeType, file.extension)}</span>
                    </div>
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatBytes(file.size)}</span>
                      <span>·</span>
                      <span>{formatDate(file.updatedAt)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="text-lg">{getFileIcon(file.mimeType, file.extension)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium">{file.name}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(file.updatedAt)}</span>
                    <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      {file.isFavorite && <Star className="h-3.5 w-3.5 fill-yellow-500 text-yellow-500" />}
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

      <FilePreviewModal
        isOpen={!!previewFile}
        onClose={() => setPreviewFile(null)}
        file={previewFile}
      />
    </div>
  );
}
