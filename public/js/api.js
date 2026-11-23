// Klien API Nadi
const API = {
  // Ambil token / role dari localStorage
  getRole() {
    return localStorage.getItem('nadi_role') || 'perawat';
  },
  getToken() {
    return localStorage.getItem('nadi_token') || '';
  },
  setAuth(role, token = '') {
    localStorage.setItem('nadi_role', role);
    if (token) localStorage.setItem('nadi_token', token);
  },
  clearAuth() {
    localStorage.removeItem('nadi_role');
    localStorage.removeItem('nadi_token');
  },

  async request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    } else {
      // Demo mode fallback
      headers['X-Nadi-Role'] = this.getRole();
    }

    try {
      const res = await fetch(path, { ...options, headers });
      if (res.status === 204) return null;

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        const message = data?.error || data?.message || `HTTP ${res.status}`;
        const err = new Error(message);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    } catch (err) {
      console.error(`API Error [${options.method || 'GET'} ${path}]:`, err);
      throw err;
    }
  },

  get(path) { return this.request(path, { method: 'GET' }); },
  post(path, body) { return this.request(path, { method: 'POST', body: JSON.stringify(body) }); },
  patch(path, body) { return this.request(path, { method: 'PATCH', body: JSON.stringify(body) }); },
  delete(path) { return this.request(path, { method: 'DELETE' }); },
};

function showAlert(containerId, message, type = 'danger') {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearAlert(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = '';
}
