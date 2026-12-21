import { redactSensitiveText } from '../config/env.js';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: 'nexus-core';
  event: string;
  requestId?: string;
  meta?: Record<string, unknown>;
}

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (/pass|secret|token|key|auth|cookie/i.test(key)) {
      out[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      out[key] = redactSensitiveText(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export function emitStructuredLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>,
  requestId?: string,
): StructuredLogEntry {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'nexus-core',
    event,
    ...(requestId ? { requestId } : {}),
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  if (process.env.NODE_ENV !== 'test') {
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else console.log(line);
  }
  return entry;
}
