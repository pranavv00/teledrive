import { create } from 'zustand';


interface UploadItem {
  id: string;
  file: File;
  folderId: string | null;
  progress: number;
  status: 'pending' | 'uploading' | 'completed' | 'failed' | 'paused';
  error?: string;
  startedAt?: number;
  completedAt?: number;
}

interface UploadState {
  queue: UploadItem[];
  isUploading: boolean;
  isPanelOpen: boolean;

  addToQueue: (files: File[], folderId: string | null) => void;
  updateProgress: (id: string, progress: number) => void;
  setStatus: (id: string, status: UploadItem['status'], error?: string) => void;
  removeFromQueue: (id: string) => void;
  clearCompleted: () => void;
  setUploading: (uploading: boolean) => void;
  togglePanel: () => void;
  pauseUpload: (id: string) => void;
  resumeUpload: (id: string) => void;
  cancelUpload: (id: string) => void;
}

let uploadIdCounter = 0;

export const useUploadStore = create<UploadState>()((set) => ({
  queue: [],
  isUploading: false,
  isPanelOpen: false,

  addToQueue: (files, folderId) => {
    const newItems: UploadItem[] = files.map((file) => ({
      id: `upload-${++uploadIdCounter}-${Date.now()}`,
      file,
      folderId,
      progress: 0,
      status: 'pending' as const,
    }));
    set((state) => ({
      queue: [...state.queue, ...newItems],
      isPanelOpen: true,
    }));
  },

  updateProgress: (id, progress) =>
    set((state) => ({
      queue: state.queue.map((item) =>
        item.id === id ? { ...item, progress: Math.min(progress, 100) } : item,
      ),
    })),

  setStatus: (id, status, error) =>
    set((state) => ({
      queue: state.queue.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              error,
              startedAt: status === 'uploading' ? Date.now() : item.startedAt,
              completedAt: status === 'completed' ? Date.now() : item.completedAt,
            }
          : item,
      ),
    })),

  removeFromQueue: (id) =>
    set((state) => ({
      queue: state.queue.filter((item) => item.id !== id),
    })),

  clearCompleted: () =>
    set((state) => ({
      queue: state.queue.filter((item) => item.status !== 'completed'),
    })),

  setUploading: (uploading) => set({ isUploading: uploading }),

  togglePanel: () => set((state) => ({ isPanelOpen: !state.isPanelOpen })),

  pauseUpload: (id) =>
    set((state) => ({
      queue: state.queue.map((item) =>
        item.id === id && item.status === 'uploading' ? { ...item, status: 'paused' as const } : item,
      ),
    })),

  resumeUpload: (id) =>
    set((state) => ({
      queue: state.queue.map((item) =>
        item.id === id && item.status === 'paused' ? { ...item, status: 'pending' as const } : item,
      ),
    })),

  cancelUpload: (id) =>
    set((state) => ({
      queue: state.queue.filter((item) => item.id !== id),
    })),
}));
