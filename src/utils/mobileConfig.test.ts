import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MOBILE_API_BASE_URL,
  normalizeBaseUrl,
  resolveApiBaseUrl,
  resolveApiUrl,
  resolveBackButtonAction,
} from './mobileConfig';

test('normalizeBaseUrl trims whitespace and trailing slashes', () => {
  assert.equal(normalizeBaseUrl(' https://schools1.ai.studio/// '), 'https://schools1.ai.studio');
  assert.equal(normalizeBaseUrl(''), '');
  assert.equal(normalizeBaseUrl(undefined), '');
});

test('resolveApiBaseUrl prefers explicit VITE_API_BASE_URL', () => {
  assert.equal(
    resolveApiBaseUrl({
      envBaseUrl: 'https://api.example.com/',
      isNativePlatform: false,
      protocol: 'http:',
    }),
    'https://api.example.com'
  );
});

test('resolveApiBaseUrl defaults to production URL on Capacitor native and mobile schemes', () => {
  assert.equal(
    resolveApiBaseUrl({ isNativePlatform: true, protocol: 'https:' }),
    DEFAULT_MOBILE_API_BASE_URL
  );
  assert.equal(
    resolveApiBaseUrl({ isNativePlatform: false, protocol: 'capacitor:' }),
    DEFAULT_MOBILE_API_BASE_URL
  );
  assert.equal(
    resolveApiBaseUrl({ isNativePlatform: false, protocol: 'ionic:' }),
    DEFAULT_MOBILE_API_BASE_URL
  );
});

test('resolveApiBaseUrl stays same-origin on normal web browser when env unset', () => {
  assert.equal(
    resolveApiBaseUrl({ envBaseUrl: '', isNativePlatform: false, protocol: 'https:' }),
    ''
  );
});

test('resolveApiUrl joins relative paths and preserves absolute URLs', () => {
  assert.equal(
    resolveApiUrl('/api/public/context', 'https://schools1.ai.studio'),
    'https://schools1.ai.studio/api/public/context'
  );
  assert.equal(
    resolveApiUrl('api/auth/login', 'https://schools1.ai.studio/'),
    'https://schools1.ai.studio/api/auth/login'
  );
  assert.equal(
    resolveApiUrl('/api/auth/me', ''),
    '/api/auth/me'
  );
  assert.equal(
    resolveApiUrl('https://other.example.com/data', 'https://schools1.ai.studio'),
    'https://other.example.com/data'
  );
});

test('resolveBackButtonAction handles dialogs, nested routes, and root portal exit cleanly', () => {
  assert.equal(
    resolveBackButtonAction({ hash: '#/teacher', search: '', historyLength: 3, hasOpenDialog: true }),
    'close-dialog'
  );
  assert.equal(
    resolveBackButtonAction({ hash: '#/teacher', search: '', historyLength: 3 }),
    'history-back'
  );
  assert.equal(
    resolveBackButtonAction({ hash: '#/teacher', search: '', historyLength: 1 }),
    'go-portal'
  );
  assert.equal(
    resolveBackButtonAction({ hash: '', search: '?school=al-noor', historyLength: 1 }),
    'go-portal'
  );
  assert.equal(
    resolveBackButtonAction({ hash: '#/portal', search: '', historyLength: 1 }),
    'exit-app'
  );
  assert.equal(
    resolveBackButtonAction({ hash: '', search: '', historyLength: 1 }),
    'exit-app'
  );
});
