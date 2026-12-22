const test = require('node:test');
const assert = require('node:assert/strict');
const Rustudio = require('./rustudioBridgeCore');

test('Rustudio bridge uses the verified official Android package and supported project formats', () => {
  assert.equal(Rustudio.PACKAGE_NAME, 'io.github.rippelz.rustudio');
  assert.deepEqual(Rustudio.PROJECT_EXTENSIONS, ['.rbxl', '.rbxlx', '.rbxm', '.rbxmx']);
});

test('validateProjectFile accepts Roblox place and model files', () => {
  for (const name of ['game.rbxl', 'game.rbxlx', 'asset.rbxm', 'asset.rbxmx']) {
    const result = Rustudio.validateProjectFile(name, 1024);
    assert.equal(result.ok, true, name);
    assert.equal(result.filename, name);
  }
});

test('validateProjectFile rejects unsupported types, empty files and files above the mobile limit', () => {
  assert.equal(Rustudio.validateProjectFile('script.lua', 100).code, 'UNSUPPORTED_PROJECT_FORMAT');
  assert.equal(Rustudio.validateProjectFile('world.rbxlx', 0).code, 'EMPTY_FILE');
  assert.equal(Rustudio.validateProjectFile('world.rbxlx', Rustudio.MAX_IMPORT_BYTES + 1).code, 'FILE_TOO_LARGE');
});

test('parseImportResult accepts JSON strings and normalizes native response fields', () => {
  const parsed = Rustudio.parseImportResult(JSON.stringify({
    ok: true, filename: 'world.rbxlx', bytes: 2048, targeted: true,
  }));
  assert.deepEqual(parsed, {
    ok: true, code: 'OK', error: '', filename: 'world.rbxlx',
    bytes: 2048, targeted: true, fallbackChooser: false,
  });
});

test('parseImportResult reports malformed native responses safely', () => {
  assert.equal(Rustudio.parseImportResult('{bad').code, 'INVALID_NATIVE_RESPONSE');
  assert.equal(Rustudio.parseImportResult(null).ok, false);
});
