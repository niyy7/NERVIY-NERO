function consumeSseFrames(buffer = '', chunk = '', flush = false) {
  let combined = String(buffer || '') + String(chunk || '');
  let heldCarriageReturn = false;

  if (!flush && combined.endsWith('\r')) {
    heldCarriageReturn = true;
    combined = combined.slice(0, -1);
  }

  combined = combined.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const pieces = combined.split('\n\n');
  let remainder = pieces.pop() || '';

  if (flush && remainder) {
    pieces.push(remainder);
    remainder = '';
  }
  if (heldCarriageReturn) remainder += '\r';

  return {
    frames: pieces.filter((frame) => frame.trim().length > 0),
    remainder,
  };
}

function parseSseFrame(rawFrame) {
  const event = { event: 'message', data: '', id: null, retry: null };
  const dataLines = [];
  const lines = String(rawFrame || '').split(/\r\n|\r|\n/);

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field === 'event') event.event = value || 'message';
    else if (field === 'data') dataLines.push(value);
    else if (field === 'id' && !value.includes('\0')) event.id = value;
    else if (field === 'retry' && /^\d+$/.test(value)) event.retry = Number(value);
  }

  event.data = dataLines.join('\n');
  return event;
}

if (typeof window !== 'undefined') window.NexusSseParserCore = { consumeSseFrames, parseSseFrame };
if (typeof module !== 'undefined') module.exports = { consumeSseFrames, parseSseFrame };
