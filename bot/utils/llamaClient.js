/**
 * Thin client for llama-server's OpenAI-compatible chat completions endpoint.
 *
 * Concurrency gate: MAX_CONCURRENT slots. If all slots are taken,
 * callers get a null response immediately (no queuing) so the Pi
 * never piles up work.
 */

const LLAMA_BASE_URL = process.env.LLAMA_URL || 'http://127.0.0.1:8080';
const MAX_CONCURRENT = 2;
const REQUEST_TIMEOUT_MS = 60_000;

let activeRequests = 0;

/**
 * Returns { text } on success, { busy: true } if at capacity,
 * or throws on hard errors.
 */
async function askLlama(prompt) {
  if (activeRequests >= MAX_CONCURRENT) {
    return { busy: true };
  }

  activeRequests++;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const res = await fetch(`${LLAMA_BASE_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gemma3',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 256,
        temperature: 0.7,
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) throw new Error(`llama-server returned ${res.status}`);

    const json = await res.json();
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Empty response from model');
    return { text };
  } finally {
    activeRequests--;
  }
}

function getActiveRequests() {
  return activeRequests;
}

module.exports = { askLlama, getActiveRequests };
