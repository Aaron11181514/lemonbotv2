import React, { useEffect, useState } from 'react';
import {
  createBackup,
  cloneCustomCommandToAll,
  deleteGlobalListener,
  deleteGlobalTimer,
  deleteGlobalTrigger,
  fetchBackups,
  fetchGlobalCommands,
  fetchGlobalCustomCommands,
  fetchGlobalLogs,
  fetchGlobalOverview,
  fetchGlobalRuntime,
  fetchGlobalTriggers,
  createGlobalTrigger,
  registerAllCommands,
  runProcessAction,
  updateGlobalCommand,
  updateGlobalTrigger,
} from '../api';
import { useToast } from '../App';

function fmtBytes(value) {
  if (!value && value !== 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}

function fmtTime(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

function StatusBadge({ status }) {
  const ok = status === 'online';
  return <span className={`badge ${ok ? 'badge-text' : 'badge-regex'}`}>{status || 'unknown'}</span>;
}

function OutputBox({ value }) {
  if (!value) return null;
  return <pre className="global-output">{value}</pre>;
}

export default function GlobalDashboard({ tab = 'Overview' }) {
  const toast = useToast();
  const [overview, setOverview] = useState(null);
  const [runtime, setRuntime] = useState({ timers: [], listeners: [] });
  const [backups, setBackups] = useState([]);
  const [logTarget, setLogTarget] = useState('bot');
  const [logs, setLogs] = useState([]);
  const [triggers, setTriggers] = useState([]);
  const [commands, setCommands] = useState([]);
  const [customCommands, setCustomCommands] = useState([]);
  const [triggerForm, setTriggerForm] = useState({
    trigger_text: '',
    match_type: 'exact',
    response: '',
    response_type: 'text',
    cooldown_seconds: 0,
    chance: 100,
    enabled: true,
  });
  const [busy, setBusy] = useState('');
  const [output, setOutput] = useState('');

  async function loadAll() {
    const [
      nextOverview,
      nextRuntime,
      nextBackups,
      nextLogs,
      nextTriggers,
      nextCommands,
      nextCustomCommands,
    ] = await Promise.all([
      fetchGlobalOverview(),
      fetchGlobalRuntime(),
      fetchBackups(),
      fetchGlobalLogs(logTarget),
      fetchGlobalTriggers(),
      fetchGlobalCommands(),
      fetchGlobalCustomCommands(),
    ]);
    setOverview(nextOverview);
    setRuntime(nextRuntime);
    setBackups(nextBackups);
    setLogs(nextLogs.logs || []);
    setTriggers(nextTriggers);
    setCommands(nextCommands);
    setCustomCommands(nextCustomCommands);
  }

  useEffect(() => {
    loadAll().catch(e => toast(e.message, 'error'));
  }, []);

  useEffect(() => {
    fetchGlobalLogs(logTarget).then(data => setLogs(data.logs || [])).catch(e => toast(e.message, 'error'));
  }, [logTarget]);

  async function run(label, fn) {
    setBusy(label);
    setOutput('');
    try {
      const result = await fn();
      setOutput(result?.output || '');
      toast(`${label} complete`);
      await loadAll();
    } catch (e) {
      toast(e.message, 'error');
      setOutput(e.message);
    } finally {
      setBusy('');
    }
  }

  async function removeTimer(id) {
    await deleteGlobalTimer(id);
    toast('Timer cancelled');
    setRuntime(await fetchGlobalRuntime());
  }

  async function removeListener(id) {
    await deleteGlobalListener(id);
    toast('Listener cancelled');
    setRuntime(await fetchGlobalRuntime());
  }

  async function saveGlobalTrigger() {
    await run('Create trigger on all servers', async () => {
      const result = await createGlobalTrigger({
        ...triggerForm,
        cooldown_seconds: Number(triggerForm.cooldown_seconds) || 0,
        chance: Number(triggerForm.chance) || 100,
      });
      setTriggerForm({
        trigger_text: '',
        match_type: 'exact',
        response: '',
        response_type: 'text',
        cooldown_seconds: 0,
        chance: 100,
        enabled: true,
      });
      return { output: `Created ${result.created} trigger copies.` };
    });
  }

  async function toggleTrigger(trigger) {
    await updateGlobalTrigger(trigger.guild_id, trigger.id, { enabled: !trigger.enabled });
    toast('Trigger updated');
    setTriggers(await fetchGlobalTriggers());
  }

  async function removeTrigger(trigger) {
    if (!confirm(`Delete "${trigger.trigger_text}" from ${trigger.guild_name || trigger.guild_id}?`)) return;
    await deleteGlobalTrigger(trigger.guild_id, trigger.id);
    toast('Trigger deleted');
    setTriggers(await fetchGlobalTriggers());
  }

  async function toggleCommand(command) {
    await run(`/${command.name} ${command.all_enabled ? 'disabled' : 'enabled'} globally`, async () => {
      const result = await updateGlobalCommand(command.name, { enabled: !command.all_enabled });
      return { output: `Updated ${result.updated} server settings.` };
    });
  }

  async function cloneCommand(command) {
    if (!confirm(`Install /${command.name} to every server? Servers with /${command.name} will be overwritten.`)) return;
    await run(`Clone /${command.name}`, () => cloneCustomCommandToAll(command.id));
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>Global Control</h2>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>Bot-wide status, logs, runtime jobs, registration, and backups.</p>
        </div>
        <button className="btn-ghost" onClick={() => loadAll().catch(e => toast(e.message, 'error'))}>Refresh</button>
      </div>

      {tab === 'Overview' && (
        <>
          <div className="global-grid">
            <div className="card">
              <h3 style={{ fontSize: 15, marginBottom: 12 }}>Overview</h3>
              {!overview ? (
                <p style={{ color: 'var(--muted)' }}>Loading...</p>
              ) : (
                <div className="metric-grid">
                  <div><strong>{overview.counts.guilds}</strong><span>Servers</span></div>
                  <div><strong>{overview.counts.triggers}</strong><span>Triggers</span></div>
                  <div><strong>{overview.counts.custom_commands}</strong><span>Custom Commands</span></div>
                  <div><strong>{overview.counts.timers}</strong><span>Timers</span></div>
                  <div><strong>{overview.counts.listeners}</strong><span>Listeners</span></div>
                  <div><strong>{fmtBytes(overview.database?.size)}</strong><span>Database</span></div>
                </div>
              )}
            </div>

            <div className="card">
              <h3 style={{ fontSize: 15, marginBottom: 12 }}>Processes</h3>
              <div style={{ display: 'grid', gap: 8 }}>
                {(overview?.processes || []).map(proc => (
                  <div key={proc.name} className="process-row">
                    <div>
                      <strong>{proc.name}</strong>
                      <div style={{ color: 'var(--muted)', fontSize: 12 }}>PID {proc.pid || '-'} · Restarts {proc.restarts ?? 0}</div>
                    </div>
                    <StatusBadge status={proc.status} />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <button className="btn-ghost" disabled={!!busy} onClick={() => run('Restart bot', () => runProcessAction('discord-bot', 'restart'))}>Restart Bot</button>
                <button className="btn-ghost" disabled={!!busy} onClick={() => run('Restart panel', () => runProcessAction('panel', 'restart'))}>Restart Panel</button>
                <button className="btn-primary" disabled={!!busy} onClick={() => run('Restart all', () => runProcessAction('all', 'restart'))}>Restart All</button>
              </div>
            </div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 15 }}>Command Registration</h3>
              <button className="btn-primary" disabled={!!busy} onClick={() => run('Register commands', registerAllCommands)}>Register All Servers</button>
            </div>
            <p style={{ color: 'var(--muted)', marginBottom: 8 }}>Push built-in and enabled custom slash commands to every server.</p>
            <OutputBox value={output} />
          </div>
        </>
      )}

      {tab === 'Triggers' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <div>
              <h3 style={{ fontSize: 15 }}>All Triggers</h3>
              <p style={{ color: 'var(--muted)', fontSize: 12 }}>View every trigger across every server. New global triggers are copied to all servers.</p>
            </div>
            <span style={{ color: 'var(--muted)' }}>{triggers.length} total</span>
          </div>

          <div className="card" style={{ background: 'var(--input)', marginBottom: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px 150px 90px 90px auto', gap: 8, alignItems: 'end' }}>
              <div>
                <label>Trigger Text</label>
                <input value={triggerForm.trigger_text} onChange={e => setTriggerForm(f => ({ ...f, trigger_text: e.target.value }))} placeholder="hello bot" />
              </div>
              <div>
                <label>Match</label>
                <select value={triggerForm.match_type} onChange={e => setTriggerForm(f => ({ ...f, match_type: e.target.value }))}>
                  <option value="exact">Exact</option>
                  <option value="contains">Contains</option>
                  <option value="startswith">Starts With</option>
                  <option value="regex">Regex</option>
                </select>
              </div>
              <div>
                <label>Response Type</label>
                <select value={triggerForm.response_type} onChange={e => setTriggerForm(f => ({ ...f, response_type: e.target.value }))}>
                  <option value="text">Text</option>
                  <option value="reply">Reply</option>
                  <option value="embed">Embed</option>
                  <option value="dm">DM</option>
                  <option value="react">React</option>
                  <option value="random">Random</option>
                  <option value="random_reply">Random Reply</option>
                </select>
              </div>
              <div>
                <label>Cooldown</label>
                <input type="number" min="0" value={triggerForm.cooldown_seconds} onChange={e => setTriggerForm(f => ({ ...f, cooldown_seconds: e.target.value }))} />
              </div>
              <div>
                <label>Chance</label>
                <input type="number" min="1" max="100" value={triggerForm.chance} onChange={e => setTriggerForm(f => ({ ...f, chance: e.target.value }))} />
              </div>
              <button className="btn-primary" disabled={!triggerForm.response || !!busy} onClick={saveGlobalTrigger}>Create All</button>
            </div>
            <div style={{ marginTop: 8 }}>
              <label>Response</label>
              <textarea rows={3} value={triggerForm.response} onChange={e => setTriggerForm(f => ({ ...f, response: e.target.value }))} placeholder="Hey {user}!" />
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Server</th>
                  <th>Trigger</th>
                  <th>Match</th>
                  <th>Response</th>
                  <th>Type</th>
                  <th>On</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {triggers.map(trigger => (
                  <tr key={`${trigger.guild_id}-${trigger.id}`}>
                    <td>{trigger.guild_name || trigger.guild_id}</td>
                    <td style={{ fontFamily: 'monospace' }}>{trigger.trigger_text || '(empty)'}</td>
                    <td><span className={`badge badge-${trigger.match_type}`}>{trigger.match_type}</span></td>
                    <td style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--muted)' }}>{trigger.response}</td>
                    <td>{trigger.response_type}</td>
                    <td>
                      <label className="toggle">
                        <input type="checkbox" checked={Boolean(trigger.enabled)} onChange={() => toggleTrigger(trigger)} />
                        <span className="toggle-slider" />
                      </label>
                    </td>
                    <td><button className="btn-danger" onClick={() => removeTrigger(trigger)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'Commands' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <div>
              <h3 style={{ fontSize: 15 }}>Global Built-in Commands</h3>
              <p style={{ color: 'var(--muted)', fontSize: 12 }}>Toggle built-in commands across every server at once.</p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 10 }}>
            {commands.map(command => (
              <div key={command.name} className="process-row">
                <div>
                  <strong>/{command.name}</strong>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>
                    {command.description} · {command.enabled_count}/{command.guild_count} enabled
                  </div>
                </div>
                <label className="toggle">
                  <input type="checkbox" checked={command.all_enabled} onChange={() => toggleCommand(command)} />
                  <span className="toggle-slider" />
                </label>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'Custom Commands' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <div>
              <h3 style={{ fontSize: 15 }}>All Custom Commands</h3>
              <p style={{ color: 'var(--muted)', fontSize: 12 }}>View custom commands from all servers and clone one command to every server.</p>
            </div>
            <span style={{ color: 'var(--muted)' }}>{customCommands.length} total</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Command</th>
                  <th>Server</th>
                  <th>Description</th>
                  <th>Mode</th>
                  <th>Args</th>
                  <th>Enabled</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {customCommands.map(command => (
                  <tr key={`${command.guild_id}-${command.id}`}>
                    <td style={{ fontFamily: 'monospace' }}>/{command.name}</td>
                    <td>{command.guild_name || command.guild_id}</td>
                    <td style={{ color: 'var(--muted)' }}>{command.description}</td>
                    <td>{command.workflow?.mode || 'blocks'}</td>
                    <td>{command.workflow?.args?.length || 0}</td>
                    <td>{command.enabled ? 'Yes' : 'No'}</td>
                    <td><button className="btn-primary" disabled={!!busy} onClick={() => cloneCommand(command)}>Clone to All</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <OutputBox value={output} />
        </div>
      )}

      {tab === 'Logs' && (
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: 15 }}>Logs</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={logTarget} onChange={e => setLogTarget(e.target.value)} style={{ width: 140 }}>
              <option value="bot">Bot</option>
              <option value="panel">Panel</option>
            </select>
            <button className="btn-ghost" onClick={() => fetchGlobalLogs(logTarget).then(data => setLogs(data.logs || []))}>Reload</button>
          </div>
        </div>
        <div className="logs-grid">
          {logs.map(log => (
            <div key={log.file}>
              <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 6 }}>{log.file}</div>
              <pre className="log-box">{log.content || '(empty)'}</pre>
            </div>
          ))}
        </div>
      </div>
      )}

      {tab === 'Runtime' && (
      <div className="global-grid">
        <div className="card">
          <h3 style={{ fontSize: 15, marginBottom: 12 }}>Runtime</h3>
          <h4 style={{ fontSize: 13, marginBottom: 6 }}>Timers</h4>
          <div className="runtime-list">
            {runtime.timers.length === 0 ? <p style={{ color: 'var(--muted)' }}>No active timers.</p> : runtime.timers.map(timer => (
              <div key={timer.id} className="runtime-row">
                <div>
                  <strong>/{timer.command_name || timer.command_id}</strong>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>{timer.guild_name || timer.guild_id} · {timer.name} · {fmtTime(timer.run_at * 1000)}</div>
                </div>
                <button className="btn-danger" onClick={() => removeTimer(timer.id)}>Cancel</button>
              </div>
            ))}
          </div>
          <h4 style={{ fontSize: 13, margin: '14px 0 6px' }}>Message Listeners</h4>
          <div className="runtime-list">
            {runtime.listeners.length === 0 ? <p style={{ color: 'var(--muted)' }}>No active listeners.</p> : runtime.listeners.map(listener => (
              <div key={listener.id} className="runtime-row">
                <div>
                  <strong>/{listener.command_name || listener.command_id}</strong>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>{listener.guild_name || listener.guild_id} · {listener.name} · expires {listener.expires_at ? fmtTime(listener.expires_at * 1000) : 'never'}</div>
                </div>
                <button className="btn-danger" onClick={() => removeListener(listener.id)}>Cancel</button>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {tab === 'Backups' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ fontSize: 15 }}>Backups</h3>
            <button className="btn-primary" disabled={!!busy} onClick={() => run('Create backup', createBackup)}>Create Backup</button>
          </div>
          <div className="runtime-list">
            {backups.length === 0 ? <p style={{ color: 'var(--muted)' }}>No backups yet.</p> : backups.map(backup => (
              <div key={backup.name} className="runtime-row">
                <div>
                  <strong>{backup.name}</strong>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>{fmtBytes(backup.size)} · {fmtTime(backup.created_at)}</div>
                </div>
              </div>
            ))}
          </div>
          {overview?.addresses?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <h4 style={{ fontSize: 13, marginBottom: 6 }}>Addresses</h4>
              <div style={{ display: 'grid', gap: 4, color: 'var(--muted)', fontSize: 12 }}>
                {overview.addresses.map(addr => (
                  <div key={`${addr.interface}-${addr.address}`}>{addr.interface}: {addr.address}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
