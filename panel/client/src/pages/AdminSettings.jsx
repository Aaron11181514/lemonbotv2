import React, { useState, useEffect, useCallback } from 'react';
import { fetchGuild, updateGuild } from '../api';
import { useToast } from '../App';

export default function AdminSettings({ guildId }) {
  const toast = useToast();
  const [form, setForm]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  const [usersInput, setUsersInput] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    fetchGuild(guildId).then(data => {
      setForm(data);
      setUsersInput((data.admin_users ?? []).join(', '));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [guildId]);

  useEffect(() => { load(); }, [load]);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function save(e) {
    e.preventDefault();
    const admin_users = usersInput.split(',').map(s => s.trim()).filter(Boolean);

    setSaving(true);
    try {
      await updateGuild(guildId, {
        prefix:      form.prefix,
        log_channel: form.log_channel || null,
        admin_users,
      });
      toast('Settings saved ✓');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p style={{ color: 'var(--muted)' }}>Loading…</p>;
  if (!form)   return <p style={{ color: 'var(--danger)' }}>Failed to load guild settings.</p>;

  return (
    <div style={{ maxWidth: 600 }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 24 }}>Admin Settings</h2>

      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.5px' }}>
            General
          </h3>

          <div>
            <label>Command Prefix</label>
            <input
              value={form.prefix ?? '/'}
              onChange={e => set('prefix', e.target.value)}
              placeholder="/"
              style={{ maxWidth: 80 }}
            />
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Used for legacy prefix commands (slash commands always use /).
            </p>
          </div>

          <div>
            <label>Log Channel ID</label>
            <input
              value={form.log_channel ?? ''}
              onChange={e => set('log_channel', e.target.value)}
              placeholder="Channel ID (right-click → Copy ID)"
            />
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Mod actions (ban, kick, warn, etc.) will be posted here as embeds.
            </p>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.5px' }}>
            Permissions
          </h3>

          <div>
            <label>Admin User IDs</label>
            <textarea
              rows={3}
              value={usersInput}
              onChange={e => setUsersInput(e.target.value)}
              placeholder="123456789012345678, 987654321098765432"
            />
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Comma-separated user IDs. Only these users can use admin commands.
            </p>
          </div>
        </div>

        <div className="card" style={{ background: 'rgba(254,231,92,0.05)', border: '1px solid rgba(254,231,92,0.2)' }}>
          <p style={{ fontSize: 13, color: 'var(--warning)' }}>
            <strong>Tip:</strong> Enable Developer Mode in Discord (User Settings → Advanced → Developer Mode),
            then right-click your profile and select <em>Copy ID</em> to get your user ID.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn-primary" type="submit" disabled={saving} style={{ minWidth: 120 }}>
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}