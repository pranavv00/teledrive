export interface User {
  id: string;
  telegramId: number;
  firstName: string;
  lastName: string | null;
  username: string | null;
  avatarUrl: string | null;
  isPremium: boolean;
  storageUsed: number;
  encryptionEnabled: boolean;
  createdAt: string;
  lastActiveAt: string;
}

export interface FileItem {
  id: string;
  userId: string;
  folderId: string | null;
  name: string;
  extension: string | null;
  mimeType: string;
  size: number;
  isChunked: boolean;
  chunkCount: number;
  checksum: string | null;
  isEncrypted: boolean;
  isPinned: boolean;
  isFavorite: boolean;
  isTrash: boolean;
  trashedAt: string | null;
  version: number;
  uploadStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface Folder {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  path: string;
  depth: number;
  color: string | null;
  icon: string | null;
  isPinned: boolean;
  isFavorite: boolean;
  isTrash: boolean;
  trashedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface FolderContents {
  folder?: Folder;
  folders: Folder[];
  files: FileItem[];
  breadcrumb: BreadcrumbItem[];
  path?: string;
}

export interface BreadcrumbItem {
  id: string | null;
  name: string;
  path: string;
}

export interface Share {
  id: string;
  fileId: string | null;
  folderId: string | null;
  ownerId: string;
  shareToken: string;
  permission: 'viewer' | 'editor' | 'owner';
  isPublic: boolean;
  expiresAt: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  isActive: boolean;
  createdAt: string;
  shareUrl?: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface LoginResponse {
  user: User;
  tokens: AuthTokens;
  sessionId: string;
}

export interface SessionInfo {
  id: string;
  deviceName: string | null;
  platform: string | null;
  ipAddress: string | null;
  isTrusted: boolean;
  lastUsedAt: string;
  createdAt: string;
}

export interface StorageUsage {
  used: number;
  limit: number;
  totalFiles: number;
  totalSize: number;
  byExtension: {
    extension: string;
    count: number;
    totalSize: number;
  }[];
}

export interface SearchResult {
  type: 'file' | 'folder';
  item: FileItem | Folder;
}

export interface UploadProgress {
  fileId: string;
  fileName: string;
  bytesUploaded: number;
  totalBytes: number;
  percentage: number;
  status: 'pending' | 'uploading' | 'completed' | 'failed' | 'paused';
}

export interface Device {
  id: string;
  deviceId: string;
  name: string;
  platform: string;
  syncFolderPath: string | null;
  isActive: boolean;
  lastSyncAt: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface SyncChange {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  payload: Record<string, unknown> | null;
  status: string;
  createdAt: string;
}

export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
}

export interface PaginatedResponse<T> {
  page: number;
  limit: number;
  totalResults?: number;
  hasMore?: boolean;
  data: T[];
}
