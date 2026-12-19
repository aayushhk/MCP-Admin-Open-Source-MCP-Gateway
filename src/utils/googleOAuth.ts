/**
 * Direct Google OAuth 2.0 browser helper for connecting Google Workspace tools
 * (Gmail, Drive, Sheets, Calendar, Docs, Contacts, Tasks) using self-hosted
 * GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET credentials configured in the server
 * environment or Vault—with zero Firebase SDK dependency.
 */

let cachedAccessToken: string | null = null;
let cachedDirectUser: any = null;

try {
  cachedAccessToken = sessionStorage.getItem('google_oauth_access_token');
  const savedUser = sessionStorage.getItem('direct_google_user');
  if (savedUser) {
    cachedDirectUser = JSON.parse(savedUser);
  }
} catch (_) {}

const authListeners: Array<(user: any, token: string) => void> = [];

const notifyAuthListeners = (user: any, token: string) => {
  authListeners.forEach((listener) => {
    try {
      listener(user, token);
    } catch (e) {
      console.error('Error in Google OAuth listener:', e);
    }
  });
};

export const getCurrentGoogleUser = (): any | null => {
  return cachedDirectUser || null;
};

export const initGoogleOAuth = (
  onAuthSuccess?: (user: any, token: string) => void,
  onAuthFailure?: () => void
) => {
  if (onAuthSuccess) {
    authListeners.push(onAuthSuccess);
  }

  if (cachedDirectUser && cachedAccessToken && onAuthSuccess) {
    onAuthSuccess(cachedDirectUser, cachedAccessToken);
  } else if (!cachedDirectUser && onAuthFailure) {
    onAuthFailure();
  }

  return () => {
    if (onAuthSuccess) {
      const idx = authListeners.indexOf(onAuthSuccess);
      if (idx !== -1) authListeners.splice(idx, 1);
    }
  };
};

export const directGoogleSignIn = async (options?: {
  scopes?: string[];
  loginHint?: string;
  service?: string;
}): Promise<{ user: any; accessToken: string }> => {
  const redirectUri = `${window.location.origin}/api/auth/google/callback`;
  const stateObj = {
    mode: 'direct_auth',
    service: options?.service || 'bearer_auth:Google',
    redirect_uri: redirectUri,
    timestamp: Date.now(),
  };
  const stateStr = encodeURIComponent(JSON.stringify(stateObj));

  const requestedScopes =
    options?.scopes && options.scopes.length > 0
      ? options.scopes
      : ['openid', 'profile', 'email'];

  const cleanScopes = Array.from(
    new Set(requestedScopes.map((s) => s?.trim()).filter(Boolean))
  ).join(' ');

  const res = await fetch(
    `/api/auth/google/url?access_type=offline&prompt=consent&scope=${encodeURIComponent(cleanScopes)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${stateStr}`
  );
  const data = await res.json();
  if (!data.url) {
    const errObj: any = new Error(
      data.error ||
        'Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment or Vault.'
    );
    if (data.requiresSetup) {
      errObj.requiresGoogleSetup = true;
    }
    throw errObj;
  }

  const width = 580;
  const height = 700;
  const left = window.screenX + (window.outerWidth - width) / 2;
  const top = window.screenY + (window.outerHeight - height) / 2;

  return new Promise((resolve, reject) => {
    const popup = window.open(
      data.url,
      'google_direct_oauth_window',
      `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      reject({
        code: 'auth/popup-blocked',
        message: 'OAuth popup was blocked by your browser. Please allow popups for this site and try again.',
      });
      return;
    }

    let resolved = false;

    const timer = setInterval(() => {
      if (popup.closed && !resolved) {
        clearInterval(timer);
        window.removeEventListener('message', handleMessage);
        reject({
          code: 'auth/popup-closed-by-user',
          message: 'Google OAuth popup was closed before completing authorization.',
        });
      }
    }, 500);

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (
        event.data?.type === 'GOOGLE_DIRECT_AUTH_SUCCESS' ||
        event.data?.type === 'GOOGLE_VAULT_LINK_SUCCESS'
      ) {
        resolved = true;
        clearInterval(timer);
        window.removeEventListener('message', handleMessage);
        const accessToken = event.data.accessToken || cachedAccessToken || '';
        const userObj: any = {
          email: event.data.email,
          displayName: event.data.username || event.data.email?.split('@')[0],
          uid: event.data.username || event.data.email || 'local',
          photoURL: null,
        };
        cachedAccessToken = accessToken;
        cachedDirectUser = userObj;
        try {
          if (accessToken) sessionStorage.setItem('google_oauth_access_token', accessToken);
          sessionStorage.setItem('direct_google_user', JSON.stringify(userObj));
        } catch (_) {}

        notifyAuthListeners(userObj, accessToken);
        resolve({ user: userObj, accessToken });
      } else if (event.data?.type === 'GOOGLE_DIRECT_AUTH_ERROR') {
        resolved = true;
        clearInterval(timer);
        window.removeEventListener('message', handleMessage);
        reject(new Error(event.data.error || 'Google OAuth authorization failed.'));
      }
    };

    window.addEventListener('message', handleMessage);
  });
};

export const googleSignIn = async (options?: {
  scopes?: string[];
  forceConsent?: boolean;
  loginHint?: string;
  service?: string;
}): Promise<{ user: any; accessToken: string } | null> => {
  return directGoogleSignIn(options);
};

export const getGoogleAccessToken = async (): Promise<string | null> => {
  if (!cachedAccessToken) {
    try {
      cachedAccessToken = sessionStorage.getItem('google_oauth_access_token');
    } catch (_) {}
  }
  return cachedAccessToken;
};

export const clearGoogleOAuthSession = async () => {
  cachedAccessToken = null;
  cachedDirectUser = null;
  try {
    sessionStorage.removeItem('google_oauth_access_token');
    sessionStorage.removeItem('direct_google_user');
  } catch (_) {}
};
