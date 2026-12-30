import type { AgentStreamEvent } from '../types';

export async function readNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (evt: AgentStreamEvent) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let pos = 0;
    let nlIdx: number;
    while ((nlIdx = buffer.indexOf('\n', pos)) !== -1) {
      const line = buffer.slice(pos, nlIdx).trim();
      pos = nlIdx + 1;
      if (!line) continue;
      try {
        const parsedEvt = JSON.parse(line) as AgentStreamEvent;
        onEvent(parsedEvt);
      } catch {
        // ignore malformed NDJSON chunk
      }
    }
    if (pos > 0) {
      buffer = buffer.slice(pos);
    }
  }

  const tail = (buffer + decoder.decode()).trim();
  if (tail) {
    try {
      onEvent(JSON.parse(tail) as AgentStreamEvent);
    } catch {
      // ignore trailing incomplete NDJSON chunk
    }
  }
}
