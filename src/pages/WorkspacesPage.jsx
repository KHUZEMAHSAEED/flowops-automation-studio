import React, { useEffect, useState } from 'react';
import { apiGet, apiPost, getAuthToken, setAuthToken } from '../api.js';

export default function WorkspacesPage({ refreshKey, onNavigate, onWorkspaceChanged, onToast }) {
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeId, setActiveId] = useState(1);

  // Auth form
  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('demo@flowops.pk');
  const [password, setPassword] = useState('flowops123');
  const [fullName, setFullName] = useState('');
  const [regWsName, setRegWsName] = useState('');

  // New Workspace form
  const [wsName, setWsName] = useState('');
  const [wsAgency, setWsAgency] = useState('');
  const [wsMarket, setWsMarket] = useState('pk');
  const [wsLang, setWsLang] = useState('en');
  const [wsPrivate, setWsPrivate] = useState(false);
  const [starterSeed, setStarterSeed] = useState(false);

  async function loadWorkspaces() {
    const token = getAuthToken();
    if (token) {
      try {
        const me = await apiGet('/api/auth/me');
        setUser(me.user);
      } catch {
        setAuthToken('');
        setUser(null);
      }
    } else {
      setUser(null);
    }
    const res = await apiGet('/api/workspaces');
    setWorkspaces(res.workspaces);
    setActiveId(res.active_workspace_id);
  }

  useEffect(() => {
    loadWorkspaces().catch(console.error);
  }, [refreshKey]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    if (authMode === 'login') {
      const res = await apiPost('/api/auth/login', { email, password });
      setAuthToken(res.token);
      setUser(res.user);
      setWorkspaces(res.workspaces);
      onToast(`Signed in as ${res.user.name}`);
    } else {
      const res = await apiPost('/api/auth/register', {
        email,
        password,
        name: fullName || 'Client Admin',
        workspace_name: regWsName || `${fullName || 'New'} Workspace`,
        market_mode: wsMarket,
        lang_mode: wsLang,
        starter_seed: starterSeed,
      });
      setAuthToken(res.token);
      setUser(res.user);
      onToast(`Account & private workspace ${res.workspace.workspace_code} created`);
      await loadWorkspaces();
    }
  }

  function signOut() {
    setAuthToken('');
    setUser(null);
    onToast('Signed out cleanly');
    loadWorkspaces().catch(console.error);
  }

  async function switchWorkspace(ws) {
    const res = await apiPost('/api/workspaces/switch', { workspace_id: ws.id });
    setActiveId(res.workspace.id);
    onToast(`Switched to ${res.workspace.name} (${res.market.label})`);
    onWorkspaceChanged();
    await loadWorkspaces();
  }

  async function createWorkspace(e) {
    e.preventDefault();
    const res = await apiPost('/api/workspaces', {
      name: wsName,
      agency_name: wsAgency || wsName,
      market_mode: wsMarket,
      lang_mode: wsLang,
      is_private: wsPrivate,
      starter_seed: starterSeed,
    });
    setWsName('');
    setWsAgency('');
    onToast(`Created workspace ${res.workspace.workspace_code}`);
    await loadWorkspaces();
  }

  async function rotateShareToken(wsId) {
    await apiPost('/api/workspaces/rotate-share', { workspace_id: wsId });
    onToast('Generated a fresh prospect share URL');
    await loadWorkspaces();
  }

  function copyShareLink(token) {
    const url = `${window.location.origin}/#/share/${token}`;
    navigator.clipboard.writeText(url).then(() => onToast('Read-only share link copied!'));
  }

  const activeWs = workspaces.find((w) => Number(w.id) === Number(activeId)) || workspaces[0];

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.9rem 1.15rem' }} data-tour="workspaces-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.22rem' }}>Multi-Tenant Client Workspaces &amp; Share Links</h1>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              Isolate client demos by branding, market (PKR/USD), and language (EN / Roman Urdu / اردو RTL), or share read-only prospect links.
            </p>
          </div>
          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span className="badge badge-success">Signed In: {user.email}</span>
              <button type="button" className="btn btn-outline btn-xs" onClick={signOut}>
                Sign Out
              </button>
            </div>
          ) : (
            <span className="badge badge-warn">Public Demo Guest Session</span>
          )}
        </div>
      </div>

      <div className="workspace-grid">
        <div className="stack">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">{user ? 'Authenticated Session (JWT Active)' : 'Workspace Login / Registration'}</h2>
              <div className="tab-bar">
                <button
                  type="button"
                  className={`btn btn-xs ${authMode === 'login' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setAuthMode('login')}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${authMode === 'register' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setAuthMode('register')}
                >
                  Create Account
                </button>
              </div>
            </div>

            {user ? (
              <div style={{ fontSize: '0.86rem' }}>
                <p style={{ marginTop: 0 }}>
                  Logged in as <strong>{user.name}</strong> (<code>{user.email}</code>). Private workspaces you create are restricted to your JWT token.
                </p>
                <button type="button" className="btn btn-outline btn-sm" onClick={signOut}>
                  Sign Out of {user.email}
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit}>
                {authMode === 'register' && (
                  <>
                    <div className="form-group">
                      <label>Your Name</label>
                      <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Usman Agency" required />
                    </div>
                    <div className="form-group">
                      <label>Initial Private Workspace Name</label>
                      <input type="text" value={regWsName} onChange={(e) => setRegWsName(e.target.value)} placeholder="Lahore Aesthetic Clinics" />
                    </div>
                  </>
                )}
                <div className="form-group">
                  <label>Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Password</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="submit" className="btn btn-primary btn-sm">
                    {authMode === 'login' ? 'Sign In with JWT' : 'Register & Launch Private Workspace'}
                  </button>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => {
                        setEmail('client@khaas.pk');
                        setPassword('client123');
                      }}
                    >
                      Fill Brand Owner Demo
                    </button>
                  )}
                </div>
                <div className="muted" style={{ fontSize: '0.74rem', marginTop: '0.45rem' }}>
                  Seeded logins: <code>demo@flowops.pk / flowops123</code> or <code>client@khaas.pk / client123</code>
                </div>
              </form>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Create New Client Workspace</h2>
              <span className="badge badge-info">Instant Rebrand</span>
            </div>
            <form onSubmit={createWorkspace}>
              <div className="form-group">
                <label>Workspace Title</label>
                <input type="text" value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="e.g. Bahria Real Estate Demo" required />
              </div>
              <div className="form-group">
                <label>White-Label Header Brand</label>
                <input type="text" value={wsAgency} onChange={(e) => setWsAgency(e.target.value)} placeholder="Optional brand name shown in topbar" />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Market</label>
                  <select value={wsMarket} onChange={(e) => setWsMarket(e.target.value)}>
                    <option value="pk">Pakistan (PKR)</option>
                    <option value="intl">International (USD)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Language</label>
                  <select value={wsLang} onChange={(e) => setWsLang(e.target.value)}>
                    <option value="en">English</option>
                    <option value="ur">Roman Urdu</option>
                    <option value="ur-script">اردو (Urdu Script RTL)</option>
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', marginBottom: '0.5rem' }}>
                <input type="checkbox" checked={wsPrivate} onChange={(e) => setWsPrivate(e.target.checked)} disabled={!user} />
                <span>Private workspace (visible only while signed in)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', marginBottom: '0.75rem' }}>
                <input type="checkbox" checked={starterSeed} onChange={(e) => setStarterSeed(e.target.checked)} />
                <span>Seed starter sample data (unchecked = clean isolated blank workspace)</span>
              </label>
              <button type="submit" className="btn btn-primary btn-sm">
                Create Workspace
              </button>
            </form>
          </div>
        </div>

        <div className="stack">
          {activeWs && (
            <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
              <div className="card-header">
                <h2 className="card-title">Shareable Read-Only Prospect Link</h2>
                <span className="badge badge-success">Active: {activeWs.workspace_code}</span>
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
                Send this URL to prospects so they can review live metrics and sample WhatsApp conversations without editing settings or seeing private keys.
              </p>
              <div style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: '0.55rem 0.7rem', marginBottom: '0.65rem', fontSize: '0.78rem', wordBreak: 'break-all' }}>
                <code>{`${window.location.origin}/#/share/${activeWs.share_token}`}</code>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => copyShareLink(activeWs.share_token)}>
                  Copy Read-Only Link
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate(`share/${activeWs.share_token}`)}>
                  Open Read-Only Preview →
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => rotateShareToken(activeWs.id)}>
                  Rotate Link Token
                </button>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Available Workspaces ({workspaces.length})</h2>
              <span className="badge badge-neutral">1-Click Switch</span>
            </div>
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              {workspaces.map((ws) => {
                const isCurrent = Number(ws.id) === Number(activeId);
                return (
                  <div
                    key={ws.id}
                    style={{
                      border: isCurrent ? '2px solid var(--primary)' : '1px solid var(--border)',
                      borderRadius: 10,
                      padding: '0.75rem 0.9rem',
                      background: isCurrent ? '#f0fdfa' : '#fff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <div>
                        <strong>{ws.name}</strong>{' '}
                        <span className="muted" style={{ fontSize: '0.76rem' }}>({ws.workspace_code})</span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span className="badge badge-info">{ws.market_mode.toUpperCase()}</span>
                        <span className="badge badge-neutral">{ws.lang_mode === 'ur-script' ? 'اردو RTL' : ws.lang_mode.toUpperCase()}</span>
                        {ws.is_private && <span className="badge badge-warn">Private</span>}
                        {isCurrent && <span className="badge badge-success">Active</span>}
                      </div>
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem', margin: '0.25rem 0 0.55rem' }}>
                      Header Brand: {ws.agency_name}
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {!isCurrent && (
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => switchWorkspace(ws)}>
                          Switch Workspace
                        </button>
                      )}
                      <button type="button" className="btn btn-outline btn-xs" onClick={() => copyShareLink(ws.share_token)}>
                        Copy Share Link
                      </button>
                      <button type="button" className="btn btn-outline btn-xs" onClick={() => onNavigate(`share/${ws.share_token}`)}>
                        Preview
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
