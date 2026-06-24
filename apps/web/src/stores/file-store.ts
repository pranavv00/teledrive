import { create } from 'zustand';


type ViewMode = 'grid' | 'list';
type SortBy = 'name' | 'size' | 'createdAt' | 'updatedAt';
type SortDir = 'asc' | 'desc';

interface FileState {
  // Current location
  currentFolderId: string | null;
  breadcrumb: { id: string | null; name: string; path: string }[];

  // Selection
  selectedIds: Set<string>;
  lastSelectedId: string | null;

  // Clipboard
  clipboardItems: { ids: string[]; type: 'file' | 'folder'; operation: 'copy' | 'cut' }[];

  // View
  viewMode: ViewMode;
  sortBy: SortBy;
  sortDir: SortDir;

  // Actions
  setCurrentFolder: (folderId: string | null, breadcrumb: { id: string | null; name: string; path: string }[]) => void;
  selectItem: (id: string, multiSelect?: boolean) => void;
  selectAll: (ids: string[]) => void;
  clearSelection: () => void;
  setViewMode: (mode: ViewMode) => void;
  setSortBy: (sort: SortBy) => void;
  setSortDir: (dir: SortDir) => void;
  copyToClipboard: (ids: string[], type: 'file' | 'folder') => void;
  cutToClipboard: (ids: string[], type: 'file' | 'folder') => void;
  clearClipboard: () => void;
}

export const useFileStore = create<FileState>()((set) => ({
  currentFolderId: null,
  breadcrumb: [{ id: null, name: 'My Drive', path: '/' }],
  selectedIds: new Set(),
  lastSelectedId: null,
  clipboardItems: [],
  viewMode: 'grid',
  sortBy: 'name',
  sortDir: 'asc',

  setCurrentFolder: (folderId, breadcrumb) =>
    set({ currentFolderId: folderId, breadcrumb, selectedIds: new Set(), lastSelectedId: null }),

  selectItem: (id, multiSelect = false) =>
    set((state) => {
      const newSelected = new Set(multiSelect ? state.selectedIds : []);
      if (newSelected.has(id)) {
        newSelected.delete(id);
      } else {
        newSelected.add(id);
      }
      return { selectedIds: newSelected, lastSelectedId: id };
    }),

  selectAll: (ids) => set({ selectedIds: new Set(ids) }),

  clearSelection: () => set({ selectedIds: new Set(), lastSelectedId: null }),

  setViewMode: (mode) => set({ viewMode: mode }),

  setSortBy: (sort) => set({ sortBy: sort }),

  setSortDir: (dir) => set({ sortDir: dir }),

  copyToClipboard: (ids, type) =>
    set({ clipboardItems: [{ ids, type, operation: 'copy' }] }),

  cutToClipboard: (ids, type) =>
    set({ clipboardItems: [{ ids, type, operation: 'cut' }] }),

  clearClipboard: () => set({ clipboardItems: [] }),
}));
