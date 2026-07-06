import React from 'react';

const giveawayExample = `if event["type"] == "command":
    prize = args.get("prize", "Mystery Prize")
    duration = args.get("duration", "1d")

    set_var("entrants", [])
    send(f"Giveaway started for **{prize}**!", buttons=[button("Enter", "enter", "success")])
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
        send(f"Winner: <@{winner}>!")
    else:
        send("Giveaway ended with no entrants.")`;

const guessNumberExample = `if event["type"] == "command":
    answer = random_int(1, 100)
    set_var("answer", answer)
    listen_for_messages(channel["id"], "guess", timeout="10m")
    send("Guess a number from 1 to 100.")

elif event["type"] == "message" and event["name"] == "guess":
    try:
        guess = int(event["content"])
    except:
        pass
    else:
        answer = get_var("answer")
        if guess == answer:
            send(f"{user['mention']} got it!")
            stop_listening(event["listener_id"])
        elif guess < answer:
            reply("Higher.")
        else:
            reply("Lower.")`;

const mathRaceExample = `if event["type"] == "command":
    a = random_int(10, 99)
    b = random_int(10, 99)
    set_var("answer", str(a + b))
    listen_for_messages(channel["id"], "math", timeout="2m")
    send(f"First to solve: {a} + {b}")

elif event["type"] == "message" and event["name"] == "math":
    if event["content"].strip() == get_var("answer"):
        send(f"{user['mention']} wins!")
        stop_listening(event["listener_id"])`;

function CodeBlock({ children }) {
  return (
    <pre className="docs-code">
      <code>{children}</code>
    </pre>
  );
}

function Section({ title, children }) {
  return (
    <section className="docs-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export default function Docs({ onBack }) {
  return (
    <div className="docs-page">
      <div className="docs-top">
        <div>
          <h1>Command Wizard Docs</h1>
          <p>Build custom Discord commands with Python, buttons, timers, saved variables, and chat listeners.</p>
        </div>
        <button className="btn-primary" onClick={onBack}>Back to Admin</button>
      </div>

      <div className="docs-layout">
        <aside className="docs-nav">
          <a href="#events">Events</a>
          <a href="#helpers">Helpers</a>
          <a href="#giveaway">Giveaway</a>
          <a href="#guess-number">Guess Number</a>
          <a href="#math-race">Math Race</a>
          <a href="#notes">Notes</a>
        </aside>

        <main className="docs-content">
          <Section title="Events">
            <p>Every script runs because something happened. Branch on <code>event["type"]</code> to decide what the command should do.</p>
            <div className="docs-grid">
              <div><strong>command</strong><span>Someone ran the slash command.</span></div>
              <div><strong>button</strong><span>Someone pressed a custom command button.</span></div>
              <div><strong>message</strong><span>A chat listener caught a Discord message.</span></div>
              <div><strong>timer</strong><span>A scheduled wakeup fired later.</span></div>
            </div>
          </Section>

          <Section title="Helpers">
            <p>These are available inside Python mode.</p>
            <CodeBlock>{`send(content, buttons=[], embeds=[], ephemeral=False)
reply(content, buttons=[], embeds=[], ephemeral=False, message_id=None)
dm(user_id_or_mention, content)
send_to_channel(channel_id, content)

button(label, id=None, style="primary")
embed(title="", description="", color="#5865F2", fields=[])

schedule("1d", "event_name", data={})
cancel_timer(timer_id=None, event=None)
listen_for_messages(channel_id, "event_name", timeout="10m", user_id=None, data={})
stop_listening(listener_id=None, event=None)

get_var(key, default=None)
set_var(key, value)
append_var(key, value)
remove_var(key, value)
increment_var(key, amount=1)
delete_var(key)

random_choice(list)
random_int(minimum, maximum)`}</CodeBlock>
          </Section>

          <Section title="Variables">
            <p>The script gets these context variables.</p>
            <CodeBlock>{`user      # current user: id, username, tag, mention
member    # server member info: display_name, nickname, roles
server    # current server: id, name
channel   # current channel: id, name, mention
message   # source message when available
args      # slash command inputs, like args["prize"]
event     # event payload: type, name, button_id, content, data, listener_id, timer_id`}</CodeBlock>
          </Section>

          <Section title="Giveaway">
            <p>Tracks entrants from a button, waits one day, then picks a winner.</p>
            <CodeBlock>{giveawayExample}</CodeBlock>
          </Section>

          <Section title="Guess The Number">
            <p>Starts a chat listener and replies higher/lower until someone wins or the listener times out.</p>
            <CodeBlock>{guessNumberExample}</CodeBlock>
          </Section>

          <Section title="Math Race">
            <p>First person to type the right answer wins.</p>
            <CodeBlock>{mathRaceExample}</CodeBlock>
          </Section>

          <Section title="Notes">
            <ul className="docs-list">
              <li>Timers and listeners are saved in SQLite, so they survive PM2 restarts.</li>
              <li>Durations can be strings like <code>10s</code>, <code>5m</code>, <code>2h</code>, or <code>1d</code>.</li>
              <li>Powerful actions like role changes, deletes, timeouts, kicks, and bans require the user running the action to have the matching Discord permission.</li>
              <li>Scripts are trusted admin scripts. Keep them for people you trust with the bot panel.</li>
            </ul>
          </Section>
        </main>
      </div>
    </div>
  );
}
