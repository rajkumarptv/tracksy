import test from 'node:test';
import assert from 'node:assert/strict';
import { callbackTarget } from './oauthHash.js';

test('a sign-in result on the wrong page is moved to /auth/callback with the fragment intact', () => {
  assert.equal(callbackTarget('/', '#access_token=abc&refresh_token=r&token_type=bearer'), '/auth/callback#access_token=abc&refresh_token=r&token_type=bearer');
  assert.equal(callbackTarget('/login', '#access_token=abc'), '/auth/callback#access_token=abc');
});

test('provider errors are moved too, but only when they look like a sign-in error', () => {
  assert.equal(callbackTarget('/', '#error=access_denied&error_description=User+cancelled'), '/auth/callback#error=access_denied&error_description=User+cancelled');
  assert.equal(callbackTarget('/', '#error=something'), null);
});

test('nothing happens on the callback page itself, on normal pages, or with an empty fragment', () => {
  assert.equal(callbackTarget('/auth/callback', '#access_token=abc'), null);
  assert.equal(callbackTarget('/transactions', ''), null);
  assert.equal(callbackTarget('/forecast', '#section-2'), null);
  assert.equal(callbackTarget('/', undefined), null);
});
