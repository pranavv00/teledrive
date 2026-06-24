import {
  type LoginResponse,
  type FolderContents,
  type FileItem,
  type Folder,
  type Share,
  type SearchResult,
  type StorageUsage,
  type SessionInfo,
  type Device,
  type AuditLogEntry,
  type SyncChange,
  type ApiError,
  type Tag,
  type User,
  type AuthTokens,
} from './types.js';

export class TeleDriveClient {
  private baseUrl: string;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private onTokenRefresh?: (tokens: AuthTokens) => void;

  constructor(
    baseUrl: string,
    options?: {
      accessToken?: string;
      refreshToken?: string;
      onTokenRefresh?: (tokens: AuthTokens) => void;
    },
  ) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.accessToken = options?.accessToken ?? null;
    this.refreshToken = options?.refreshToken ?? null;
    this.onTokenRefresh = options?.onTokenRefresh;
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }

  clearTokens(): void {
    this.accessToken = null;
    this.refreshToken = null;
  }

  private async request<T>(
    method: string,
    path: string,
    options?: {
      body?: unknown;
      query?: Record<string, string | number | boolean | undefined>;
      headers?: Record<string, string>;
      raw?: boolean;
    },
  ): Promise<T> {
    let url = `${this.baseUrl}${path}`;

    if (options?.query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined) {
          params.set(key, String(value));
        }
      }
      const queryString = params.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    const headers: Record<string, string> = {
      ...options?.headers,
    };

    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    if (options?.body && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
      method,
      headers,
      body: options?.body
        ? options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body)
        : undefined,
      credentials: 'include',
    });

    if (response.status === 401 && this.refreshToken) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${this.accessToken}`;
        const retryResponse = await fetch(url, {
          method,
          headers,
          body: options?.body
            ? options.body instanceof FormData
              ? options.body
              : JSON.stringify(options.body)
            : undefined,
          credentials: 'include',
        });

        if (!retryResponse.ok) {
          const error = (await retryResponse.json()) as ApiError;
          throw error;
        }

        if (options?.raw) {
          return retryResponse as unknown as T;
        }
        return (await retryResponse.json()) as T;
      }
    }

    if (!response.ok) {
      const error = (await response.json()) as ApiError;
      throw error;
    }

    if (options?.raw) {
      return response as unknown as T;
    }

    return (await response.json()) as T;
  }

  private async refreshAccessToken(): Promise<boolean> {
    if (!this.refreshToken) return false;

    try {
      const response = await fetch(`${this.baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });

      if (!response.ok) return false;

      const data = (await response.json()) as { tokens: AuthTokens };
      this.accessToken = data.tokens.accessToken;
      this.refreshToken = data.tokens.refreshToken;
      this.onTokenRefresh?.(data.tokens);
      return true;
    } catch {
      return false;
    }
  }

  // --- Auth ---
  async loginWithTelegram(data: Record<string, unknown>): Promise<LoginResponse> {
    return this.request('POST', '/api/v1/auth/telegram', { body: data });
  }

  async initMtproto(phoneNumber: string): Promise<{ phoneCodeHash: string }> {
    return this.request('POST', '/api/v1/auth/mtproto/init', { body: { phoneNumber } });
  }

  async verifyMtproto(phoneNumber: string, phoneCode: string, phoneCodeHash: string): Promise<LoginResponse> {
    return this.request('POST', '/api/v1/auth/mtproto/verify', {
      body: { phoneNumber, phoneCode, phoneCodeHash },
    });
  }

  async initQrAuth(): Promise<{ token: string; expiresOn: number }> {
    return this.request('GET', '/api/v1/auth/qr/init');
  }

  async checkQrStatus(token: string): Promise<{ status: 'waiting' | 'success'; user?: User; tokens?: AuthTokens; sessionId?: string }> {
    return this.request('POST', '/api/v1/auth/qr/status', {
      body: { token },
    });
  }

  async logout(): Promise<void> {
    await this.request('POST', '/api/v1/auth/logout');
    this.clearTokens();
  }

  async logoutAll(): Promise<void> {
    await this.request('POST', '/api/v1/auth/logout-all');
    this.clearTokens();
  }

  async getSessions(): Promise<{ sessions: SessionInfo[]; currentSessionId: string }> {
    return this.request('GET', '/api/v1/auth/sessions');
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.request('DELETE', `/api/v1/auth/sessions/${sessionId}`);
  }

  // --- Files ---
  async uploadFile(
    file: File,
    options?: { folderId?: string; onProgress?: (progress: number) => void },
  ): Promise<{ file: FileItem }> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);

      const queryParams = new URLSearchParams();
      if (options?.folderId) queryParams.set('folderId', options.folderId);
      
      const queryString = queryParams.toString();
      const url = `${this.baseUrl}/api/v1/files/upload${queryString ? `?${queryString}` : ''}`;
      
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      
      if (this.accessToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${this.accessToken}`);
      }

      xhr.withCredentials = true;

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && options?.onProgress) {
          const progress = Math.round((event.loaded / event.total) * 100);
          options.onProgress(progress);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } catch (e) {
            reject(new Error('Invalid JSON response'));
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            reject(error);
          } catch (e) {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error during upload'));
      };

      xhr.send(formData);
    });
  }

  async getFile(fileId: string): Promise<{ file: FileItem; tags: Tag[] }> {
    return this.request('GET', `/api/v1/files/${fileId}`);
  }

  async downloadFile(fileId: string): Promise<Response> {
    return this.request('GET', `/api/v1/files/${fileId}/download`, { raw: true });
  }

  async updateFile(fileId: string, data: Partial<Pick<FileItem, 'name' | 'folderId' | 'isPinned' | 'isFavorite'>>): Promise<{ file: FileItem }> {
    return this.request('PATCH', `/api/v1/files/${fileId}`, { body: data });
  }

  async trashFile(fileId: string): Promise<void> {
    await this.request('DELETE', `/api/v1/files/${fileId}`);
  }

  async permanentDeleteFile(fileId: string): Promise<void> {
    await this.request('DELETE', `/api/v1/files/${fileId}/permanent`);
  }

  async restoreFile(fileId: string): Promise<{ file: FileItem }> {
    return this.request('POST', `/api/v1/files/${fileId}/restore`);
  }

  async toggleFavorite(fileId: string): Promise<{ file: FileItem }> {
    return this.request('POST', `/api/v1/files/${fileId}/favorite`);
  }

  async getRecentFiles(page = 1, limit = 20): Promise<{ files: FileItem[] }> {
    return this.request('GET', '/api/v1/files/recent', { query: { page, limit } });
  }

  async getFavoriteFiles(page = 1, limit = 50): Promise<{ files: FileItem[] }> {
    return this.request('GET', '/api/v1/files/favorites', { query: { page, limit } });
  }

  async getTrashFiles(page = 1, limit = 50): Promise<{ files: FileItem[] }> {
    return this.request('GET', '/api/v1/files/trash', { query: { page, limit } });
  }

  // --- Folders ---
  async createFolder(name: string, parentId?: string | null): Promise<{ folder: Folder }> {
    return this.request('POST', '/api/v1/folders', { body: { name, parentId } });
  }

  async getRootFolder(): Promise<FolderContents> {
    return this.request('GET', '/api/v1/folders/root');
  }

  async getFolder(folderId: string): Promise<FolderContents> {
    return this.request('GET', `/api/v1/folders/${folderId}`);
  }

  async getFolderTree(folderId: string): Promise<{ tree: unknown }> {
    return this.request('GET', `/api/v1/folders/${folderId}/tree`);
  }

  async updateFolder(folderId: string, data: Partial<Pick<Folder, 'name' | 'parentId' | 'color' | 'icon' | 'isPinned' | 'isFavorite'>>): Promise<{ folder: Folder }> {
    return this.request('PATCH', `/api/v1/folders/${folderId}`, { body: data });
  }

  async trashFolder(folderId: string): Promise<void> {
    await this.request('DELETE', `/api/v1/folders/${folderId}`);
  }

  async restoreFolder(folderId: string): Promise<void> {
    await this.request('POST', `/api/v1/folders/${folderId}/restore`);
  }

  // --- Search ---
  async search(query: string, filters?: Record<string, string | number | boolean>): Promise<{ results: SearchResult[] }> {
    return this.request('GET', '/api/v1/search', { query: { q: query, ...filters } });
  }

  // --- Shares ---
  async createShare(data: { fileId?: string; folderId?: string; isPublic?: boolean; password?: string; expiresAt?: string; maxDownloads?: number }): Promise<{ share: Share }> {
    return this.request('POST', '/api/v1/shares', { body: data });
  }

  async getShare(token: string, password?: string): Promise<{ share: unknown; item: unknown }> {
    return this.request('GET', `/api/v1/shares/${token}`, { query: password ? { password } : undefined });
  }

  async getMyShares(): Promise<{ shares: Share[] }> {
    return this.request('GET', '/api/v1/shares/my');
  }

  async updateShare(shareId: string, data: Partial<Share>): Promise<{ share: Share }> {
    return this.request('PATCH', `/api/v1/shares/${shareId}`, { body: data });
  }

  async revokeShare(shareId: string): Promise<void> {
    await this.request('DELETE', `/api/v1/shares/${shareId}`);
  }

  // --- Users ---
  async getMe(): Promise<{ user: User }> {
    return this.request('GET', '/api/v1/users/me');
  }

  async updateMe(data: Partial<User>): Promise<{ user: User }> {
    return this.request('PATCH', '/api/v1/users/me', { body: data });
  }

  async getStorageUsage(): Promise<StorageUsage> {
    return this.request('GET', '/api/v1/users/me/storage');
  }

  async getDevices(): Promise<{ devices: Device[] }> {
    return this.request('GET', '/api/v1/users/me/devices');
  }

  async removeDevice(deviceId: string): Promise<void> {
    await this.request('DELETE', `/api/v1/users/me/devices/${deviceId}`);
  }

  async getAuditLog(page = 1, limit = 50): Promise<{ auditLogs: AuditLogEntry[] }> {
    return this.request('GET', '/api/v1/users/me/audit-log', { query: { page, limit } });
  }

  // --- Sync ---
  async getSyncChanges(cursor?: string): Promise<{ changes: SyncChange[]; cursor: string; hasMore: boolean }> {
    return this.request('GET', '/api/v1/sync/changes', { query: cursor ? { cursor } : undefined });
  }

  async ackSyncChanges(ids: string[]): Promise<void> {
    await this.request('POST', '/api/v1/sync/ack', { body: { ids } });
  }
}
