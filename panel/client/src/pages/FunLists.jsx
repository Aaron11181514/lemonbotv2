import React, { useState, useEffect, useCallback } from 'react';
import { fetchFunList, saveFunList } from '../api';
import { useToast } from '../App';

// ---------------------------------------------------------------------------
// Metadata: one entry per command
// ---------------------------------------------------------------------------
const COMMANDS = [
  { id: '8ball',      label: '🎱 8-Ball',       type: 'strings',  key: 'responses',   hint: 'Each line is a possible answer.' },
  { id: 'roast',      label: '🔥 Roast',         type: 'strings',  key: 'roasts',      hint: 'Each line is a roast.' },
  { id: 'compliment', label: '💚 Compliment',    type: 'strings',  key: 'compliments', hint: 'Each line is a compliment.' },
  { id: 'quote',      label: '💬 Quotes',        type: 'quotes',   key: 'quotes',      hint: 'Each row has a quote text and author.' },
];

// ---------------------------------------------------------------------------
// Simple string list editor (one item per row)
// ---------------------------------------------------------------------------
function StringListEditor({ items, onChange }) {
  function update(i, val) {
    const next = [...items];
    next[i] = val;
    onChange(next);
  }
  function remove(i) {
    onChange(items.filter((_, idx) => idx !== i));
  }
  function add() {
    onChange([...items, '']);
  }

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto', paddingRight: 4 }}>
        {items.map((item, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
            <span style={{ color: 'var(--muted)', fontSize: 11, minWidth: 28, paddingTop: 8, textAlign: 'right' }}>{i + 1}</span>
            <textarea
              rows={1}
              value={item}
              onChange={e => update(i, e.target.value)}
              style={{ flex: 1, resize: 'vertical', minHeight: 32 }}
            />
            <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12, flexShrink: 0, marginTop: 2 }} onClick={() => remove(i)}>✕</button>
          </div>
        ))}
      </div>
      <button className="btn-ghost" style={{ marginTop: 10 }} onClick={add}>+ Add Item</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quote editor (text + author)
// ---------------------------------------------------------------------------
function QuoteEditor({ items, onChange }) {
  function update(i, field, val) {
    const next = items.map((q, idx) => idx === i ? { ...q, [field]: val } : q);
    onChange(next);
  }
  function remove(i) { onChange(items.filter((_, idx) => idx !== i)); }
  function add() { onChange([...items, { text: '', author: '' }]); }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 6, padding: '0 36px 0 36px' }}>
        <div style={{ flex: 3, fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Quote Text</div>
        <div style={{ flex: 1, fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Author</div>
        <div style={{ width: 34 }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto', paddingRight: 4 }}>
        {items.map((q, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ color: 'var(--muted)', fontSize: 11, minWidth: 28, textAlign: 'right' }}>{i + 1}</span>
            <textarea rows={1} style={{ flex: 3, resize: 'vertical', minHeight: 32 }}
              value={q.text ?? ''} onChange={e => update(i, 'text', e.target.value)} placeholder="Quote text…" />
            <input style={{ flex: 1 }} value={q.author ?? ''} onChange={e => update(i, 'author', e.target.value)} placeholder="Author" />
            <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => remove(i)}>✕</button>
          </div>
        ))}
      </div>
      <button className="btn-ghost" style={{ marginTop: 10 }} onClick={add}>+ Add Quote</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Per-command tab content
// ---------------------------------------------------------------------------
function CommandEditor({ cmd }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    fetchFunList(cmd.id).then(setData).catch(e => toast(e.message, 'error'));
  }, [cmd.id]);

  useEffect(() => { load(); }, [load]);

  async function handleSave() {
    setSaving(true);
    try {
      await saveFunList(cmd.id, data);
      toast(`${cmd.label} saved ✓`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <p style={{ color: 'var(--muted)' }}>Loading…</p>;

  function renderEditor() {
    if (cmd.type === 'strings') {
      return <StringListEditor items={data[cmd.key] ?? []} onChange={v => setData({ ...data, [cmd.key]: v })} />;
    }
    if (cmd.type === 'quotes') {
      return <QuoteEditor items={data[cmd.key] ?? []} onChange={v => setData({ ...data, [cmd.key]: v })} />;
    }
    return null;
  }

  const count = `${(data[cmd.key] ?? []).length} items`;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>{cmd.hint} <span style={{ fontWeight: 600 }}>{count}</span></p>
        <button className="btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
      {renderEditor()}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export default function FunLists() {
  const [tab, setTab] = useState(COMMANDS[0].id);
  const cmd = COMMANDS.find(c => c.id === tab);

  return (
    <div>
      <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Fun Command Lists</h2>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 20 }}>
        Edit the random response pools for each fun command.
      </p>

      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 20, borderBottom: '1px solid var(--border)', paddingBottom: 0 }}>
        {COMMANDS.map(c => (
          <button key={c.id} onClick={() => setTab(c.id)} style={{
            background: 'none',
            border: 'none',
            borderBottom: c.id === tab ? '2px solid var(--accent)' : '2px solid transparent',
            borderRadius: 0,
            padding: '8px 14px',
            color: c.id === tab ? 'var(--text)' : 'var(--muted)',
            fontWeight: c.id === tab ? 600 : 400,
            fontSize: 13,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}>
            {c.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="card">
        {cmd && <CommandEditor key={tab} cmd={cmd} />}
      </div>
    </div>
  );
}
