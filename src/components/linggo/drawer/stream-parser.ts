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

    let nlIdx: number;
    while ((nlIdx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line) continue;
      try {
        const parsedEvt = JSON.parse(line) as AgentStreamEvent;
        onEvent(parsedEvt);
      } catch {
        // ignore malformed NDJSON chunk
      }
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
