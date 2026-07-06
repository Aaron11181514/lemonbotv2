import React, { useState, useEffect, useCallback } from 'react';
import { fetchTriggers, createTrigger, updateTrigger, deleteTrigger, bulkCreateTriggers } from '../api';
import { useToast } from '../App';
import Modal from '../components/Modal';

const EMPTY_FORM = {
  trigger_text: '', match_type: 'exact', response: '',
  response_type: 'text', cooldown_seconds: 0, chance: 100, enabled: true,
};

const RESPONSE_TYPES = [
  { value: 'text',         label: '💬 Text',           desc: 'Send a plain text message in the channel' },
  { value: 'reply',        label: '↩️ Reply',           desc: 'Reply directly to the triggering message' },
  { value: 'embed',        label: '🖼️ Embed',           desc: 'Send a rich embed (visual builder below)' },
  { value: 'dm',           label: '📩 DM',              desc: 'Send a direct message to the user' },
  { value: 'react',        label: '😄 React',           desc: 'Add emoji reactions to the message' },
  { value: 'random',       label: '🎲 Random',          desc: 'Pick one of several responses at random' },
  { value: 'random_reply', label: '🎲↩️ Random Reply',  desc: 'Random response, but as a reply' },
];

const TOKENS = ['{user}', '{server}', '{channel}', '{count}'];

function Toggle({ checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="toggle-slider" />
    </label>
  );
}

