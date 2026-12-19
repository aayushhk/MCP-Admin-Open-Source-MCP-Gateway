export function getAuthHeaders(customHeaders: Record<string, string> = {}): Record<string, string> {
  const token = sessionStorage.getItem('githubToken') || sessionStorage.getItem('token') || sessionStorage.getItem('apiKey') ||
                localStorage.getItem('githubToken') || localStorage.getItem('token') || localStorage.getItem('apiKey') || '';
  
  let resolvedUserId = '';
  try {
    const storedUser = sessionStorage.getItem('user') || localStorage.getItem('user');
    if (storedUser) {
      const u = JSON.parse(storedUser);
      resolvedUserId = u.id || u.email || u.username || '';
    }
  } catch (_) {}
  if (!resolvedUserId) {
    resolvedUserId = sessionStorage.getItem('githubUsername') || sessionStorage.getItem('userId') || sessionStorage.getItem('currentUserId') ||
                     localStorage.getItem('githubUsername') || localStorage.getItem('userId') || localStorage.getItem('currentUserId') || '';
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (resolvedUserId && !headers['x-user-id']) {
    headers['x-user-id'] = resolvedUserId;
  }

  return headers;
}

export function getHeaders(): Record<string, string> {
  return getAuthHeaders();
}

