const test = require('node:test');
const assert = require('node:assert/strict');
const FlockCore = require('./flockCore');

const CREATOR = {
  id: 'usr_c',
  username: 'cane_wyizard',
  displayName: 'Criador',
  email: 'fellipealvesdossantosreidelas@gmail.com',
  emailVerified: true,
  role: 'creator',
  verified: true,
};
const USER_1 = { id: 'usr_1', username: 'user_one', displayName: 'User One', email: 'u1@example.com', role: 'member' };
const USER_2 = { id: 'usr_2', username: 'user_two', displayName: 'User Two', email: 'u2@example.com', role: 'member' };

test('FlockCore validates TikTok URLs and creates posts with reactions/comments', () => {
  assert.equal(FlockCore.parseOfficialTikTokUrl('https://bad.example.com/v/1').ok, false);
  const tt = FlockCore.parseOfficialTikTokUrl('https://www.tiktok.com/@creator/video/7400000000000000001');
  assert.equal(tt.ok, true);
  assert.equal(tt.videoId, '7400000000000000001');

  const store = FlockCore.readFlockStore('/tmp/nonexistent-flock-test.json');
  const post = FlockCore.createPost(store, USER_1, {
    text: 'Novo som no ecossistema',
    mediaType: 'tiktok',
    mediaUrl: tt.url,
  });

  const l1 = FlockCore.toggleLike(store, USER_2, post.id);
  assert.equal(l1.liked, true);
  assert.equal(l1.likesCount, 1);
  const l2 = FlockCore.toggleLike(store, USER_2, post.id);
  assert.equal(l2.liked, false);
  assert.equal(l2.likesCount, 0);

  FlockCore.addComment(store, USER_2, post.id, 'Ficou excelente!');
  assert.equal(post.comments.length, 1);
});

test('FlockCore blocks hide blocked authors and restricts moderation to Creator', () => {
  const store = FlockCore.readFlockStore('/tmp/nonexistent-flock-test.json');
  const post = FlockCore.createPost(store, USER_2, { text: 'Post de teste' });
  FlockCore.reportPost(store, USER_1, post.id, 'Spam');
  assert.equal(store.reports.length, 1);

  assert.throws(() => FlockCore.moderatePost(store, USER_1, post.id, 'remove'), /Acesso negado/i);

  FlockCore.toggleBlock(store, USER_1, USER_2.id);
  const feedBlocked = FlockCore.getFeed(store, { users: [CREATOR, USER_1, USER_2] }, USER_1);
  assert.equal(feedBlocked.length, 0);

  FlockCore.moderatePost(store, CREATOR, post.id, 'remove');
  assert.equal(store.posts.length, 0);
  assert.equal(store.reports[0].status, 'resolved');
});

test('FlockCore shop catalog, VEYRA purchase, equip validation, and communities work cleanly', () => {
  const Accounts = require('./accountsCore');
  const accountsStore = { users: [], verificationRequests: [] };
  const buyer = Accounts.createUserRecord({
    username: 'flock_shopper',
    displayName: 'Flock Shopper',
    email: 'shopper@example.com',
    password: 'Password123',
  }, accountsStore);
  accountsStore.users.push(buyer);

  const catalog = FlockCore.getShopCatalog({});
  assert.ok(catalog.items.length >= 30);
  assert.ok(catalog.categories.length >= 10);
  assert.ok(catalog.collections.length >= 9);
  assert.ok(Array.isArray(catalog.missions) && catalog.missions.length >= 4);
  const catalogIds = new Set(catalog.items.map((i) => i.id));
  for (const expectedId of ['av_sakura_floral', 'bn_sakura_night', 'fr_baroque_gold', 'ms_corgi_dorminhoco']) {
    assert.ok(catalogIds.has(expectedId), `Missing expected FLOCK reference item: ${expectedId}`);
  }
  // Ensure zero NEXUS references in FLOCK catalog items
  for (const item of catalog.items) {
    assert.equal(/nexus/i.test(`${item.name} ${item.description} ${item.collection}`), false);
  }

  // Cannot equip unowned item
  assert.throws(() => FlockCore.equipCosmetic(accountsStore, buyer, 'av_aura_estelar'), /Compre este cosmético/i);

  // Insufficient balance rejects expensive item
  assert.throws(() => FlockCore.purchaseCosmetic({}, accountsStore, buyer, 'av_aura_estelar'), /insuficiente/i);

  // Buy affordable mascot (180 VEYRA from 250 VEYRA welcome balance)
  const flockStore = FlockCore.readFlockStore('/tmp/nonexistent-flock-shop-test.json');
  const purchase = FlockCore.purchaseCosmetic(flockStore, accountsStore, buyer, 'ms_passaro_flock', 'idemp-1');
  assert.equal(purchase.balance, 70);
  assert.ok(purchase.cosmetics.owned.includes('ms_passaro_flock'));
  assert.equal(purchase.cosmetics.equipped.mascot, 'ms_passaro_flock');

  // Unequip and re-equip owned item
  const unequipped = FlockCore.equipCosmetic(accountsStore, buyer, 'ms_passaro_flock', { unequip: true });
  assert.equal(unequipped.cosmetics.equipped.mascot, null);
  const equipped = FlockCore.equipCosmetic(accountsStore, buyer, 'ms_passaro_flock');
  assert.equal(equipped.cosmetics.equipped.mascot, 'ms_passaro_flock');

  // Create community and send message
  const com = FlockCore.createCommunity(flockStore, buyer, {
    name: 'Estúdio Estelar',
    description: 'Arte cósmica e estilo',
    icon: '🪐',
    theme: 'celestial',
  });
  const msgRes = FlockCore.postCommunityMessage(flockStore, buyer, {
    communityId: com.id,
    channelId: com.channels[0].id,
    text: 'Olá comunidade!',
  });
  assert.equal(msgRes.message.text, 'Olá comunidade!');
});

