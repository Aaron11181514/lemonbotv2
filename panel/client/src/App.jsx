import React, { useState, useEffect, createContext, useContext } from 'react';
import { isAuthenticated, saveAuth, fetchGuilds } from './api';
import Triggers from './pages/Triggers';
import Commands from './pages/Commands';
import AdminSettings from './pages/AdminSettings';
import ScriptEditor from './pages/ScriptEditor';
import FunLists from './pages/FunLists';
import CommandWizard from './pages/CommandWizard';
import Docs from './pages/Docs';
import GlobalDashboard from './pages/GlobalDashboard';
import Toast from './components/Toast';

// ---- Toast context --------------------------------------------------------
export const ToastContext = createContext(null);
export function useToast() { return useContext(ToastContext); }

// ---- Mobile detection hook ------------------------------------------------
function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.innerWidth <= 768);
  useEffect(() => {
    const handler = () => setMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return mobile;
}

// ---- Login screen ---------------------------------------------------------
function Login({ onLogin }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    saveAuth(password);
    try {
      await fetchGuilds();
      onLogin();
    } catch {
      setError('Wrong password.');
    }
  }

  return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 320 }}>
        <h2 style={{ marginBottom: 20, fontSize: 18 }}>🤖 Bot Admin Panel</h2>
        <form onSubmit={submit}>
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoFocus />
          {error && <p style={{ color:'var(--danger)', marginTop: 8 }}>{error}</p>}
          <button className="btn-primary" type="submit" style={{ marginTop: 14, width:'100%' }}>Sign In</button>
        </form>
      </div>
    </div>
  );
}

// ---- Server selector ------------------------------------------------------
const GLOBAL_GUILD = { id: '__global__', name: 'Global / Bot-wide', icon: null, global: true };

