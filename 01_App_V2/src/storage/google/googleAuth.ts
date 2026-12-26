import type { AuthAdapter, UserProfile } from '../../types/contracts';
import { getGoogleWorkspaceConfig } from './googleConfig';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            login_hint?: string;
            scope: string;
            error_callback: (error: { type: string }) => void;
            callback: (resp: TokenResponse) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          revoke: (token: string, cb?: () => void) => void;
        };
      };
    };
  }
}

export class GoogleAuthAdapter implements AuthAdapter {
  private accessToken: string | null = null;
  private expiresAt = 0;
  private currentUser: UserProfile | null = null;

  getAccessToken(): string | null {
    if (!this.accessToken || Date.now() >= this.expiresAt) return null;
    return this.accessToken;
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    if (!this.getAccessToken()) return null;
    return this.currentUser;
  }

  async signInWithGoogle(loginHint?: string): Promise<UserProfile> {
    const cfg = getGoogleWorkspaceConfig();
    if (!cfg.clientId) {
      throw new Error('ยังไม่ได้ตั้งค่า VITE_GOOGLE_CLIENT_ID');
    }

    const tokenClient = window.google?.accounts?.oauth2;
    if (!tokenClient) {
      throw new Error('ยังไม่ได้โหลด Google Identity Services script (accounts.google.com/gsi/client)');
    }

    const tokenResp = await new Promise<TokenResponse>((resolve, reject) => {
      const client = tokenClient.initTokenClient({
        client_id: cfg.clientId,
        login_hint: loginHint,
        scope: cfg.scopes.join(' '),
        error_callback: (error) => reject(new Error(error.type)),
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error ?? 'Google OAuth failed'));
            return;
          }
          resolve(resp);
        },
      });
      client.requestAccessToken({ prompt: loginHint ? '' : 'select_account' });
    });

    const expiresAt = Date.now() + Number(tokenResp.expires_in ?? 3600) * 1000 - 30_000;

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenResp.access_token}` },
    });
    if (!userRes.ok) {
      throw new Error('ดึงข้อมูลผู้ใช้ Google ไม่สำเร็จ');
    }
    const profile = (await userRes.json()) as {
      sub: string;
      email: string;
      name?: string;
      picture?: string;
    };

    this.accessToken = tokenResp.access_token!;
    this.expiresAt = expiresAt;
    this.currentUser = {
      id: profile.sub,
      email: profile.email,
      name: profile.name ?? profile.email,
      avatarUrl: profile.picture,
    };
    return this.currentUser;
  }

  async signOut(): Promise<void> {
    const token = this.accessToken;
    this.accessToken = null;
    this.expiresAt = 0;
    this.currentUser = null;
    if (token && window.google?.accounts?.oauth2?.revoke) {
      await new Promise<void>((resolve) => {
        window.google!.accounts!.oauth2!.revoke(token, () => resolve());
      });
    }
  }
}
