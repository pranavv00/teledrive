'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, File as FileIcon } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { env } from '@/config/env';

interface FilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  file: {
    id: string;
    name: string;
    mimeType: string;
  } | null;
}

export function FilePreviewModal({ isOpen, onClose, file }: FilePreviewModalProps) {
  const token = useAuthStore((state) => state.accessToken);

  if (!isOpen || !file) return null;

  // Build the download/stream URL.
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const streamUrl = `${baseUrl}/api/v1/files/${file.id}/download${token ? `?token=${token}` : ''}`;

  const isVideo = file.mimeType.startsWith('video/');
  const isAudio = file.mimeType.startsWith('audio/');
  const isImage = file.mimeType.startsWith('image/');
  const isPdf = file.mimeType === 'application/pdf';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-8"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="relative w-full h-full max-w-6xl max-h-full flex flex-col bg-background/95 border border-white/10 rounded-2xl overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-white/10 bg-background/50">
            <h2 className="text-lg font-semibold truncate pr-4">{file.name}</h2>
            <div className="flex items-center gap-2">
              <a
                href={streamUrl}
                download={file.name}
                className="p-2 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground"
                title="Download File"
              >
                <Download size={20} />
              </a>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-hidden flex items-center justify-center p-4">
            {isVideo ? (
              <video
                src={streamUrl}
                controls
                autoPlay
                className="max-w-full max-h-full rounded-lg shadow-lg"
              />
            ) : isAudio ? (
              <div className="w-full max-w-md p-8 bg-card rounded-xl border border-white/5 shadow-xl flex flex-col items-center gap-6">
                <div className="w-24 h-24 rounded-full bg-primary/20 flex items-center justify-center">
                  <FileIcon size={48} className="text-primary" />
                </div>
                <audio
                  src={streamUrl}
                  controls
                  autoPlay
                  className="w-full"
                />
              </div>
            ) : isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={streamUrl}
                alt={file.name}
                className="max-w-full max-h-full object-contain rounded-lg"
              />
            ) : isPdf ? (
              <iframe
                src={`${streamUrl}#toolbar=0`}
                className="w-full h-full rounded-lg bg-white"
                title={file.name}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-muted-foreground gap-4">
                <FileIcon size={64} className="opacity-50" />
                <p>No preview available for this file type.</p>
                <a
                  href={`${streamUrl}${streamUrl.includes('?') ? '&' : '?'}download=1`}
                  download={file.name}
                  className="px-6 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors"
                >
                  Download File
                </a>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
