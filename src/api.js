const API_ROOT = '/api';

export async function api(path, options = {}) {
  const token = localStorage.getItem('campus_token');
  const response = await fetch(`${API_ROOT}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('campus_token');
      localStorage.removeItem('campus_user');
      window.dispatchEvent(new Event('campus:logout'));
    }
    throw new Error(data.error || 'The request could not be completed.');
  }
  return data;
}

export function jsonBody(value, method = 'POST') {
  return { method, body: JSON.stringify(value) };
}
