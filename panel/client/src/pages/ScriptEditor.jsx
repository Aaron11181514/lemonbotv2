import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { fetchCommandList, fetchScript, saveScript, fetchTriggers, fetchTriggerScript, saveTriggerScript } from '../api';
import { useToast } from '../App';

// Monaco loads lazily — keeps initial bundle small
const Editor = lazy(() => import('@monaco-editor/react'));

function FileTree({ files, selected, onSelect }) {
  const categories = [...new Set(files.map(f => f.category))].sort();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {categories.map(cat => (
        <div key={cat}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px', color: 'var(--muted)', marginBottom: 6 }}>
            {cat}
          </div>
          {files.filter(f => f.category === cat).map(f => (
            <button
              key={f.name}
              onClick={() => onSelect(f)}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                background: selected?.name === f.name ? 'var(--accent)' : 'transparent',
                color: selected?.name === f.name ? '#fff' : 'var(--text)',
                border: 'none',
                borderRadius: 4,
                padding: '5px 10px',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              /{f.name}.js
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function CommandsSubTab({ }) {
  const toast = useToast();
  const [files, setFiles]       = useState([]);
  const [selected, setSelected] = useState(null);
  const [source, setSource]     = useState('');
  const [loading, setLoading]   = useState(false);
  const [saving, setSaving]     = useState(false);
  const [dirty, setDirty]       = useState(false);

  useEffect(() => {
    fetchCommandList().then(setFiles).catch(() => {});
  }, []);

  async function selectFile(file) {
    if (dirty && !confirm('You have unsaved changes. Discard them?')) return;
    setLoading(true);
    setSelected(file);
    try {
      const data = await fetchScript(file.name);
      setSource(data.source);
      setDirty(false);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!selected) return;
    setSaving(true);
    try {
      await saveScript(selected.name, source);
      toast(`/${selected.name} saved & reloaded ✓`);
      setDirty(false);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 16, height: 'calc(100vh - 220px)' }}>
      {/* File tree */}
      <div className="card" style={{ overflow: 'auto', padding: 12 }}>
        <FileTree files={files} selected={selected} onSelect={selectFile} />
      </div>

      {/* Editor */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {/* Toolbar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 16px', borderBottom: '1px solid var(--border)',
        }}>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>
            {selected ? `/${selected.name}.js${dirty ? ' ●' : ''}` : 'Select a file'}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--warning)' }}>
              ⚠ Changes go live immediately
            </span>
            <button
              className="btn-primary"
              onClick={handleSave}
              disabled={!selected || saving || !dirty}
            >
              {saving ? 'Saving…' : 'Save & Reload'}
            </button>
          </div>
        </div>

        {/* Monaco */}
        <div style={{ flex: 1 }}>
          {loading ? (
            <div style={{ padding: 24, color: 'var(--muted)' }}>Loading…</div>
          ) : selected ? (
            <Suspense fallback={<div style={{ padding: 24, color: 'var(--muted)' }}>Loading editor…</div>}>
              <Editor
                height="100%"
                language="javascript"
                theme="vs-dark"
                value={source}
                onChange={val => { setSource(val); setDirty(true); }}
                options={{
                  fontSize: 13,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  tabSize: 2,
                }}
              />
            </Suspense>
          ) : (
            <div style={{ padding: 24, color: 'var(--muted)' }}>Select a command file from the list.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function TriggersSubTab({ guildId }) {
  const toast = useToast();
  const [triggers, setTriggers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm]         = useState({ response: '', response_type: 'text' });
  const [saving, setSaving]     = useState(false);
  const [dirty, setDirty]       = useState(false);

  useEffect(() => {
    fetchTriggers(guildId).then(setTriggers).catch(() => {});
  }, [guildId]);

  async function selectTrigger(t) {
    if (dirty && !confirm('Discard unsaved changes?')) return;
    try {
      const data = await fetchTriggerScript(t.id);
      setSelected(t);
      setForm({ response: data.response, response_type: data.response_type });
      setDirty(false);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function handleSave() {
    if (!selected) return;
    setSaving(true);
    try {
      await saveTriggerScript(selected.id, form);
      toast('Trigger response saved ✓');
      setDirty(false);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16 }}>
      {/* Trigger list */}
      <div className="card" style={{ padding: 12, overflow: 'auto', maxHeight: 'calc(100vh - 220px)' }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px', color: 'var(--muted)', marginBottom: 8 }}>
          Triggers
        </div>
        {triggers.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: 12 }}>No triggers found.</p>
        ) : triggers.map(t => (
          <button
            key={t.id}
            onClick={() => selectTrigger(t)}
            style={{
              display: 'block', width: '100%', textAlign: 'left',
              background: selected?.id === t.id ? 'var(--accent)' : 'transparent',
              color: selected?.id === t.id ? '#fff' : 'var(--text)',
              border: 'none', borderRadius: 4, padding: '5px 10px', fontSize: 13, cursor: 'pointer',
              marginBottom: 2,
            }}
          >
            <div style={{ fontFamily: 'monospace', fontSize: 12 }}>{t.trigger_text}</div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>{t.match_type}</div>
          </button>
        ))}
      </div>

      {/* Editor */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {selected ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700 }}>"{selected.trigger_text}"</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{selected.match_type} match</div>
              </div>
              <button className="btn-primary" onClick={handleSave} disabled={saving || !dirty}>
                {saving ? 'Saving…' : 'Save & Apply'}
              </button>
            </div>

            <div>
              <label>Response Type</label>
              <select value={form.response_type} onChange={e => { setForm(f => ({ ...f, response_type: e.target.value })); setDirty(true); }} style={{ maxWidth: 160 }}>
                <option value="text">Text</option>
                <option value="embed">Embed (JSON)</option>
                <option value="dm">DM</option>
              </select>
            </div>

            <div style={{ flex: 1 }}>
              <label>Response Template</label>
              <textarea
                rows={12}
                value={form.response}
                onChange={e => { setForm(f => ({ ...f, response: e.target.value })); setDirty(true); }}
                placeholder={form.response_type === 'embed'
                  ? '{\n  "title": "Hello {user}!",\n  "description": "Welcome!",\n  "color": "#5865F2"\n}'
                  : 'Hey {user}! Welcome to **{server}**!'}
                style={{ fontFamily: 'monospace', fontSize: 13 }}
              />
            </div>

            <div className="card" style={{ background: 'var(--input)', padding: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, marginBottom: 6 }}>Available tokens</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['{user}', '{server}', '{channel}', '{count}'].map(t => (
                  <code key={t} style={{ fontSize: 12, background: 'var(--surface2)', padding: '2px 6px', borderRadius: 4 }}>{t}</code>
                ))}
              </div>
            </div>
          </>
        ) : (
          <p style={{ color: 'var(--muted)' }}>Select a trigger from the list to edit its response.</p>
        )}
      </div>
    </div>
  );
}

export default function ScriptEditor({ guildId }) {
  const [subTab, setSubTab] = useState('Commands');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>Script Editor</h2>
        <div style={{ display: 'flex', gap: 4, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: 4 }}>
          {['Commands', 'Triggers'].map(t => (
            <button
              key={t}
              onClick={() => setSubTab(t)}
              style={{
                background: subTab === t ? 'var(--accent)' : 'transparent',
                color: subTab === t ? '#fff' : 'var(--muted)',
                border: 'none', borderRadius: 4, padding: '5px 14px', fontSize: 13, cursor: 'pointer',
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 12, background: 'rgba(237,66,69,0.08)', border: '1px solid rgba(237,66,69,0.3)', marginBottom: 20 }}>
        <p style={{ fontSize: 13, color: 'var(--danger)' }}>
          <strong>⚠ Warning:</strong> Changes saved here go live <strong>immediately</strong> with no confirmation. Test in a private channel first.
        </p>
      </div>

      {subTab === 'Commands' && <CommandsSubTab />}
      {subTab === 'Triggers' && <TriggersSubTab guildId={guildId} />}
    </div>
  );
}
