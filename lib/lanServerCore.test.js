const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const LanCore = require('./lanServerCore');

test('isPrivateLanIpv4 and isPrivateLanHostname classify RFC1918 vs public/link-local IPs accurately', () => {
  assert.equal(LanCore.isPrivateLanIpv4('192.168.1.42'), true);
  assert.equal(LanCore.isPrivateLanIpv4('::ffff:192.168.0.15'), true);
  assert.equal(LanCore.isPrivateLanIpv4('10.20.30.40'), true);
  assert.equal(LanCore.isPrivateLanIpv4('172.16.0.5'), true);
  assert.equal(LanCore.isPrivateLanIpv4('172.31.255.10'), true);

  assert.equal(LanCore.isPrivateLanIpv4('172.15.0.1'), false);
  assert.equal(LanCore.isPrivateLanIpv4('172.32.0.1'), false);
  assert.equal(LanCore.isPrivateLanIpv4('169.254.169.254'), false);
  assert.equal(LanCore.isPrivateLanIpv4('8.8.8.8'), false);
  assert.equal(LanCore.isPrivateLanIpv4('127.0.0.1'), false);

  assert.equal(LanCore.isPrivateLanHostname('localhost'), true);
  assert.equal(LanCore.isPrivateLanHostname('127.0.0.1'), true);
  assert.equal(LanCore.isPrivateLanHostname('192.168.100.22'), true);
  assert.equal(LanCore.isPrivateLanHostname('evil.example.com'), false);
});

test('discoverLanUrls prefers Wi-Fi/Ethernet non-virtual interfaces and omits loopbacks/virtuals from priority', () => {
  const mockIfaces = {
    lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    docker0: [{ address: '172.17.0.1', family: 'IPv4', internal: false }],
    wlan0: [{ address: '192.168.1.88', family: 'IPv4', internal: false }],
    eth0: [{ address: '10.0.0.12', family: 'IPv4', internal: false }],
    utun0: [{ address: '169.254.10.1', family: 'IPv4', internal: false }],
  };
  const urls = LanCore.discoverLanUrls(mockIfaces, 3000, 'http');
  assert.equal(urls.length, 3);
  assert.equal(urls[0].ip, '10.0.0.12');
  assert.equal(urls[1].ip, '192.168.1.88');
  assert.equal(urls[0].url, 'http://10.0.0.12:3000');
  assert.equal(urls[2].isVirtual, true);
});

test('generatePairingCode and verifyPairingCode validate codes cleanly in constant time', () => {
  const code = LanCore.generatePairingCode();
  assert.match(code, /^\d{6}$/);
  assert.equal(LanCore.verifyPairingCode(code, code), true);
  assert.equal(LanCore.verifyPairingCode(code, ` ${code.slice(0, 3)}-${code.slice(3)} `), true);
  assert.equal(LanCore.verifyPairingCode(code, '000000'), code === '000000');
  assert.equal(LanCore.verifyPairingCode(code, ''), false);
  assert.equal(LanCore.verifyPairingCode('', ''), false);
});

test('readLanConfig, updateLanConfig, and checkLanAccessPolicy enforce safe Wi-Fi controls', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-lan-test-'));
  try {
    const initial = LanCore.readLanConfig(tmpDir, { isServerless: false });
    assert.equal(initial.wifiEnabled, true);
    assert.equal(initial.requirePairing, true);
    assert.match(initial.pairingCode, /^\d{6}$/);

    // Loopback is always allowed without pairing
    const localCheck = LanCore.checkLanAccessPolicy({ config: initial, peerIp: '127.0.0.1', isPaired: false });
    assert.equal(localCheck.allowed, true);
    assert.equal(localCheck.isLanClient, false);

    // Unpaired Wi-Fi phone is gated
    const unpairedPhone = LanCore.checkLanAccessPolicy({ config: initial, peerIp: '::ffff:192.168.1.44', isPaired: false });
    assert.equal(unpairedPhone.allowed, false);
    assert.equal(unpairedPhone.statusCode, 403);
    assert.equal(unpairedPhone.pairingRequired, true);

    // Paired Wi-Fi phone is allowed
    const pairedPhone = LanCore.checkLanAccessPolicy({ config: initial, peerIp: '192.168.1.44', isPaired: true });
    assert.equal(pairedPhone.allowed, true);
    assert.equal(pairedPhone.isLanClient, true);

    // Rotating PIN & disabling Wi-Fi blocks even paired phones
    const updated = LanCore.updateLanConfig(tmpDir, { wifiEnabled: false, rotateCode: true }, { isServerless: false });
    assert.equal(updated.wifiEnabled, false);
    assert.match(updated.pairingCode, /^\d{6}$/);

    const blockedPhone = LanCore.checkLanAccessPolicy({ config: updated, peerIp: '192.168.1.44', isPaired: true });
    assert.equal(blockedPhone.allowed, false);
    assert.equal(blockedPhone.statusCode, 403);
    assert.equal(blockedPhone.pairingRequired, false);

    assert.equal(initial.lanOnlyStrict, true);
    const relaxed = LanCore.updateLanConfig(tmpDir, { lanOnlyStrict: false }, { isServerless: false });
    assert.equal(relaxed.lanOnlyStrict, false);

    // Other authenticated users physically on local Node loopback can manage their own Wi-Fi server
    assert.equal(LanCore.canManageLanHost({ user: { id: 'u2' }, peerIp: '127.0.0.1', isCreator: false, isServerless: false }), true);
    // Remote LAN peers (not Creator) cannot alter host Wi-Fi settings
    assert.equal(LanCore.canManageLanHost({ user: { id: 'u2' }, peerIp: '192.168.1.44', isCreator: false, isServerless: false }), false);
    // Serverless cannot be managed by non-creator
    assert.equal(LanCore.canManageLanHost({ user: { id: 'u2' }, peerIp: '127.0.0.1', isCreator: false, isServerless: true }), false);
    // Creator retains control everywhere
    assert.equal(LanCore.canManageLanHost({ user: { id: 'c1' }, peerIp: '192.168.1.44', isCreator: true, isServerless: true }), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
