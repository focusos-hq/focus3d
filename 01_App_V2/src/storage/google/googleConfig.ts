export interface GoogleWorkspaceConfig {
  clientId: string;
  appsScriptUrl: string;
  scopes: string[];
  isConfigured: boolean;
}

export function getGoogleWorkspaceConfig(): GoogleWorkspaceConfig {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
  const appsScriptUrl =
    (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined)?.trim() ?? '';
  return {
    clientId,
    appsScriptUrl,
    scopes: [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/drive.file',
    ],
    isConfigured: Boolean(clientId && appsScriptUrl),
  };
}
