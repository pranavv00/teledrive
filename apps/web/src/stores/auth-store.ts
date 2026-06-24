import { TeleDriveClient, type User, type AuthTokens } from '@teledrive/sdk';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  sessionId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  setAuth: (user: User, tokens: AuthTokens, sessionId: string) => void;
  updateTokens: (tokens: AuthTokens) => void;
  logout: () => void;
  setLoading: (loading: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      sessionId: null,
      isAuthenticated: false,
      isLoading: true,

      setAuth: (user, tokens, sessionId) =>
        set({
          user,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          sessionId,
          isAuthenticated: true,
          isLoading: false,
        }),

      updateTokens: (tokens) =>
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        }),

      logout: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          sessionId: null,
          isAuthenticated: false,
          isLoading: false,
        }),

      setLoading: (loading) => set({ isLoading: loading }),
    }),
    {
      name: 'teledrive-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        sessionId: state.sessionId,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);

// API Client singleton
let clientInstance: TeleDriveClient | null = null;

export function getApiClient(): TeleDriveClient {
  if (!clientInstance) {
    const state = useAuthStore.getState();
    clientInstance = new TeleDriveClient(
      process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
      {
        accessToken: state.accessToken ?? undefined,
        refreshToken: state.refreshToken ?? undefined,
        onTokenRefresh: (tokens) => {
          useAuthStore.getState().updateTokens(tokens);
        },
      },
    );
  }

  // Sync tokens
  const state = useAuthStore.getState();
  if (state.accessToken) {
    clientInstance.setTokens(state.accessToken, state.refreshToken ?? '');
  }

  return clientInstance;
}
