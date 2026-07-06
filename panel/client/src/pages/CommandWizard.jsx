import React, { useEffect, useMemo, useState } from 'react';
import {
  createCustomCommand,
  deleteCustomCommand,
  fetchCustomCommands,
  registerCustomCommands,
  updateCustomCommand,
} from '../api';
import { useToast } from '../App';

const EMPTY_ACTION = { type: 'message', content: '', options: [] };
const EMPTY_FORM = {
  name: '',
  description: '',
  enabled: true,
  workflow: { version: 1, mode: 'blocks', args: [], start: { ...EMPTY_ACTION }, buttons: [], python: { script: '' } },
};

const PYTHON_EXAMPLE = `# Messaging: send, reply, dm, send_to_channel
# UI: button, embed
# Utility: random_choice, random_int, get_var, set_var, append_var, remove_var, increment_var, delete_var
# Events: schedule, cancel_timer, listen_for_messages, stop_listening
# Moderation: give_role, remove_role, timeout, kick, ban
# Message tools: react, edit_message, delete_message, pin, unpin
# Variables: user, member, server, channel, message, event, args

if event["type"] == "command":
    prize = args.get("prize", "Mystery prize")
    duration = args.get("duration", "1d")
    set_var("entrants", [])
    send(f"Giveaway started for {prize}!", buttons=[button("Enter", "enter", "success")])
    schedule(duration, "end_giveaway", data={"prize": prize})

elif event["type"] == "button" and event["button_id"] == "enter":
    entrants = get_var("entrants", [])
    if user["id"] not in entrants:
        entrants.append(user["id"])
        set_var("entrants", entrants)
    reply("You entered!", ephemeral=True)

elif event["type"] == "timer" and event["name"] == "end_giveaway":
    entrants = get_var("entrants", [])
    winner = random_choice(entrants)
    if winner:
        send(f"Winner: <@{winner}> for {event['data']['prize']}!")
    else:
        send("Giveaway ended with no entrants.")

elif event["type"] == "message" and event["name"] == "guess":
    if event["content"].strip().lower() == get_var("answer"):
        send(f"{user['mention']} got it!")
        stop_listening(event["listener_id"])
else:
    pass`;

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function normalizeName(value) {
  return value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').replace(/^[^a-z0-9]+/, '').slice(0, 32);
}

function normalizeArgName(value) {
  return value.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '').replace(/^[^a-z0-9]+/, '').slice(0, 32);
}

function splitQuoted(line) {
  const match = line.match(/"([^"]*)"/);
  return match ? match[1] : '';
}

function parseAction(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('reply ')) return { type: 'reply', content: splitQuoted(trimmed), options: [] };
  if (trimmed.startsWith('random ')) {
    const raw = trimmed.slice('random '.length);
    const options = raw.split('|').map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    return { type: 'random', content: '', options };
  }
  if (trimmed.startsWith('send random ')) {
    const raw = trimmed.slice('send random '.length);
    const options = raw.split('|').map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    return { type: 'random', content: '', options };
  }
  if (trimmed.startsWith('send ')) return { type: 'message', content: splitQuoted(trimmed), options: [] };
  return { type: 'message', content: trimmed.replace(/^"|"$/g, ''), options: [] };
}

function parseSimpleScript(script) {
  const lines = script.split('\n').map(line => line.trim()).filter(Boolean);
  const next = JSON.parse(JSON.stringify(EMPTY_FORM.workflow));
  next.mode = 'blocks';
  let activeButton = null;

  for (const line of lines) {
    if (line.startsWith('button ')) {
      const label = splitQuoted(line);
      activeButton = {
        id: normalizeName(label) || uid(),
        label: label || 'Button',
        style: 'primary',
        action: { ...EMPTY_ACTION },
      };
      next.buttons.push(activeButton);
      continue;
    }

    if (activeButton) activeButton.action = parseAction(line);
    else next.start = parseAction(line);
  }

  next.buttons = next.buttons.slice(0, 5);
  return next;
}

function actionSummary(action) {
  if (action.type === 'random') return `random: ${(action.options || []).join(' | ')}`;
  return `${action.type}: ${action.content}`;
}

