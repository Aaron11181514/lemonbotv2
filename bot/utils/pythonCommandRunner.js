const { spawn } = require('child_process');

const PYTHON_WRAPPER = String.raw`
import json
import random
import sys
import traceback

payload = json.load(sys.stdin)
script = payload.get("script", "")
context = payload.get("context", {})
response = None
actions = []
timers = []
listeners = []
state = dict(context.get("vars", {}))
state_updates = {}

def button(label, id=None, style="primary"):
    clean_id = id or str(label).lower().replace(" ", "-")
    return {
        "label": str(label)[:80],
        "id": str(clean_id)[:24],
        "style": style if style in ("primary", "secondary", "success", "danger") else "primary",
    }

def embed(title="", description="", color="#5865F2", fields=None, footer="", image="", thumbnail=""):
    return {
        "title": str(title)[:256],
        "description": str(description)[:4096],
        "color": str(color),
        "fields": list(fields or [])[:25],
        "footer": str(footer)[:2048],
        "image": str(image),
        "thumbnail": str(thumbnail),
    }

def _message_action(kind, content="", buttons=None, embeds=None, ephemeral=False, channel_id=None, user_id=None, message_id=None):
    action = {
        "type": kind,
        "content": str(content),
        "buttons": buttons or [],
        "embeds": embeds or [],
        "ephemeral": bool(ephemeral),
    }
    if channel_id is not None:
        action["channel_id"] = str(channel_id)
    if user_id is not None:
        action["user_id"] = str(user_id).strip("<@!>")
    if message_id is not None:
        action["message_id"] = str(message_id)
    return action

def send(content="", buttons=None, embeds=None, ephemeral=False):
    global response
    response = _message_action("message", content, buttons, embeds, ephemeral)
    actions.append(response)

def reply(content="", buttons=None, embeds=None, ephemeral=False, message_id=None):
    global response
    response = _message_action("reply", content, buttons, embeds, ephemeral, message_id=message_id)
    actions.append(response)

def dm(user_id_or_mention, content="", embeds=None):
    actions.append(_message_action("dm", content, embeds=embeds, user_id=user_id_or_mention))

def send_to_channel(channel_id, content="", buttons=None, embeds=None):
    actions.append(_message_action("channel_message", content, buttons, embeds, False, channel_id=channel_id))

def react(emoji, message_id=None):
    actions.append({ "type": "react", "emoji": str(emoji), "message_id": str(message_id) if message_id else None })

def edit_message(message_id, content="", embeds=None):
    actions.append(_message_action("edit_message", content, embeds=embeds, message_id=message_id))

def delete_message(message_id):
    actions.append({ "type": "delete_message", "message_id": str(message_id) })

def pin(message_id):
    actions.append({ "type": "pin_message", "message_id": str(message_id) })

def unpin(message_id):
    actions.append({ "type": "unpin_message", "message_id": str(message_id) })

def give_role(user_id_or_mention, role_id_or_name):
    actions.append({ "type": "give_role", "user_id": str(user_id_or_mention).strip("<@!>"), "role": str(role_id_or_name) })

def remove_role(user_id_or_mention, role_id_or_name):
    actions.append({ "type": "remove_role", "user_id": str(user_id_or_mention).strip("<@!>"), "role": str(role_id_or_name) })

def timeout(user_id_or_mention, duration_seconds, reason=""):
    actions.append({
        "type": "timeout",
        "user_id": str(user_id_or_mention).strip("<@!>"),
        "duration_seconds": int(duration_seconds),
        "reason": str(reason),
    })

def kick(user_id_or_mention, reason=""):
    actions.append({ "type": "kick", "user_id": str(user_id_or_mention).strip("<@!>"), "reason": str(reason) })

def ban(user_id_or_mention, reason=""):
    actions.append({ "type": "ban", "user_id": str(user_id_or_mention).strip("<@!>"), "reason": str(reason) })

def schedule(delay, event="timer", data=None):
    timer = {
        "delay": delay,
        "name": str(event)[:80],
        "data": data or {},
    }
    timers.append(timer)
    return timer

def cancel_timer(timer_id=None, event=None):
    actions.append({
        "type": "cancel_timer",
        "timer_id": int(timer_id) if timer_id is not None else None,
        "name": str(event)[:80] if event is not None else None,
    })

def listen_for_messages(channel_id=None, event="message", timeout=None, user_id=None, data=None):
    listener = {
        "channel_id": str(channel_id or channel.get("id") or ""),
        "name": str(event)[:80],
        "timeout": timeout,
        "user_id": str(user_id).strip("<@!>") if user_id else None,
        "data": data or {},
    }
    listeners.append(listener)
    return listener

def stop_listening(listener_id=None, event=None):
    actions.append({
        "type": "stop_listener",
        "listener_id": int(listener_id) if listener_id is not None else None,
        "name": str(event)[:80] if event is not None else None,
    })

def random_choice(options):
    values = list(options)
    return random.choice(values) if values else ""

def random_int(minimum, maximum):
    return random.randint(int(minimum), int(maximum))

def get_var(key, default=None):
    return state.get(str(key), default)

def set_var(key, value):
    clean_key = str(key)[:80]
    state[clean_key] = value
    state_updates[clean_key] = value
    return value

def delete_var(key):
    clean_key = str(key)[:80]
    state.pop(clean_key, None)
    state_updates[clean_key] = None

def increment_var(key, amount=1):
    current = get_var(key, 0)
    try:
        current = int(current)
    except Exception:
        current = 0
    return set_var(key, current + int(amount))

def append_var(key, value):
    values = get_var(key, [])
    if not isinstance(values, list):
        values = []
    values.append(value)
    return set_var(key, values)

def remove_var(key, value):
    values = get_var(key, [])
    if not isinstance(values, list):
        values = []
    values = [item for item in values if item != value]
    return set_var(key, values)

user = context.get("user", {})
member = context.get("member", {})
server = context.get("server", {})
channel = context.get("channel", {})
message = context.get("message", {})
args = context.get("args", {})
event = context.get("event", {})

try:
    exec(compile(script, "<custom-command>", "exec"), {
        "__builtins__": __builtins__,
        "button": button,
        "embed": embed,
        "send": send,
        "reply": reply,
        "dm": dm,
        "send_to_channel": send_to_channel,
        "react": react,
        "edit_message": edit_message,
        "delete_message": delete_message,
        "pin": pin,
        "unpin": unpin,
        "give_role": give_role,
        "remove_role": remove_role,
        "timeout": timeout,
        "kick": kick,
        "ban": ban,
        "schedule": schedule,
        "cancel_timer": cancel_timer,
        "listen_for_messages": listen_for_messages,
        "stop_listening": stop_listening,
        "random_choice": random_choice,
        "random_int": random_int,
        "get_var": get_var,
        "set_var": set_var,
        "delete_var": delete_var,
        "increment_var": increment_var,
        "append_var": append_var,
        "remove_var": remove_var,
        "user": user,
        "member": member,
        "server": server,
        "channel": channel,
        "message": message,
        "args": args,
        "event": event,
    }, {})
    if response is None:
        response = { "type": "message", "content": "", "buttons": [], "embeds": [], "ephemeral": False }
    print(json.dumps({
        "ok": True,
        "response": response,
        "actions": actions,
        "timers": timers,
        "listeners": listeners,
        "state_updates": state_updates,
    }))
except Exception:
    print(json.dumps({ "ok": False, "error": traceback.format_exc(limit=3) }))
`;

function runPythonCommand({ script, context, timeoutMs = 3000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-c', PYTHON_WRAPPER], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      child.kill('SIGKILL');
      reject(new Error(`Python script timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    child.stdout.on('data', chunk => {
      stdout += chunk.toString();
      if (stdout.length > 64_000) {
        child.kill('SIGKILL');
      }
    });

    child.stderr.on('data', chunk => {
      stderr += chunk.toString();
    });

    child.on('error', err => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', code => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);

      if (code !== 0) {
        reject(new Error(stderr || `Python exited with code ${code}.`));
        return;
      }

      try {
        const parsed = JSON.parse(stdout.trim());
        if (!parsed.ok) {
          reject(new Error(parsed.error || 'Python script failed.'));
          return;
        }
        resolve({
          response: parsed.response,
          actions: parsed.actions || (parsed.response ? [parsed.response] : []),
          timers: parsed.timers || [],
          listeners: parsed.listeners || [],
          stateUpdates: parsed.state_updates || {},
        });
      } catch (err) {
        reject(new Error(`Python script returned invalid JSON: ${stdout.slice(0, 500)}`));
      }
    });

    child.stdin.end(JSON.stringify({ script, context }));
  });
}

module.exports = { runPythonCommand };
