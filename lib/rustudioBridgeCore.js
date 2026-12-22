(function initRustudioBridgeCore(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NexusRustudioBridgeCore = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function buildRustudioBridgeCore() {
  const PACKAGE_NAME = 'io.github.rippelz.rustudio';
  const OFFICIAL_MOBILE_URL = 'https://web.rustudio.org/mobile';
  const OFFICIAL_WEB_URL = 'https://web.rustudio.org';
  const PROJECT_EXTENSIONS = ['.rbxl', '.rbxlx', '.rbxm', '.rbxmx'];
  const MAX_IMPORT_BYTES = 24 * 1024 * 1024;

  function getExtension(filename) {
    const name = String(filename || '').trim().toLowerCase();
    const dot = name.lastIndexOf('.');
    return dot >= 0 ? name.slice(dot) : '';
  }

  function validateProjectFile(filename, sizeBytes, maxBytes = MAX_IMPORT_BYTES) {
    const name = String(filename || '').trim();
    const extension = getExtension(name);
    const size = Number(sizeBytes);
    if (!name || !PROJECT_EXTENSIONS.includes(extension)) {
      return {
        ok: false,
        code: 'UNSUPPORTED_PROJECT_FORMAT',
        error: 'Selecione um projeto .rbxl, .rbxlx, .rbxm ou .rbxmx.',
      };
    }
    if (!Number.isFinite(size) || size <= 0) {
      return { ok: false, code: 'EMPTY_FILE', error: 'O arquivo selecionado está vazio ou inválido.' };
    }
    if (size > maxBytes) {
      return {
        ok: false,
        code: 'FILE_TOO_LARGE',
        error: `O envio direto aceita até ${Math.floor(maxBytes / 1024 / 1024)} MB. Abra arquivos maiores pelo próprio Rustudio.`,
      };
    }
    return { ok: true, filename: name, extension, sizeBytes: size };
  }

  function parseImportResult(raw) {
    let value = raw;
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch {
        return { ok: false, code: 'INVALID_NATIVE_RESPONSE', error: 'Resposta inválida do conector Android.' };
      }
    }
    if (!value || typeof value !== 'object') {
      return { ok: false, code: 'INVALID_NATIVE_RESPONSE', error: 'O conector Android não retornou um resultado.' };
    }
    return {
      ok: Boolean(value.ok),
      code: String(value.code || (value.ok ? 'OK' : 'RUSTUDIO_IMPORT_FAILED')),
      error: String(value.error || ''),
      filename: String(value.filename || ''),
      bytes: Number(value.bytes || 0),
      targeted: Boolean(value.targeted),
      fallbackChooser: Boolean(value.fallbackChooser),
    };
  }

  return {
    PACKAGE_NAME,
    OFFICIAL_MOBILE_URL,
    OFFICIAL_WEB_URL,
    PROJECT_EXTENSIONS: PROJECT_EXTENSIONS.slice(),
    MAX_IMPORT_BYTES,
    getExtension,
    validateProjectFile,
    parseImportResult,
  };
}));
