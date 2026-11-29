'use strict';

const assert = require('assert');
const app = require('../server');
const manifest = require('../manifest');
const { isSafeUrl, isValidMediaUrl, createSignedProxyParams, verifyProxySignature, sanitizeStremioInput } = require('../lib/security');
const { getCatalog } = require('../lib/catalogs');
const { resolveMetadata } = require('../lib/metadata');
const { aggregateStreams } = require('../lib/providers');

let server;
const TEST_PORT = 7099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function runTests() {
  console.log('====================================================');
  console.log('  🧪 Starting Automated Tests for GG Play PT Addon');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  async function asyncTest(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  // --- 1. SECURITY & SANITIZATION ---
  console.log('🔒 1. Security & SSRF Protection Checks:');

  test('SSRF: Strictly blocks localhost and 127.0.0.1', () => {
    assert.strictEqual(isSafeUrl('http://127.0.0.1:80/secret'), false);
    assert.strictEqual(isSafeUrl('http://localhost:3000'), false);
    assert.strictEqual(isSafeUrl('http://127.0.0.2'), false);
  });

  test('SSRF: Blocks private networks (10.x, 192.168.x, 172.16.x)', () => {
    assert.strictEqual(isSafeUrl('http://192.168.1.1/admin'), false);
    assert.strictEqual(isSafeUrl('http://10.0.0.5/api'), false);
    assert.strictEqual(isSafeUrl('http://172.20.0.1/db'), false);
  });

  test('SSRF: Blocks Cloud Metadata (AWS, GCP, Azure 169.254.169.254)', () => {
    assert.strictEqual(isSafeUrl('http://169.254.169.254/latest/meta-data/'), false);
    assert.strictEqual(isSafeUrl('http://metadata.google.internal'), false);
  });

  test('Media Security: Blocks executable files and malicious scripts', () => {
    assert.strictEqual(isValidMediaUrl('https://malicious.com/payload.exe'), false);
    assert.strictEqual(isValidMediaUrl('https://malicious.com/virus.bat'), false);
    assert.strictEqual(isValidMediaUrl('https://malicious.com/script.ps1'), false);
    assert.strictEqual(isValidMediaUrl('https://malicious.com/app.apk'), false);
  });

  test('HMAC: Cryptographic signing and verification of proxy tokens', () => {
    const targetUrl = 'https://cdn.example.com/stream.m3u8';
    const signed = createSignedProxyParams(targetUrl, 'https://referer.com', 3600);
    assert.ok(signed.sig);
    assert.ok(signed.exp);
    assert.strictEqual(verifyProxySignature(targetUrl, 'https://referer.com', signed.exp, signed.sig), true);
    // Tampered URL or invalid signature must fail
    assert.strictEqual(verifyProxySignature('https://tampered.com', 'https://referer.com', signed.exp, signed.sig), false);
  });

  test('Sanitization: Supports IMDb, Cotonet, and Episode IDs', () => {
    const imdb = sanitizeStremioInput('tt0110357', 'movie');
    assert.strictEqual(imdb.imdbId, 'tt0110357');
    assert.strictEqual(imdb.type, 'movie');

    const cotonet = sanitizeStremioInput('cotonet:tt1623674', 'movie');
    assert.strictEqual(cotonet.rawId, 'cotonet:tt1623674');
    assert.strictEqual(cotonet.imdbId, 'tt1623674');

    const series = sanitizeStremioInput('cotonet:tt7678620:1:3', 'series');
    assert.strictEqual(series.season, 1);
    assert.strictEqual(series.episode, 3);
    assert.strictEqual(series.type, 'series');
  });

  // --- 2. CATALOGS & METADATA ---
  console.log('\n📚 2. Catalog & Metadata Checks:');

  await asyncTest('Catalog: Loads Animation & Kids PT-PT catalog', async () => {
    const items = await getCatalog('pt_animacao', 'movie', {});
    assert.ok(Array.isArray(items));
    assert.ok(items.length > 5, 'Must contain at least 5 animation titles');
    assert.ok(items.some(i => i.name.includes('Rei Leão') || i.name.includes('Shrek')));
  });

  await asyncTest('Catalog: Keyword search (e.g. "Nemo")', async () => {
    const items = await getCatalog('pt_animacao', 'movie', { search: 'Nemo' });
    assert.ok(Array.isArray(items));
    assert.ok(items.length > 0);
    assert.ok(items.some(i => i.name.toLowerCase().includes('nemo')));
  });

  await asyncTest('Metadata: Resolves rich metadata in Portuguese', async () => {
    const meta = await resolveMetadata('cotonet:tt0110357', 'movie');
    assert.ok(meta);
    assert.ok(meta.name);
    assert.ok(meta.description);
    assert.ok(meta.poster);
  });

  // --- 3. PT-PT STREAMS ---
  console.log('\n🎬 3. Real-Time PT-PT Stream Checks:');

  await asyncTest('Streams: Resolves PT-PT stream for The Lion King (tt0110357)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt0110357',
      rawId: 'cotonet:tt0110357',
      title: 'O Rei Leão',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Should return streams');
    assert.ok(streams[0].url, 'Stream must have a direct URL');
    assert.ok(streams[0].name.includes('GG Play PT'), 'Stream must include addon branding');
    console.log(`    ↳ Found stream: ${streams[0].url.substring(0, 70)}...`);
  });

  await asyncTest('Streams: Resolves PT-PT stream for Shrek (tt0126029)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt0126029',
      rawId: 'cotonet:tt0126029',
      title: 'Shrek',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Should return stream for Shrek');
    assert.ok(streams[0].title.includes('PT-PT'), 'Should indicate PT-PT audio');
  });

  await asyncTest('Streams: Resolves authentic PT-PT dubbing for Dragon Hunters (tt0944834)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt0944834',
      title: 'Caçadores de Dragões',
      ptTitle: 'Caçadores de Dragões',
      originalTitle: 'Dragon Hunters',
      year: '2008',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Should return stream for Dragon Hunters');
    // Top stream must be authentic PT-PT
    const top = streams[0];
    assert.ok(top.title.includes('PT-PT'), 'Top stream must have PT-PT label');
    assert.ok(top.title.includes('Os Teus Filmes Tuga') || top.title.includes('GG Play PT'), 'Must originate from a Portuguese source');
    console.log(`    ↳ Found authentic PT-PT stream: ${top.url.substring(0, 65)}...`);
  });

  await asyncTest('Streams: Resolves PT-PT animation via PTGDrive for Dragonkeeper (tt7093904)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt7093904',
      title: 'Dragonkeeper',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Should return stream for Dragonkeeper');
    const ptStream = streams.find(s => s.title.includes('PT-PT') || s.title.includes('PTGDrive'));
    assert.ok(ptStream, 'Must contain a PT-PT stream');
  });

  await asyncTest('Streams: Strict differentiation between PT-PT and PT-BR', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt0944834',
      title: 'Caçadores de Dragões',
      ptTitle: 'Caçadores de Dragões',
      originalTitle: 'Dragon Hunters',
      year: '2008',
      serverUrl: BASE_URL
    });

    const ptPtStream = streams.find(s => s.title.includes('🇵🇹 Dobragem PT-PT (Portugal)'));
    assert.ok(ptPtStream, 'At least one PT-PT stream from Portugal must exist');

    const ptBrStreams = streams.filter(s => s.title.includes('PT-BR'));
    for (const br of ptBrStreams) {
      assert.ok(!br.title.includes('🇵🇹 Dobragem PT-PT (Portugal)'), 'PT-BR stream must not have PT-PT label');
      assert.ok(br.title.includes('🇧🇷'), 'PT-BR stream must include the Brazil flag');
    }
  });

  // --- 4. SERVER HTTP ENDPOINTS ---
  console.log('\n🌐 4. Server HTTP Endpoint Checks:');

  await new Promise((resolve) => {
    server = app.listen(TEST_PORT, '127.0.0.1', () => {
      resolve();
    });
  });

  const axios = require('axios');

  await asyncTest('HTTP GET /manifest.json responds 200 with valid manifest', async () => {
    const res = await axios.get(`${BASE_URL}/manifest.json`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.id, 'community.ggplay.ptpt');
    assert.ok(res.data.catalogs.length >= 3);
  });

  await asyncTest('HTTP GET /catalog/movie/pt_animacao.json responds 200 with metas', async () => {
    const res = await axios.get(`${BASE_URL}/catalog/movie/pt_animacao.json`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.metas));
    assert.ok(res.data.metas.length > 0);
  });

  await asyncTest('HTTP GET /stream/movie/tt0110357.json responds 200 with streams', async () => {
    const res = await axios.get(`${BASE_URL}/stream/movie/tt0110357.json`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.streams));
    assert.ok(res.data.streams.length > 0);
  });

  await asyncTest('HTTP GET /stream/movie/tt0944834.json (Dragon Hunters) responds 200 with PT streams', async () => {
    const res = await axios.get(`${BASE_URL}/stream/movie/tt0944834.json`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.streams));
    assert.ok(res.data.streams.length > 0);
    const hasPt = res.data.streams.some(s => s.title.includes('Português') || s.title.includes('PT-PT'));
    assert.ok(hasPt, 'Must include an option with Portuguese audio');
  });

  await asyncTest('HTTP GET /status responds 200 with online status', async () => {
    const res = await axios.get(`${BASE_URL}/status`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.status, 'online');
  });

  server.close();

  console.log('\n====================================================');
  console.log(`  🏁 Test Summary: ${passed} passed, ${failed} failed.`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  if (server) server.close();
  process.exit(1);
});
