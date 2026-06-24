'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronDown, ChevronUp, File, CheckCircle2, AlertCircle, Play, Pause, Trash2 } from 'lucide-react';
import { useUploadStore } from '@/stores/upload-store';
import { getApiClient } from '@/stores/auth-store';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export function UploadQueue() {
  const {
    queue,
    isPanelOpen,
    togglePanel,
    updateProgress,
    setStatus,
    removeFromQueue,
    clearCompleted,
    isUploading,
    setUploading,
  } = useUploadStore();
  
  const queryClient = useQueryClient();

  // Process queue
  useEffect(() => {
    const processQueue = async () => {
      if (isUploading) return;
      
      const pendingItem = queue.find((item) => item.status === 'pending');
      if (!pendingItem) return;

      setUploading(true);
      setStatus(pendingItem.id, 'uploading');

      try {
        const client = getApiClient();
        await client.uploadFile(pendingItem.file, {
          folderId: pendingItem.folderId ?? undefined,
          onProgress: (progress) => {
            updateProgress(pendingItem.id, progress);
          }
        });

        setStatus(pendingItem.id, 'completed');
        queryClient.invalidateQueries({ queryKey: ['files'] });
        queryClient.invalidateQueries({ queryKey: ['folder'] });
      } catch (err: any) {
        setStatus(pendingItem.id, 'failed', err.message ?? 'Upload failed');
        toast.error(`Failed to upload ${pendingItem.file.name}`);
      } finally {
        setUploading(false);
      }
    };

    processQueue();
  }, [queue, isUploading, setUploading, setStatus, updateProgress, queryClient]);

  if (queue.length === 0) return null;

  const totalCompleted = queue.filter(q => q.status === 'completed').length;
  const isAllDone = totalCompleted === queue.length;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        className="fixed bottom-6 right-6 w-96 bg-background/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col z-50"
      >
        {/* Header */}
        <div 
          className="bg-card p-4 flex items-center justify-between cursor-pointer border-b border-white/5"
          onClick={togglePanel}
        >
          <h3 className="font-semibold text-sm">
            {isAllDone ? `${totalCompleted} uploads complete` : `Uploading ${queue.length - totalCompleted} items`}
          </h3>
          <div className="flex items-center gap-2 text-muted-foreground">
            {isPanelOpen ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            <button 
              onClick={(e) => {
                e.stopPropagation();
                if (isAllDone) clearCompleted();
              }}
              className="hover:text-foreground transition-colors p-1"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* List */}
        <AnimatePresence>
          {isPanelOpen && (
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: 'auto' }}
              exit={{ height: 0 }}
              className="max-h-80 overflow-y-auto"
            >
              <div className="flex flex-col">
                {queue.map((item) => (
                  <div key={item.id} className="p-4 border-b border-white/5 flex items-center gap-4 hover:bg-white/5 transition-colors group">
                    <div className="p-2 bg-white/10 rounded-xl">
                      <File size={20} className="text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate mb-1">{item.file.name}</p>
                      
                      {item.status === 'uploading' && (
                        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                      
                      {item.status === 'pending' && <p className="text-xs text-muted-foreground">Waiting...</p>}
                      {item.status === 'completed' && <p className="text-xs text-emerald-500 flex items-center gap-1"><CheckCircle2 size={12}/> Done</p>}
                      {item.status === 'failed' && <p className="text-xs text-red-500 flex items-center gap-1"><AlertCircle size={12}/> {item.error}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AnimatePresence>
  );
}