function ServerSelector({ guilds, selected, onChange }) {
  const options = [GLOBAL_GUILD, ...guilds];
  return (
    <div style={{ display:'flex', alignItems:'center', gap: 8, flex: 1, minWidth: 0 }}>
      {selected?.icon && (
        <img src={selected.icon} alt="" style={{ width:24, height:24, borderRadius:'50%', flexShrink: 0 }} />
      )}
      <select
        value={selected?.id ?? ''}
        onChange={e => onChange(options.find(g => g.id === e.target.value))}
        style={{ flex: 1, minWidth: 0 }}
      >
        <option value="" disabled>Select a server…</option>
        {options.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
    </div>
  );
}

// ---- Main app -------------------------------------------------------------
const TABS = ['Triggers', 'Commands', 'Command Wizard', 'Fun Commands', 'Admin Settings', 'Script Editor'];
const GLOBAL_TABS = ['Overview', 'Triggers', 'Commands', 'Custom Commands', 'Logs', 'Runtime', 'Backups'];

export default function App() {
  const [authed, setAuthed]     = useState(isAuthenticated());
  const [guilds, setGuilds]     = useState([]);
  const [guild, setGuild]       = useState(null);
  const [tab, setTab]           = useState('Triggers');
  const [toasts, setToasts]     = useState([]);
  const [drawerOpen, setDrawer] = useState(false);
  const [path, setPath]         = useState(window.location.pathname);
  const isMobile = useIsMobile();
  const isDocs = path === '/docs';
  const isGlobal = guild?.id === GLOBAL_GUILD.id;
  const activeTabs = isGlobal ? GLOBAL_TABS : TABS;

  function toast(message, type = 'success') {
    const id = Date.now();
    setToasts(t => [...t, { id, message, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500);
  }

  useEffect(() => {
    if (!authed) return;
    fetchGuilds().then(data => {
      setGuilds(data);
      const savedId = localStorage.getItem('selected_guild');
      const found = savedId === GLOBAL_GUILD.id ? GLOBAL_GUILD : data.find(g => g.id === savedId) ?? data[0] ?? null;
      setGuild(found);
      setTab(found?.id === GLOBAL_GUILD.id ? 'Overview' : 'Triggers');
    }).catch(() => {});
  }, [authed]);

  // Close drawer when switching to desktop
  useEffect(() => { if (!isMobile) setDrawer(false); }, [isMobile]);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(nextPath) {
    window.history.pushState({}, '', nextPath);
    setPath(nextPath);
    setDrawer(false);
  }

  function selectGuild(g) {
    setGuild(g);
    if (g) localStorage.setItem('selected_guild', g.id);
    setTab(g?.id === GLOBAL_GUILD.id ? 'Overview' : 'Triggers');
  }

  function pickTab(t) {
    setTab(t);
    setDrawer(false);
  }

  if (!authed) return <Login onLogin={() => setAuthed(true)} />;

  return (
    <ToastContext.Provider value={toast}>
      {/* Top bar */}
      <div className="topbar" style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 56,
        position: 'sticky',
        top: 0,
        zIndex: 100,
        gap: 12,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap: 10, flexShrink: 0 }}>
          {isMobile && !isDocs && (
            <button className="hamburger" onClick={() => setDrawer(o => !o)} aria-label="Menu">
              {drawerOpen ? '✕' : '☰'}
            </button>
          )}
          <span style={{ fontWeight: 700, fontSize: 16 }}>🤖 Bot Admin</span>
          {isMobile && !isDocs && tab !== 'Triggers' && (
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>· {tab}</span>
          )}
          {isMobile && isDocs && (
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>· Docs</span>
          )}
        </div>
        {isDocs ? (
          <button className="btn-ghost" onClick={() => navigate('/')}>Admin</button>
        ) : (
          <>
            <ServerSelector guilds={guilds} selected={guild} onChange={selectGuild} />
            {!isMobile && <button className="btn-ghost" onClick={() => navigate('/docs')}>Docs</button>}
          </>
        )}
      </div>

      {/* Desktop tab bar */}
      {!isMobile && !isDocs && (
        <div style={{
          background: 'var(--surface)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          padding: '0 20px',
          gap: 4,
          overflowX: 'auto',
        }}>
          {activeTabs.map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: t === tab ? '2px solid var(--accent)' : '2px solid transparent',
                borderRadius: 0,
                padding: '10px 14px',
                color: t === tab ? 'var(--text)' : 'var(--muted)',
                fontWeight: t === tab ? 600 : 400,
                fontSize: 14,
                whiteSpace: 'nowrap',
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {/* Mobile drawer */}
      {isMobile && drawerOpen && !isDocs && (
        <div className="tab-drawer" onClick={() => setDrawer(false)}>
          <div className="tab-drawer-inner" onClick={e => e.stopPropagation()}>
            <div style={{ padding: '0 20px 10px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px', color: 'var(--muted)' }}>
              Navigation
            </div>
            {activeTabs.map(t => (
              <button key={t} className={t === tab ? 'active' : ''} onClick={() => pickTab(t)}>
                {t}
              </button>
            ))}
            <button onClick={() => navigate('/docs')}>Docs</button>
          </div>
        </div>
      )}

      {/* Page content */}
      <div className="page-content" style={{ padding: 24, maxWidth: 1200, margin: '0 auto' }}>
        {isDocs ? (
          <Docs onBack={() => navigate('/')} />
        ) : !guild ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', marginTop: 60 }}>
            Select a server to get started.
          </p>
        ) : isGlobal ? (
          <GlobalDashboard tab={tab} />
        ) : (
          <>
            {tab === 'Triggers'         && <Triggers guildId={guild.id} />}
            {tab === 'Commands'         && <Commands guildId={guild.id} />}
            {tab === 'Command Wizard'   && <CommandWizard guildId={guild.id} />}
            {tab === 'Fun Commands'     && <FunLists />}
            {tab === 'Admin Settings'   && <AdminSettings guildId={guild.id} />}
            {tab === 'Script Editor'    && <ScriptEditor guildId={guild.id} />}
          </>
        )}
      </div>

      {/* Toast stack */}
      <div style={{ position:'fixed', bottom:24, right:24, display:'flex', flexDirection:'column', gap:8, zIndex:9999 }}>
        {toasts.map(t => <Toast key={t.id} message={t.message} type={t.type} />)}
      </div>
    </ToastContext.Provider>
  );
}
