import { useCallback, useEffect, useState } from 'react';
import { api, jsonBody } from './api.js';
import { roleDefinitions } from '../shared/roles.js';

const roleNames = Object.fromEntries(
  Object.entries(roleDefinitions).map(([role, def]) => [role, def.label])
);

function UserManagementPage({ notify }) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const users = useLoad(`/users?search=${encodeURIComponent(search)}&role=${encodeURIComponent(roleFilter)}&limit=200`);
  const [form, setForm] = useState({ name: '', email: '', role: 'instructor', password: '', disabled: false });
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const allRoles = Object.entries(roleDefinitions).map(([k, v]) => ({ key: k, label: v.label }));

  async function createOrUpdate(e) {
    e.preventDefault();
    setBusy(true);
    try {
      if (editingId) {
        const payload = { name: form.name, role: form.role, disabled: form.disabled };
        if (form.password) payload.password = form.password;
        await api(`/users/${editingId}`, jsonBody(payload, 'PATCH'));
        notify('User updated.');
      } else {
        await api('/users', jsonBody(form, 'POST'));
        notify('User created.');
      }
      setForm({ name: '', email: '', role: 'instructor', password: '', disabled: false });
      setEditingId(null);
      users.reload();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function startEdit(u) {
    setEditingId(u.id);
    setForm({ name: u.name, email: u.email, role: u.role, password: '', disabled: u.disabled });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ name: '', email: '', role: 'instructor', password: '', disabled: false });
  }

  async function toggleDisable(u) {
    try {
      await api(`/users/${u.id}`, jsonBody({ disabled: !u.disabled }, 'PATCH'));
      notify(!u.disabled ? 'Account disabled.' : 'Account enabled.');
      users.reload();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function resetPassword(u) {
    const pw = window.prompt('Enter new password (minimum 8 characters)');
    if (!pw) return;
    try {
      await api(`/users/${u.id}`, jsonBody({ password: pw }, 'PATCH'));
      notify('Password reset.');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div className="section-block">
      <div className="section-heading">
        <div><h2>User management</h2><p className="muted">Create, update, disable, and reset accounts and roles.</p></div>
        <span className="count-pill">{users.data?.total ?? (users.data?.users?.length || 0)} users</span>
      </div>
      {users.error && <ErrorMessage message={users.error} retry={users.reload} />}
      <form className="form-grid" onSubmit={createOrUpdate} style={{ marginBottom: 24 }}>
        <h3>{editingId ? 'Edit user' : 'Create new user'}</h3>
        <label>Name
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label>Email
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required disabled={!!editingId} />
        </label>
        <label>Role
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} required>
            {allRoles.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
        <label>Password {editingId && '(leave blank to keep current)'}
          <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editingId} minLength={8} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={form.disabled} onChange={(e) => setForm({ ...form, disabled: e.target.checked })} />
          Disabled
        </label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <button className="button primary" disabled={busy}>{busy ? 'Saving...' : editingId ? 'Update' : 'Create'}</button>
          {editingId && <button type="button" className="button secondary" onClick={cancelEdit}>Cancel</button>}
        </div>
      </form>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <input placeholder="Search by name/email..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">All roles</option>
          {allRoles.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
        <button className="button secondary" onClick={users.reload}>Refresh</button>
      </div>
      {users.loading ? <Loading /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Campus ID</th><th>Status</th><th>Created</th><th /></tr></thead>
            <tbody>
              {(users.data?.users || []).map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong></td>
                  <td className="code">{u.email}</td>
                  <td>{roleNames[u.role] || u.role}</td>
                  <td className="code">{u.campus_id || '—'}</td>
                  <td>{u.disabled ? <span className="status warning">Disabled</span> : <span className="status success">Active</span>}</td>
                  <td>{u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}</td>
                  <td className="right">
                    <button className="button small secondary" onClick={() => startEdit(u)}>Edit</button>
                    <button className="button small secondary" onClick={() => resetPassword(u)}>Reset PW</button>
                    <button className="button small" onClick={() => toggleDisable(u)}>{u.disabled ? 'Enable' : 'Disable'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!users.data?.users?.length && <div className="empty-state">No users found.</div>}
        </div>
      )}
    </div>
  );
}

function useLoad(path) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const reload = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      setState({ data: await api(path), loading: false, error: '' });
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error.message }));
    }
  }, [path]);

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

function Loading() {
  return <div className="loading"><span className="spinner" />Loading campus information…</div>;
}

function ErrorMessage({ message, retry }) {
  if (!message) return null;
  return <div className="alert error" role="alert">{message}{retry && <button className="text-button" onClick={retry}>Try again</button>}</div>;
}

export default UserManagementPage;
