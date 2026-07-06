const BASE = '/api';

function getAuth() {
  return localStorage.getItem('panel_auth');
}

export function saveAuth(password) {
  localStorage.setItem('panel_auth', 'Basic ' + btoa(':' + password));
}

export function clearAuth() {
  localStorage.removeItem('panel_auth');
}

export function isAuthenticated() {
  return Boolean(getAuth());
}

async function request(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const auth = getAuth();
  if (auth) headers['Authorization'] = auth;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    clearAuth();
    window.location.reload();
    throw new Error('Unauthorized');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

const get  = (path)        => request('GET',    path);
const post = (path, body)  => request('POST',   path, body);
const put  = (path, body)  => request('PUT',    path, body);
const del  = (path)        => request('DELETE', path);

// Guilds
export const fetchGuilds      = ()             => get('/guilds');
export const fetchGuild       = (id)           => get(`/guilds/${id}`);
export const updateGuild      = (id, body)     => put(`/guilds/${id}`, body);

// Triggers
export const fetchTriggers    = (guildId)      => get(`/triggers/${guildId}`);
export const createTrigger    = (guildId, b)   => post(`/triggers/${guildId}`, b);
export const updateTrigger    = (guildId, id, b) => put(`/triggers/${guildId}/${id}`, b);
export const deleteTrigger    = (guildId, id)  => del(`/triggers/${guildId}/${id}`);
export const bulkCreateTriggers = (guildId, items) => post(`/triggers/${guildId}/bulk`, items);

// Commands
export const fetchCommands    = (guildId)      => get(`/commands/${guildId}`);
export const updateCommand    = (guildId, name, b) => put(`/commands/${guildId}/${name}`, b);

// Scripts
export const fetchCommandList = ()             => get('/scripts/commands');
export const fetchScript      = (name)         => get(`/scripts/${name}`);
export const saveScript       = (name, source) => put(`/scripts/${name}`, { source });
export const fetchTriggerScript = (id)         => get(`/scripts/triggers/${id}`);
export const saveTriggerScript  = (id, body)   => put(`/scripts/triggers/${id}`, body);

// Fun command lists
export const fetchFunList = (cmd)        => get(`/funlists/${cmd}`);
export const saveFunList  = (cmd, data)  => put(`/funlists/${cmd}`, data);

// Custom command wizard
export const fetchCustomCommands = (guildId) => get(`/custom-commands/${guildId}`);
export const createCustomCommand = (guildId, body) => post(`/custom-commands/${guildId}`, body);
export const updateCustomCommand = (guildId, id, body) => put(`/custom-commands/${guildId}/${id}`, body);
export const deleteCustomCommand = (guildId, id) => del(`/custom-commands/${guildId}/${id}`);
export const registerCustomCommands = (guildId) => post(`/custom-commands/${guildId}/register`, {});

// Global bot-wide controls
export const fetchGlobalOverview = () => get('/global/overview');
export const fetchGlobalLogs = (target, lines = 200) => get(`/global/logs/${target}?lines=${lines}`);
export const fetchGlobalRuntime = () => get('/global/runtime');
export const deleteGlobalTimer = (id) => del(`/global/runtime/timers/${id}`);
export const deleteGlobalListener = (id) => del(`/global/runtime/listeners/${id}`);
export const runProcessAction = (name, action) => post(`/global/process/${name}/${action}`, {});
export const registerAllCommands = () => post('/global/register-commands', {});
export const fetchBackups = () => get('/global/backups');
export const createBackup = () => post('/global/backups', {});
export const fetchGlobalTriggers = () => get('/global/triggers');
export const createGlobalTrigger = (body) => post('/global/triggers/all', body);
export const updateGlobalTrigger = (guildId, id, body) => put(`/global/triggers/${guildId}/${id}`, body);
export const deleteGlobalTrigger = (guildId, id) => del(`/global/triggers/${guildId}/${id}`);
export const fetchGlobalCommands = () => get('/global/commands');
export const updateGlobalCommand = (name, body) => put(`/global/commands/${name}/all`, body);
export const fetchGlobalCustomCommands = () => get('/global/custom-commands');
export const cloneCustomCommandToAll = (id) => post(`/global/custom-commands/${id}/clone-all`, {});
