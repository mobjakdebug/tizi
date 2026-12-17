import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedBrowserOrigin } from './requestOrigin';

const previewHost = 'tizi-git-feat-telegram-a-polish-mob18.vercel.app';
const proxied = { host: previewHost, protocol: 'http' };

test('Vercel origins use external HTTPS, not the function socket protocol', () => {
  const env = { VERCEL: '1', VERCEL_ENV: 'production' };
  assert.equal(isAllowedBrowserOrigin(`https://${previewHost}`, proxied, env), true);
  assert.equal(isAllowedBrowserOrigin(`http://${previewHost}`, proxied, env), false);
  assert.equal(isAllowedBrowserOrigin('https://other.vercel.app', proxied, env), false);
});

test('Vercel previews accept only their own host alongside an inherited public origin', () => {
  const env = { VERCEL: '1', VERCEL_ENV: 'preview', PUBLIC_ORIGIN: 'https://chat.example.com/' };
  assert.equal(isAllowedBrowserOrigin(`https://${previewHost}`, proxied, env), true);
  assert.equal(isAllowedBrowserOrigin('https://chat.example.com', proxied, env), true);
  assert.equal(isAllowedBrowserOrigin('https://other.vercel.app', proxied, env), false);
  assert.equal(
    isAllowedBrowserOrigin(`https://${previewHost}.attacker.example`, proxied, env),
    false
  );
  assert.equal(
    isAllowedBrowserOrigin(`https://${previewHost}`, proxied, { ...env, VERCEL_ENV: 'production' }),
    false
  );
});

test('direct Node and Vercel development keep HTTP support and explicit origin restrictions', () => {
  const local = { host: 'localhost:3000', protocol: 'http' };
  assert.equal(isAllowedBrowserOrigin('http://localhost:3000', local, {}), true);
  assert.equal(isAllowedBrowserOrigin('https://localhost:3000', local, {}), false);
  assert.equal(
    isAllowedBrowserOrigin('http://localhost:3000', local, {
      VERCEL: '1',
      VERCEL_ENV: 'development',
    }),
    true
  );
  assert.equal(
    isAllowedBrowserOrigin('https://chat.example.com', local, {
      PUBLIC_ORIGIN: 'https://chat.example.com/',
    }),
    true
  );
  assert.equal(
    isAllowedBrowserOrigin('http://localhost:3000', local, {
      PUBLIC_ORIGIN: 'https://chat.example.com',
    }),
    false
  );
});

test('origin validation rejects opaque, malformed, and credential-bearing values', () => {
  for (const origin of [
    'null',
    '',
    'https://',
    `https://${previewHost}/path`,
    `https://${previewHost}?query`,
    `https://user@${previewHost}`,
    'file:///',
  ]) {
    assert.equal(isAllowedBrowserOrigin(origin, proxied, { VERCEL: '1' }), false, origin);
  }
});