// ---- Visual embed builder -------------------------------------------------
function EmbedBuilder({ value, onChange }) {
  const [mode, setMode] = useState('visual'); // 'visual' | 'raw'

  let parsed = {};
  try { parsed = typeof value === 'string' && value.trim().startsWith('{') ? JSON.parse(value) : {}; }
  catch { parsed = {}; }

  function setField(key, val) {
    const next = { ...parsed };
    if (val === '' || val === null) { delete next[key]; }
    else { next[key] = val; }
    onChange(JSON.stringify(next, null, 2));
  }

  function setFieldItem(index, key, val) {
    const fields = Array.isArray(parsed.fields) ? [...parsed.fields] : [];
    fields[index] = { ...fields[index], [key]: val };
    setField('fields', fields);
  }

  function addField() {
    const fields = Array.isArray(parsed.fields) ? [...parsed.fields] : [];
    fields.push({ name: '', value: '', inline: false });
    setField('fields', fields);
  }

  function removeField(index) {
    const fields = [...(parsed.fields ?? [])];
    fields.splice(index, 1);
    setField('fields', fields.length ? fields : null);
  }

  return (
    <div>
      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {['visual', 'raw'].map(m => (
          <button key={m} className={mode === m ? 'btn-primary' : 'btn-ghost'}
            style={{ padding: '3px 12px', fontSize: 12 }} onClick={() => setMode(m)}>
            {m === 'visual' ? '🎨 Visual' : '{ } Raw JSON'}
          </button>
        ))}
      </div>

      {mode === 'raw' ? (
        <textarea rows={8} value={value} onChange={e => onChange(e.target.value)}
          style={{ fontFamily: 'monospace', fontSize: 12 }} placeholder='{"title":"Hello {user}!","color":"#5865F2"}' />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

          {/* Live preview strip */}
          {(parsed.title || parsed.description) && (
            <div style={{
              border: `3px solid ${parsed.color || '#5865f2'}`,
              borderLeft: `4px solid ${parsed.color || '#5865f2'}`,
              borderRadius: 4,
              padding: 10,
              background: 'var(--input)',
              fontSize: 13,
            }}>
              {parsed.thumbnail && (
                <img src={parsed.thumbnail} alt="" style={{ float: 'right', width: 40, height: 40, borderRadius: 4, marginLeft: 8 }} onError={e => e.target.style.display = 'none'} />
              )}
              {parsed.title && <div style={{ fontWeight: 700, marginBottom: 4 }}>{parsed.title}</div>}
              {parsed.description && <div style={{ color: 'var(--muted)', fontSize: 12 }}>{parsed.description}</div>}
              {Array.isArray(parsed.fields) && parsed.fields.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {parsed.fields.map((f, i) => (
                    <div key={i} style={{ flex: f.inline ? '0 0 calc(33% - 8px)' : '0 0 100%' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)' }}>{f.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{f.value}</div>
                    </div>
                  ))}
                </div>
              )}
              {parsed.footer && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8, borderTop: '1px solid var(--border)', paddingTop: 6 }}>{parsed.footer}</div>}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label>Title</label>
              <input value={parsed.title ?? ''} onChange={e => setField('title', e.target.value)} placeholder="Hello {user}!" />
            </div>
            <div>
              <label>Color</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="color" value={parsed.color ?? '#5865f2'} onChange={e => setField('color', e.target.value)}
                  style={{ width: 44, padding: 2, height: 34 }} />
                <input value={parsed.color ?? ''} onChange={e => setField('color', e.target.value)} placeholder="#5865F2" />
              </div>
            </div>
          </div>

          <div>
            <label>Description</label>
            <textarea rows={3} value={parsed.description ?? ''} onChange={e => setField('description', e.target.value)}
              placeholder="Welcome to **{server}**, {user}!" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label>Footer</label>
              <input value={parsed.footer ?? ''} onChange={e => setField('footer', e.target.value)} placeholder="Footer text" />
            </div>
            <div>
              <label>Thumbnail URL</label>
              <input value={parsed.thumbnail ?? ''} onChange={e => setField('thumbnail', e.target.value)} placeholder="https://..." />
            </div>
          </div>

          <div>
            <label>Image URL</label>
            <input value={parsed.image ?? ''} onChange={e => setField('image', e.target.value)} placeholder="https://... (large image at bottom)" />
          </div>

          {/* Fields */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ margin: 0 }}>Fields</label>
              <button className="btn-ghost" style={{ padding: '2px 10px', fontSize: 12 }} onClick={addField}>+ Add Field</button>
            </div>
            {(parsed.fields ?? []).map((f, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: 6, marginBottom: 6, alignItems: 'center' }}>
                <input value={f.name ?? ''} onChange={e => setFieldItem(i, 'name', e.target.value)} placeholder="Field name" />
                <input value={f.value ?? ''} onChange={e => setFieldItem(i, 'value', e.target.value)} placeholder="Field value" />
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, margin: 0, whiteSpace: 'nowrap', fontSize: 12 }}>
                  <input type="checkbox" checked={f.inline ?? false} onChange={e => setFieldItem(i, 'inline', e.target.checked)} />
                  Inline
                </label>
                <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => removeField(i)}>✕</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Trigger form ---------------------------------------------------------
function TriggerForm({ initial = EMPTY_FORM, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const typeInfo = RESPONSE_TYPES.find(t => t.value === form.response_type);

  function insertToken(token) {
    set('response', (form.response ?? '') + token);
  }

  const showTokens   = ['text', 'reply', 'dm', 'embed', 'random', 'random_reply'].includes(form.response_type);
  const showEmbed    = form.response_type === 'embed';
  const showReact    = form.response_type === 'react';
  const showRandom   = ['random', 'random_reply'].includes(form.response_type);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* Trigger text + match type */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'end' }}>
        <div>
          <label>Trigger Text</label>
          <input value={form.trigger_text} onChange={e => set('trigger_text', e.target.value)} placeholder="hello bot" autoFocus />
        </div>
        <div style={{ minWidth: 140 }}>
          <label>Match Type</label>
          <select value={form.match_type} onChange={e => set('match_type', e.target.value)}>
            <option value="exact">Exact</option>
            <option value="contains">Contains</option>
            <option value="startswith">Starts With</option>
            <option value="regex">Regex</option>
          </select>
        </div>
      </div>

      {/* Response type selector */}
      <div>
        <label>Response Type</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 6 }}>
          {RESPONSE_TYPES.map(t => (
            <button key={t.value} onClick={() => set('response_type', t.value)}
              style={{
                background: form.response_type === t.value ? 'var(--accent)' : 'var(--surface2)',
                color: form.response_type === t.value ? '#fff' : 'var(--text)',
                border: '1px solid ' + (form.response_type === t.value ? 'var(--accent)' : 'var(--border)'),
                borderRadius: 6, padding: '6px 10px', fontSize: 13, textAlign: 'left', cursor: 'pointer',
              }}>
              <div style={{ fontWeight: 600 }}>{t.label}</div>
              <div style={{ fontSize: 11, opacity: 0.8, marginTop: 2 }}>{t.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Response content */}
      <div>
        <label>Response</label>

        {showTokens && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
            {TOKENS.map(t => (
              <button key={t} className="btn-ghost" onClick={() => insertToken(t)}
                style={{ padding: '2px 8px', fontSize: 12, borderRadius: 4 }}>{t}</button>
            ))}
          </div>
        )}

        {showEmbed ? (
          <EmbedBuilder value={form.response} onChange={v => set('response', v)} />
        ) : showReact ? (
          <>
            <input value={form.response} onChange={e => set('response', e.target.value)}
              placeholder="👍,❤️,🔥 (comma-separated emojis)" />
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Enter emojis separated by commas. Custom server emojis use their full format: <code>&lt;:name:id&gt;</code>
            </p>
          </>
        ) : showRandom ? (
          <>
            <textarea rows={6} value={form.response} onChange={e => set('response', e.target.value)}
              placeholder={'Option one response\n|||\nOption two response\n|||\nOption three response'} />
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Separate each option with <code>|||</code> on its own line. One will be picked at random each time.
            </p>
          </>
        ) : (
          <textarea rows={3} value={form.response} onChange={e => set('response', e.target.value)}
            placeholder="Hey {user}! Welcome to **{server}**!" />
        )}
      </div>

      {/* Cooldown + Chance */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div>
          <label>Cooldown (seconds)</label>
          <input type="number" min={0} value={form.cooldown_seconds}
            onChange={e => set('cooldown_seconds', Number(e.target.value))} />
        </div>
        <div>
          <label>Chance % (1–100)</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="range" min={1} max={100} value={form.chance}
              onChange={e => set('chance', Number(e.target.value))}
              style={{ flex: 1, accentColor: 'var(--accent)' }} />
            <span style={{ minWidth: 36, textAlign: 'right', fontWeight: 600 }}>{form.chance}%</span>
          </div>
        </div>
      </div>

      {/* Enabled toggle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Toggle checked={form.enabled} onChange={v => set('enabled', v)} />
        <span style={{ color: 'var(--muted)' }}>Enabled</span>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 6 }}>
        <button className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" onClick={() => onSave(form)} disabled={saving}>
          {saving ? 'Saving…' : 'Save Trigger'}
        </button>
      </div>
    </div>
  );
}

// ---- Response type badge --------------------------------------------------
function TypeBadge({ type }) {
  const colors = {
    text: '#4f5660', embed: '#2d4a7a', dm: '#5a3d6b',
    reply: '#2d5a3d', react: '#5a4a1a', random: '#3d2d5a', random_reply: '#2d4a3d',
  };
  const labels = {
    text: '💬 text', embed: '🖼️ embed', dm: '📩 dm',
    reply: '↩️ reply', react: '😄 react', random: '🎲 random', random_reply: '🎲↩️ rand-reply',
  };
  return (
    <span style={{
      background: colors[type] ?? '#4f5660', color: 'var(--text)',
      padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600,
    }}>
      {labels[type] ?? type}
    </span>
  );
}

// ---- Bulk create ----------------------------------------------------------
const BULK_EMPTY_ROW = () => ({
  trigger_text: '', match_type: 'exact', response: '',
  response_type: 'text', cooldown_seconds: 0, chance: 100,
});

function BulkCreate({ guildId, onDone }) {
  const toast = useToast();
  const [rows, setRows] = useState([BULK_EMPTY_ROW()]);
  const [saving, setSaving] = useState(false);

  function setRow(i, field, value) {
    setRows(rs => rs.map((r, idx) => idx === i ? { ...r, [field]: value } : r));
  }
  function addRow() { setRows(rs => [...rs, BULK_EMPTY_ROW()]); }
  function removeRow(i) { setRows(rs => rs.filter((_, idx) => idx !== i)); }
  function clearAll() { setRows([BULK_EMPTY_ROW()]); }

  async function saveAll() {
    const valid = rows.filter(r => r.response.trim());
    if (valid.length === 0) { toast('Fill in response for at least one row.', 'error'); return; }
    setSaving(true);
    try {
      const result = await bulkCreateTriggers(guildId, valid.map(r => ({ ...r, enabled: true })));
      toast(`Created ${result.created} trigger${result.created !== 1 ? 's' : ''}${result.errors.length ? ` (${result.errors.length} skipped)` : ''} ✓`);
      clearAll();
      onDone();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const validCount = rows.filter(r => r.response.trim()).length;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>
          Fill out rows then hit <strong>Save All</strong> to create them in one shot.
          Rows with empty response are skipped.
        </p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-ghost" onClick={clearAll}>Clear All</button>
          <button className="btn-ghost" onClick={addRow}>+ Add Row</button>
          <button className="btn-primary" onClick={saveAll} disabled={saving || validCount === 0}>
            {saving ? 'Saving…' : `Save ${validCount > 0 ? validCount : ''} Trigger${validCount !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th style={{ width: 32 }}>#</th>
              <th>Trigger Text</th>
              <th style={{ width: 130 }}>Match</th>
              <th>Response</th>
              <th style={{ width: 150 }}>Type</th>
              <th style={{ width: 80 }}>Cooldown</th>
              <th style={{ width: 70 }}>Chance%</th>
              <th style={{ width: 40 }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td style={{ color: 'var(--muted)', fontSize: 12, textAlign: 'center' }}>{i + 1}</td>
                <td>
                  <input value={row.trigger_text} onChange={e => setRow(i, 'trigger_text', e.target.value)}
                    placeholder="hello bot" style={{ width: '100%' }} />
                </td>
                <td>
                  <select value={row.match_type} onChange={e => setRow(i, 'match_type', e.target.value)} style={{ width: '100%' }}>
                    <option value="exact">Exact</option>
                    <option value="contains">Contains</option>
                    <option value="startswith">Starts With</option>
                    <option value="regex">Regex</option>
                  </select>
                </td>
                <td>
                  <textarea rows={1} value={row.response} onChange={e => setRow(i, 'response', e.target.value)}
                    placeholder="Response text…" style={{ width: '100%', resize: 'vertical', minHeight: 32 }} />
                </td>
                <td>
                  <select value={row.response_type} onChange={e => setRow(i, 'response_type', e.target.value)} style={{ width: '100%' }}>
                    <option value="text">💬 Text</option>
                    <option value="reply">↩️ Reply</option>
                    <option value="embed">🖼️ Embed</option>
                    <option value="dm">📩 DM</option>
                    <option value="react">😄 React</option>
                    <option value="random">🎲 Random</option>
                    <option value="random_reply">🎲↩️ Rand Reply</option>
                  </select>
                </td>
                <td>
                  <input type="number" min={0} max={86400} value={row.cooldown_seconds}
                    onChange={e => setRow(i, 'cooldown_seconds', Number(e.target.value))}
                    style={{ width: '100%' }} />
                </td>
                <td>
                  <input type="number" min={1} max={100} value={row.chance}
                    onChange={e => setRow(i, 'chance', Number(e.target.value))}
                    style={{ width: '100%' }} />
                </td>
                <td>
                  <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }}
                    onClick={() => removeRow(i)} disabled={rows.length === 1}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 12, textAlign: 'right' }}>
        <button className="btn-ghost" onClick={addRow} style={{ marginRight: 8 }}>+ Add Row</button>
        <button className="btn-primary" onClick={saveAll} disabled={saving || validCount === 0}>
          {saving ? 'Saving…' : `Save ${validCount > 0 ? validCount : ''} Trigger${validCount !== 1 ? 's' : ''}`}
        </button>
      </div>
    </div>
  );
}

// ---- Main page ------------------------------------------------------------
export default function Triggers({ guildId }) {
  const toast = useToast();
  const [triggers, setTriggers] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [modal, setModal]       = useState(null); // null | 'new' | trigger object
  const [saving, setSaving]     = useState(false);
  const [search, setSearch]     = useState('');
  const [view, setView]         = useState('list'); // 'list' | 'bulk'

  const load = useCallback(() => {
    setLoading(true);
    fetchTriggers(guildId)
      .then(data => { setTriggers(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [guildId]);

  useEffect(() => { load(); }, [load]);

  async function handleSave(form) {
    setSaving(true);
    try {
      if (modal === 'new') {
        await createTrigger(guildId, form);
        toast('Trigger created ✓');
      } else {
        await updateTrigger(guildId, modal.id, form);
        toast('Trigger updated ✓');
      }
      setModal(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(trigger) {
    try {
      await updateTrigger(guildId, trigger.id, { enabled: !trigger.enabled });
      setTriggers(ts => ts.map(t => t.id === trigger.id ? { ...t, enabled: trigger.enabled ? 0 : 1 } : t));
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function handleDelete(trigger) {
    if (!confirm(`Delete trigger "${trigger.trigger_text}"?`)) return;
    try {
      await deleteTrigger(guildId, trigger.id);
      toast('Trigger deleted');
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  const filtered = triggers.filter(t =>
    t.trigger_text.toLowerCase().includes(search.toLowerCase()) ||
    t.response.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>Triggers
          <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--muted)', marginLeft: 8 }}>
            {triggers.length} total
          </span>
        </h2>
        <div style={{ display: 'flex', gap: 10 }}>
          {view === 'list' && (
            <>
              <input style={{ width: 200 }} placeholder="Search triggers…" value={search} onChange={e => setSearch(e.target.value)} />
              <button className="btn-primary" onClick={() => setModal('new')}>+ New Trigger</button>
            </>
          )}
        </div>
      </div>

      {/* View switcher */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid var(--border)' }}>
        {[['list', '📋 Trigger List'], ['bulk', '⚡ Bulk Create']].map(([v, label]) => (
          <button key={v} onClick={() => setView(v)} style={{
            background: 'none', border: 'none',
            borderBottom: v === view ? '2px solid var(--accent)' : '2px solid transparent',
            borderRadius: 0, padding: '8px 16px',
            color: v === view ? 'var(--text)' : 'var(--muted)',
            fontWeight: v === view ? 600 : 400,
            fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap',
          }}>{label}</button>
        ))}
      </div>

      {view === 'bulk' && (
        <div className="card">
          <BulkCreate guildId={guildId} onDone={() => { setView('list'); load(); }} />
        </div>
      )}

      {view === 'list' && (
        <>
          {loading ? (
            <p style={{ color: 'var(--muted)' }}>Loading…</p>
          ) : filtered.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>
              {triggers.length === 0 ? 'No triggers yet. Create one to get started.' : 'No triggers match your search.'}
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <table>
                <thead>
                  <tr>
                    <th>Trigger</th>
                    <th>Match</th>
                    <th>Response Preview</th>
                    <th>Type</th>
                    <th>Cooldown</th>
                    <th>Chance</th>
                    <th>On</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(t => (
                    <tr key={t.id}>
                      <td style={{ fontFamily: 'monospace', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.trigger_text}
                      </td>
                      <td><span className={`badge badge-${t.match_type}`}>{t.match_type}</span></td>
                      <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--muted)', fontSize: 12 }}>
                        {t.response_type === 'react'
                          ? t.response
                          : t.response_type === 'random' || t.response_type === 'random_reply'
                            ? t.response.split('|||')[0].trim() + (t.response.includes('|||') ? ' …' : '')
                            : t.response}
                      </td>
                      <td><TypeBadge type={t.response_type} /></td>
                      <td>{t.cooldown_seconds}s</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <div style={{ width: 40, height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${t.chance}%`, height: '100%', background: t.chance === 100 ? 'var(--success)' : 'var(--accent)' }} />
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{t.chance}%</span>
                        </div>
                      </td>
                      <td>
                        <Toggle checked={Boolean(t.enabled)} onChange={() => handleToggle(t)} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn-ghost" style={{ padding: '4px 10px' }}
                            onClick={() => setModal({ ...t, enabled: Boolean(t.enabled) })}>Edit</button>
                          <button className="btn-danger" style={{ padding: '4px 10px' }}
                            onClick={() => handleDelete(t)}>Del</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {modal !== null && (
            <Modal
              title={modal === 'new' ? 'New Trigger' : `Edit Trigger — "${modal.trigger_text}"`}
              onClose={() => setModal(null)}
              width={680}
            >
              <TriggerForm
                initial={modal === 'new' ? EMPTY_FORM : {
                  trigger_text:     modal.trigger_text,
                  match_type:       modal.match_type,
                  response:         modal.response,
                  response_type:    modal.response_type,
                  cooldown_seconds: modal.cooldown_seconds,
                  chance:           modal.chance,
                  enabled:          Boolean(modal.enabled),
                }}
                onSave={handleSave}
                onCancel={() => setModal(null)}
                saving={saving}
              />
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
