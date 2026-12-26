export interface GoogleWorkspaceConfig {
  clientId: string;
  appsScriptUrl: string;
  scopes: string[];
  isConfigured: boolean;
}

export function getGoogleWorkspaceConfig(): GoogleWorkspaceConfig {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
  const deployment = 'AKfycbwAeqmDSyzxbmEZklykUEg8WcXwRUu7MWwc-xdToJaFCCZcd7oUvlCXNbdYslZsdXsbsw';
  const appsScriptUrl = 'https://script.googleapis.com/v1/scripts/' + deployment + ':run';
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