function ActionEditor({ action, onChange }) {
  const set = (patch) => onChange({ ...action, ...patch });
  const optionsText = (action.options || []).join('\n');

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div>
        <label>Action</label>
        <select value={action.type} onChange={e => set({ type: e.target.value })}>
          <option value="message">Send message</option>
          <option value="reply">Reply</option>
          <option value="random">Pick random</option>
        </select>
      </div>

      {action.type === 'random' ? (
        <div>
          <label>Random Options</label>
          <textarea
            rows={4}
            value={optionsText}
            onChange={e => set({ options: e.target.value.split('\n').map(s => s.trim()).filter(Boolean), content: '' })}
            placeholder={'Option one\nOption two\nOption three'}
          />
        </div>
      ) : (
        <div>
          <label>Message</label>
          <textarea
            rows={3}
            value={action.content || ''}
            onChange={e => set({ content: e.target.value, options: [] })}
            placeholder="Hello {user}"
          />
        </div>
      )}
    </div>
  );
}

function ButtonEditor({ button, onChange, onRemove }) {
  const set = (patch) => onChange({ ...button, ...patch });

  return (
    <div className="card" style={{ background: 'var(--surface2)', padding: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px auto', gap: 8, alignItems: 'end', marginBottom: 10 }}>
        <div>
          <label>Button Label</label>
          <input
            value={button.label}
            onChange={e => set({ label: e.target.value, id: normalizeName(e.target.value) || button.id })}
            placeholder="Option A"
          />
        </div>
        <div>
          <label>Style</label>
          <select value={button.style} onChange={e => set({ style: e.target.value })}>
            <option value="primary">Primary</option>
            <option value="secondary">Secondary</option>
            <option value="success">Success</option>
            <option value="danger">Danger</option>
          </select>
        </div>
        <button className="btn-danger" onClick={onRemove}>Remove</button>
      </div>
      <ActionEditor action={button.action} onChange={action => set({ action })} />
    </div>
  );
}

function ArgumentEditor({ arg, onChange, onRemove }) {
  const set = (patch) => onChange({ ...arg, ...patch });

  return (
    <div className="card" style={{ background: 'var(--surface2)', padding: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 120px 90px 1fr auto', gap: 8, alignItems: 'end' }}>
        <div>
          <label>Name</label>
          <input
            value={arg.name}
            onChange={e => set({ name: normalizeArgName(e.target.value) })}
            placeholder="prize"
          />
        </div>
        <div>
          <label>Description</label>
          <input
            value={arg.description}
            onChange={e => set({ description: e.target.value })}
            placeholder="Prize to give away"
          />
        </div>
        <div>
          <label>Type</label>
          <select value={arg.type} onChange={e => set({ type: e.target.value, defaultValue: '' })}>
            <option value="string">String</option>
            <option value="integer">Integer</option>
            <option value="number">Number</option>
            <option value="boolean">Boolean</option>
            <option value="user">User</option>
            <option value="channel">Channel</option>
            <option value="role">Role</option>
          </select>
        </div>
        <label style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 7, color: 'var(--text)', textTransform: 'none', letterSpacing: 0 }}>
          <input
            type="checkbox"
            checked={Boolean(arg.required)}
            onChange={e => set({ required: e.target.checked })}
            style={{ width: 16 }}
          />
          Required
        </label>
        <div>
          <label>Default</label>
          {arg.type === 'boolean' ? (
            <select
              value={arg.defaultValue === true ? 'true' : arg.defaultValue === false ? 'false' : ''}
              onChange={e => set({ defaultValue: e.target.value === '' ? null : e.target.value === 'true' })}
              disabled={arg.required}
            >
              <option value="">None</option>
              <option value="true">True</option>
              <option value="false">False</option>
            </select>
          ) : (
            <input
              value={arg.defaultValue ?? ''}
              onChange={e => set({ defaultValue: e.target.value })}
              placeholder={arg.required || ['user', 'channel', 'role'].includes(arg.type) ? '' : 'optional'}
              disabled={arg.required || ['user', 'channel', 'role'].includes(arg.type)}
            />
          )}
        </div>
        <button className="btn-danger" onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}

export default function CommandWizard({ guildId }) {
  const toast = useToast();
  const [commands, setCommands] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [script, setScript] = useState('send "Choose one:"\nbutton "One":\n  send random "Apple" | "Banana" | "Pear"\nbutton "Two":\n  reply "You picked two, {user}!"');

  const selected = useMemo(() => commands.find(c => c.id === selectedId), [commands, selectedId]);

  async function load() {
    const rows = await fetchCustomCommands(guildId);
    setCommands(rows);
    if (!selectedId && rows[0]) {
      setSelectedId(rows[0].id);
      setForm({
        name: rows[0].name,
        description: rows[0].description,
        enabled: rows[0].enabled,
        workflow: rows[0].workflow,
      });
    }
  }

  useEffect(() => {
    setCommands([]);
    setSelectedId(null);
    setForm(EMPTY_FORM);
    load().catch(e => toast(e.message, 'error'));
  }, [guildId]);

  function selectCommand(command) {
    setSelectedId(command.id);
    setForm({
      name: command.name,
      description: command.description,
      enabled: command.enabled,
      workflow: command.workflow,
    });
  }

  function newCommand() {
    setSelectedId(null);
    setForm(EMPTY_FORM);
  }

  function setWorkflow(patch) {
    setForm(f => ({ ...f, workflow: { ...f.workflow, ...patch } }));
  }

  function normalizeWorkflow(workflow) {
    const args = (workflow.args || []).map(arg => {
      let defaultValue = arg.defaultValue;
      if (arg.required || ['user', 'channel', 'role'].includes(arg.type) || defaultValue === '') defaultValue = null;
      else if (arg.type === 'integer') defaultValue = defaultValue === null ? null : Number.parseInt(defaultValue, 10);
      else if (arg.type === 'number') defaultValue = defaultValue === null ? null : Number(defaultValue);

      return {
        name: normalizeArgName(arg.name),
        description: arg.description || arg.name || 'Option',
        type: arg.type || 'string',
        required: Boolean(arg.required),
        defaultValue: Number.isNaN(defaultValue) ? null : defaultValue,
      };
    }).filter(arg => arg.name);

    return { version: 1, ...workflow, args };
  }

  async function save() {
    setSaving(true);
    try {
      const body = {
        ...form,
        name: normalizeName(form.name),
        workflow: normalizeWorkflow(form.workflow),
      };

      const saved = selectedId
        ? await updateCustomCommand(guildId, selectedId, body)
        : await createCustomCommand(guildId, body);

      await registerCustomCommands(guildId);
      toast(`/${saved.name} saved and registered`);
      setSelectedId(saved.id);
      await load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selectedId || !confirm(`Delete /${form.name}?`)) return;
    try {
      await deleteCustomCommand(guildId, selectedId);
      await registerCustomCommands(guildId);
      toast('Custom command deleted and commands re-registered');
      setSelectedId(null);
      setForm(EMPTY_FORM);
      await load();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  function addButton() {
    const buttons = form.workflow.buttons || [];
    if (buttons.length >= 5) return toast('Discord allows up to 5 buttons in one row.', 'error');
    setWorkflow({
      buttons: [...buttons, { id: `button-${uid()}`, label: 'New Button', style: 'primary', action: { ...EMPTY_ACTION } }],
    });
  }

  function updateButton(index, button) {
    const buttons = [...(form.workflow.buttons || [])];
    buttons[index] = button;
    setWorkflow({ buttons });
  }

  function removeButton(index) {
    setWorkflow({ buttons: (form.workflow.buttons || []).filter((_, i) => i !== index) });
  }

  function addArg() {
    const args = form.workflow.args || [];
    if (args.length >= 25) return toast('Discord allows up to 25 options on one slash command.', 'error');
    setWorkflow({
      args: [...args, {
        name: `option_${args.length + 1}`,
        description: 'Command option',
        type: 'string',
        required: false,
        defaultValue: '',
      }],
    });
  }

  function updateArg(index, arg) {
    const args = [...(form.workflow.args || [])];
    args[index] = arg;
    setWorkflow({ args });
  }

  function removeArg(index) {
    setWorkflow({ args: (form.workflow.args || []).filter((_, i) => i !== index) });
  }

  function applyScript() {
    try {
      setWorkflow(parseSimpleScript(script));
      toast('Script applied to blocks');
    } catch (e) {
      toast('Could not parse that script.', 'error');
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>Command Wizard</h2>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>Build server-specific slash commands with messages, buttons, and random answers.</p>
        </div>
        <button className="btn-primary" onClick={newCommand}>New Command</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 16 }}>
        <div className="card" style={{ padding: 12, alignSelf: 'start' }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Custom Commands</div>
          {commands.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>No custom commands yet.</p>
          ) : commands.map(command => (
            <button
              key={command.id}
              onClick={() => selectCommand(command)}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                background: selectedId === command.id ? 'var(--accent)' : 'transparent',
                color: selectedId === command.id ? '#fff' : 'var(--text)',
                borderRadius: 4,
                padding: '7px 10px',
                marginBottom: 3,
              }}
            >
              /{command.name}
              {!command.enabled && <span style={{ opacity: 0.7 }}> disabled</span>}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr auto', gap: 10, alignItems: 'end' }}>
              <div>
                <label>Command Name</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: normalizeName(e.target.value) }))} placeholder="snack" />
              </div>
              <div>
                <label>Description</label>
                <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Pick a snack" />
              </div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 7, color: 'var(--text)', textTransform: 'none', letterSpacing: 0 }}>
                <input type="checkbox" checked={form.enabled} onChange={e => setForm(f => ({ ...f, enabled: e.target.checked }))} style={{ width: 16 }} />
                Enabled
              </label>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ fontSize: 15 }}>Slash Inputs</h3>
                <p style={{ color: 'var(--muted)', fontSize: 12 }}>Available in Python as <code>args["name"]</code>.</p>
              </div>
              <button className="btn-ghost" onClick={addArg}>Add Input</button>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {(form.workflow.args || []).map((arg, index) => (
                <ArgumentEditor
                  key={`${arg.name}-${index}`}
                  arg={arg}
                  onChange={next => updateArg(index, next)}
                  onRemove={() => removeArg(index)}
                />
              ))}
              {(!form.workflow.args || form.workflow.args.length === 0) && (
                <p style={{ color: 'var(--muted)' }}>No inputs. The command will run as /{form.name || 'command'}.</p>
              )}
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <button
                className={form.workflow.mode !== 'python' ? 'btn-primary' : 'btn-ghost'}
                onClick={() => setWorkflow({ mode: 'blocks' })}
              >
                Blocks
              </button>
              <button
                className={form.workflow.mode === 'python' ? 'btn-primary' : 'btn-ghost'}
                onClick={() => setWorkflow({
                  mode: 'python',
                  python: { script: form.workflow.python?.script || PYTHON_EXAMPLE },
                })}
              >
                Python
              </button>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              Python scripts are trusted admin scripts. They run on the Raspberry Pi with a short timeout.
            </p>
          </div>

          {form.workflow.mode === 'python' ? (
            <div className="card">
              <h3 style={{ fontSize: 15, marginBottom: 10 }}>Python Script</h3>
              <textarea
                rows={18}
                value={form.workflow.python?.script || ''}
                onChange={e => setWorkflow({ python: { script: e.target.value } })}
                spellCheck={false}
                style={{ fontFamily: 'monospace', fontSize: 13 }}
              />
              <div className="card" style={{ background: 'var(--input)', marginTop: 10, padding: 12 }}>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Use <code>schedule("1d", "end")</code> for timers and <code>listen_for_messages(channel["id"], "guess", timeout="10m")</code> for chat games.
                  Slash inputs are available with <code>args.get("prize")</code>.
                  Branch on <code>event["type"]</code>: <code>command</code>, <code>button</code>, <code>message</code>, or <code>timer</code>.
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="card">
                <h3 style={{ fontSize: 15, marginBottom: 10 }}>When /{form.name || 'command'} Runs</h3>
                <ActionEditor action={form.workflow.start} onChange={start => setWorkflow({ start })} />
              </div>

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ fontSize: 15 }}>Buttons</h3>
                  <button className="btn-ghost" onClick={addButton}>Add Button</button>
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {(form.workflow.buttons || []).map((button, index) => (
                    <ButtonEditor
                      key={button.id}
                      button={button}
                      onChange={next => updateButton(index, next)}
                      onRemove={() => removeButton(index)}
                    />
                  ))}
                  {(!form.workflow.buttons || form.workflow.buttons.length === 0) && (
                    <p style={{ color: 'var(--muted)' }}>No buttons. The command will only send the first response.</p>
                  )}
                </div>
              </div>
            </>
          )}

          {form.workflow.mode !== 'python' && (
            <div className="card">
              <h3 style={{ fontSize: 15, marginBottom: 8 }}>Simple Text Mode</h3>
              <textarea rows={7} value={script} onChange={e => setScript(e.target.value)} />
              <button className="btn-ghost" style={{ marginTop: 10 }} onClick={applyScript}>Apply to Blocks</button>
            </div>
          )}

          <div className="card" style={{ background: 'var(--input)' }}>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>Preview</h3>
            {form.workflow.mode === 'python' ? (
              <p style={{ color: 'var(--muted)' }}>Python mode preview runs in Discord after save.</p>
            ) : (
              <>
                <p style={{ color: 'var(--muted)', marginBottom: 8 }}>{actionSummary(form.workflow.start)}</p>
                {(form.workflow.buttons || []).map(button => (
                  <div key={button.id} style={{ fontSize: 13, marginBottom: 4 }}>
                    <strong>{button.label}</strong>: {actionSummary(button.action)}
                  </div>
                ))}
              </>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <button className="btn-danger" onClick={remove} disabled={!selected}>Delete</button>
            <button className="btn-primary" onClick={save} disabled={saving || !form.name || !form.description}>
              {saving ? 'Saving...' : 'Save & Register'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
