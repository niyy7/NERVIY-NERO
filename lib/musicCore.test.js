const test = require('node:test');
const assert = require('node:assert/strict');
const MusicCore = require('./musicCore');

const USER_A = { id: 'u_a', username: 'alice', displayName: 'Alice', email: 'alice@example.com', role: 'member', verified: false, privacy: { showInLeaderboard: true } };
const USER_B = { id: 'u_b', username: 'bob', displayName: 'Bob', email: 'bob@example.com', role: 'member', verified: false, privacy: { showInLeaderboard: true } };

test('MusicCore validates strictly official soundcloud.com URLs and builds Widget embed URLs', () => {
  assert.equal(MusicCore.parseOfficialSoundCloudUrl('https://evil.com/track').ok, false);
  assert.equal(MusicCore.parseOfficialSoundCloudUrl('javascript:alert(1)').ok, false);
  const ok = MusicCore.parseOfficialSoundCloudUrl('https://soundcloud.com/lofi/night-drive?si=123');
  assert.equal(ok.ok, true);
  assert.equal(ok.url, 'https://soundcloud.com/lofi/night-drive');
  assert.match(MusicCore.buildSoundCloudWidgetUrl(ok.url), /^https:\/\/w\.soundcloud\.com\/player\//);
});

test('MusicCore playlists add, reorder and enforce ownership', () => {
  const store = MusicCore.readMusicStore('/tmp/nonexistent-music-store-test.json');
  const pl = MusicCore.createOrUpdatePlaylist(store, USER_A, { title: 'Foco Noturno', isPublic: true });
  MusicCore.addTrackToPlaylist(store, USER_A, pl.id, { url: 'https://soundcloud.com/artist/one', title: 'Track 1' });
  MusicCore.addTrackToPlaylist(store, USER_A, pl.id, { url: 'https://soundcloud.com/artist/two', title: 'Track 2' });
  assert.equal(pl.tracks.length, 2);

  const [t1, t2] = pl.tracks;
  MusicCore.reorderPlaylistTracks(store, USER_A, pl.id, [t2.id, t1.id]);
  assert.equal(pl.tracks[0].title, 'Track 2');

  assert.throws(() => MusicCore.addTrackToPlaylist(store, USER_B, pl.id, { url: 'https://soundcloud.com/a/b' }), /Sem permissão/i);
});

test('MusicCore playback tracking is idempotent and prevents duplicate completion counts', () => {
  const store = MusicCore.readMusicStore('/tmp/nonexistent-music-store-test.json');
  const r1 = MusicCore.recordPlaybackEvent(store, USER_A, {
    url: 'https://soundcloud.com/artist/song',
    title: 'Song A',
    idempotencyKey: 'sess_1',
    deltaSeconds: 30,
    completed: false,
  });
  assert.equal(r1.duplicate, false);
  assert.equal(r1.stats.totalPlays, 1);
  assert.equal(r1.stats.completedTracks, 0);

  const r2 = MusicCore.recordPlaybackEvent(store, USER_A, {
    url: 'https://soundcloud.com/artist/song',
    title: 'Song A',
    idempotencyKey: 'sess_1',
    deltaSeconds: 45,
    completed: true,
  });
  assert.equal(r2.duplicate, true);
  assert.equal(r2.newlyCompleted, true);
  assert.equal(r2.stats.totalPlays, 1);
  assert.equal(r2.stats.totalSeconds, 75);
  assert.equal(r2.stats.completedTracks, 1);

  const r3 = MusicCore.recordPlaybackEvent(store, USER_A, {
    url: 'https://soundcloud.com/artist/song',
    title: 'Song A',
    idempotencyKey: 'sess_1',
    deltaSeconds: 0,
    completed: true,
  });
  assert.equal(r3.newlyCompleted, false);
  assert.equal(r3.stats.completedTracks, 1);

  const rankings = MusicCore.getMusicRankings(store, { users: [USER_A, USER_B] });
  assert.equal(rankings.length, 1);
  assert.equal(rankings[0].totalSeconds, 75);
});
