import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RULES_PATH = path.join(__dirname, '..', 'firestore.rules');
const rules = fs.readFileSync(RULES_PATH, 'utf8');

test('firestore.rules denies all by default', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('klyraProfiles enforces ownerId isolation and protects ageContested', () => {
  assert.match(rules, /match \/klyraProfiles\/\{userId\}/);
  assert.match(rules, /isOwner\(userId\)/);
  assert.match(rules, /incoming\(\)\.ownerId == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rules, /incoming\(\)\.ageContested == false/);
  assert.match(rules, /existing\(\)\.ageContested != true/);
  assert.match(rules, /incoming\(\)\.communityTier == 'teen_sfw' && incoming\(\)\.isAdultVerified == false/);
});

test('klyraProfiles validates TTL and optional preference fields', () => {
  assert.match(rules, /'ageVerifiedAt'/);
  assert.match(rules, /'ageRevalidateAfter'/);
  assert.match(rules, /'ageContested'/);
  assert.match(rules, /'pureMode'/);
  assert.match(rules, /'preferredCategories'/);
  assert.match(rules, /'clientUpdatedMs'/);
});

test('klyraCharacters enforces ownerId, versioning, and soft-delete fields', () => {
  assert.match(rules, /match \/klyraCharacters\/\{characterId\}/);
  assert.match(rules, /'cardVersion'/);
  assert.match(rules, /'deletedAt'/);
  assert.match(rules, /existing\(\)\.ownerId == request\.auth\.uid \|\| isAdmin\(\)/);
  assert.match(rules, /request\.query\.limit <= 50/);
});

test('appWorkspaceState enforces strict owner-only read and write', () => {
  assert.match(rules, /match \/appWorkspaceState\/\{userId\}/);
  assert.match(rules, /allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);
  assert.match(rules, /allow list: if isAdmin\(\)/);
});

test('no wildcard allow read/write true anywhere in rules', () => {
  assert.doesNotMatch(rules, /allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\s*;/);
});
