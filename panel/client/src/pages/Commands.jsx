import React, { useState, useEffect, useCallback } from 'react';
import { fetchCommands, updateCommand } from '../api';
import { useToast } from '../App';

function Toggle({ checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="toggle-slider" />
    </label>
  );
}

function CommandCard({ cmd, guildId, onUpdate }) {
  const toast = useToast();
  const [expanded, setExpanded] = useState(false);
  const [enabled, setEnabled] = useState(cmd.enabled);
  const [config, setConfig] = useState(JSON.stringify(cmd.custom_config, null, 2));
  const [saving, setSaving] = useState(false);

  async function toggleEnabled(val) {
    setEnabled(val);
    try {
      await updateCommand(guildId, cmd.name, { enabled: val });
      onUpdate(cmd.name, { enabled: val });
      toast(`/${cmd.name} ${val ? 'enabled' : 'disabled'}`);
    } catch (e) {
      setEnabled(!val);
      toast(e.message, 'error');
    }
  }

  async function saveConfig() {
    let parsed;
    try { parsed = JSON.parse(config); } catch { toast('Invalid JSON', 'error'); return; }
    setSaving(true);
    try {
      await updateCommand(guildId, cmd.name, { custom_config: parsed });
      onUpdate(cmd.name, { custom_config: parsed });
      toast('Config saved ✓');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card" style={{ cursor: 'default' }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div>
          <div style={{ fontWeight:700, fontSize:15 }}>/{cmd.name}</div>
          <div style={{ color:'var(--muted)', fontSize:12, marginTop:2 }}>{cmd.description}</div>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          {cmd.adminOnly && (
            <span style={{ fontSize:11, color:'var(--warning)', background:'rgba(254,231,92,.15)', padding:'2px 8px', borderRadius:12, fontWeight:600 }}>
              ADMIN
            </span>
          )}
          <Toggle checked={enabled} onChange={toggleEnabled} />
          <button className="btn-ghost" style={{ padding:'4px 10px', fontSize:12 }}
            onClick={() => setExpanded(e => !e)}>
            {expanded ? '▲' : '▼'}
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ marginTop:16, borderTop:'1px solid var(--border)', paddingTop:16 }}>
          <label>Custom Config (JSON)</label>
          <textarea rows={6} value={config} onChange={e => setConfig(e.target.value)} style={{ fontFamily:'monospace', fontSize:12 }} />
          <div style={{ display:'flex', justifyContent:'flex-end', marginTop:8 }}>
            <button className="btn-primary" onClick={saveConfig} disabled={saving}>
              {saving ? 'Saving…' : 'Save Config'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Commands({ guildId }) {
  const [commands, setCommands] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');

  const load = useCallback(() => {
    setLoading(true);
    fetchCommands(guildId).then(data => { setCommands(data); setLoading(false); }).catch(() => setLoading(false));
  }, [guildId]);

  useEffect(() => { load(); }, [load]);

  function handleUpdate(name, patch) {
    setCommands(cmds => cmds.map(c => c.name === name ? { ...c, ...patch } : c));
  }

  const filtered = commands.filter(c =>
    c.name.includes(search.toLowerCase()) || c.description.toLowerCase().includes(search.toLowerCase())
  );

  const categories = [...new Set(filtered.map(c => c.category))].sort();

  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
        <h2 style={{ fontSize:18, fontWeight:700 }}>Commands</h2>
        <input
          style={{ width:220 }}
          placeholder="Search commands…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <p style={{ color:'var(--muted)' }}>Loading…</p>
      ) : (
        categories.map(cat => (
          <div key={cat} style={{ marginBottom:28 }}>
            <h3 style={{ fontSize:12, fontWeight:700, textTransform:'uppercase', letterSpacing:'.5px', color:'var(--muted)', marginBottom:10 }}>
              {cat}
            </h3>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(340px, 1fr))', gap:12 }}>
              {filtered.filter(c => c.category === cat).map(cmd => (
                <CommandCard key={cmd.name} cmd={cmd} guildId={guildId} onUpdate={handleUpdate} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
