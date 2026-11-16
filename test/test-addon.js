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
  console.log('  🧪 Iniciando Testes Automatizados do GG Play PT Addon');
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

  // --- 1. SEGURANÇA & SANITIZAÇÃO ---
  console.log('🔒 1. Verificações de Segurança & Proteção SSRF:');

  test('SSRF: Bloqueio estrito de localhost e 127.0.0.1', () => {
    assert.strictEqual(isSafeUrl('http://127.0.0.1:80/secret'), false);
    assert.strictEqual(isSafeUrl('http://localhost:3000'), false);
    assert.strictEqual(isSafeUrl('http://127.0.0.2'), false);
  });

  test('SSRF: Bloqueio de redes privadas (10.x, 192.168.x, 172.16.x)', () => {
    assert.strictEqual(isSafeUrl('http://192.168.1.1/admin'), false);
    assert.strictEqual(isSafeUrl('http://10.0.0.5/api'), false);
    assert.strictEqual(isSafeUrl('http://172.20.0.1/db'), false);
  });

  test('SSRF: Bloqueio de Cloud Metadata (AWS, GCP, Azure 169.254.169.254)', () => {
    assert.strictEqual(isSafeUrl('http://169.254.169.254/latest/meta-data/'), false);
    assert.strictEqual(isSafeUrl('http://metadata.google.internal'), false);
  });

  test('Segurança de Média: Bloqueio de ficheiros executáveis e scripts maliciosos', () => {
    assert.strictEqual(isValidMediaUrl('https://malicious.com/payload.exe'), false);
    assert.strictEqual(isValidMediaUrl('https://malicious.com/virus.bat'), false);
    assert.strictEqual(isValidMediaUrl('https://malicious.com/script.ps1'), false);
    assert.strictEqual(isValidMediaUrl('https://malicious.com/app.apk'), false);
  });

  test('HMAC: Assinatura e verificação criptográfica de tokens proxy', () => {
    const targetUrl = 'https://cdn.example.com/stream.m3u8';
    const signed = createSignedProxyParams(targetUrl, 'https://referer.com', 3600);
    assert.ok(signed.sig);
    assert.ok(signed.exp);
    assert.strictEqual(verifyProxySignature(targetUrl, 'https://referer.com', signed.exp, signed.sig), true);
    // Alteração de URL ou assinatura inválida deve falhar
    assert.strictEqual(verifyProxySignature('https://tampered.com', 'https://referer.com', signed.exp, signed.sig), false);
  });

  test('Sanitização: Suporte a IDs IMDb, Cotonet e Episódios', () => {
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

  // --- 2. CATÁLOGOS & METADADOS ---
  console.log('\n📚 2. Verificações de Catálogos & Metadados:');

  await asyncTest('Catálogo: Carregamento do catálogo de Animação & Kids PT-PT', async () => {
    const items = await getCatalog('pt_animacao', 'movie', {});
    assert.ok(Array.isArray(items));
    assert.ok(items.length > 5, 'Deve conter pelo menos 5 títulos de animação');
    assert.ok(items.some(i => i.name.includes('Rei Leão') || i.name.includes('Shrek')));
  });

  await asyncTest('Catálogo: Pesquisa por palavra-chave (Ex: "Nemo")', async () => {
    const items = await getCatalog('pt_animacao', 'movie', { search: 'Nemo' });
    assert.ok(Array.isArray(items));
    assert.ok(items.length > 0);
    assert.ok(items.some(i => i.name.toLowerCase().includes('nemo')));
  });

  await asyncTest('Metadados: Resolução de metadados ricos em Português', async () => {
    const meta = await resolveMetadata('cotonet:tt0110357', 'movie');
    assert.ok(meta);
    assert.ok(meta.name);
    assert.ok(meta.description);
    assert.ok(meta.poster);
  });

  // --- 3. STREAMS PT-PT ---
  console.log('\n🎬 3. Verificações de Streams PT-PT em Tempo Real:');

  await asyncTest('Streams: Resolução de stream PT-PT para O Rei Leão (tt0110357)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt0110357',
      rawId: 'cotonet:tt0110357',
      title: 'O Rei Leão',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Deve retornar streams');
    assert.ok(streams[0].url, 'Stream deve ter URL direto');
    assert.ok(streams[0].name.includes('GG Play PT'), 'Stream deve ter branding do addon');
    console.log(`    ↳ Encontrado stream: ${streams[0].url.substring(0, 70)}...`);
  });

  await asyncTest('Streams: Resolução de stream PT-PT para Shrek (tt0126029)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt0126029',
      rawId: 'cotonet:tt0126029',
      title: 'Shrek',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Deve retornar stream para Shrek');
    assert.ok(streams[0].title.includes('PT-PT'), 'Deve indicar áudio PT-PT');
  });

  await asyncTest('Streams: Resolução de dobragem PT-PT autêntica para Caçadores de Dragões (tt0944834)', async () => {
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
    assert.ok(streams.length > 0, 'Deve retornar stream para Caçadores de Dragões');
    // Top stream deve ser PT-PT autêntico
    const top = streams[0];
    assert.ok(top.title.includes('PT-PT'), 'Top stream deve ter etiqueta PT-PT');
    assert.ok(top.title.includes('Os Teus Filmes Tuga') || top.title.includes('GG Play PT'), 'Deve provir de fonte nacional');
    console.log(`    ↳ Encontrado stream autêntico PT-PT: ${top.url.substring(0, 65)}...`);
  });

  await asyncTest('Streams: Resolução de animação PT-PT via PTGDrive para Dragonkeeper (tt7093904)', async () => {
    const streams = await aggregateStreams({
      type: 'movie',
      imdbId: 'tt7093904',
      title: 'Dragonkeeper',
      serverUrl: BASE_URL
    });

    assert.ok(Array.isArray(streams));
    assert.ok(streams.length > 0, 'Deve retornar stream para Dragonkeeper');
    const ptStream = streams.find(s => s.title.includes('PT-PT') || s.title.includes('PTGDrive'));
    assert.ok(ptStream, 'Deve conter stream PT-PT');
  });

  await asyncTest('Streams: Diferenciação estrita de PT-PT vs PT-BR', async () => {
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
    assert.ok(ptPtStream, 'Deve existir pelo menos um stream PT-PT de Portugal');

    const ptBrStreams = streams.filter(s => s.title.includes('PT-BR'));
    for (const br of ptBrStreams) {
      assert.ok(!br.title.includes('🇵🇹 Dobragem PT-PT (Portugal)'), 'Stream PT-BR não pode ter etiqueta PT-PT');
      assert.ok(br.title.includes('🇧🇷'), 'Stream PT-BR deve conter bandeira do Brasil');
    }
  });

  // --- 4. ENDPOINTS HTTP DO SERVIDOR ---
  console.log('\n🌐 4. Verificações dos Endpoints HTTP do Servidor:');

  await new Promise((resolve) => {
    server = app.listen(TEST_PORT, '127.0.0.1', () => {
      resolve();
    });
  });

  const axios = require('axios');

  await asyncTest('HTTP GET /manifest.json responde 200 com manifest válido', async () => {
    const res = await axios.get(`${BASE_URL}/manifest.json`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.id, 'community.ggplay.ptpt');
    assert.ok(res.data.catalogs.length >= 3);
  });

  await asyncTest('HTTP GET /catalog/movie/pt_animacao.json responde 200 com metas', async () => {
    const res = await axios.get(`${BASE_URL}/catalog/movie/pt_animacao.json`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.metas));
    assert.ok(res.data.metas.length > 0);
  });

  await asyncTest('HTTP GET /stream/movie/tt0110357.json responde 200 com streams', async () => {
    const res = await axios.get(`${BASE_URL}/stream/movie/tt0110357.json`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.streams));
    assert.ok(res.data.streams.length > 0);
  });

  await asyncTest('HTTP GET /stream/movie/tt0944834.json (Dragon Hunters) responde 200 com streams PT', async () => {
    const res = await axios.get(`${BASE_URL}/stream/movie/tt0944834.json`);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.data.streams));
    assert.ok(res.data.streams.length > 0);
    const hasPt = res.data.streams.some(s => s.title.includes('Português') || s.title.includes('PT-PT'));
    assert.ok(hasPt, 'Deve incluir opção com áudio em Português');
  });

  await asyncTest('HTTP GET /status responde 200 com status online', async () => {
    const res = await axios.get(`${BASE_URL}/status`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.status, 'online');
  });

  server.close();

  console.log('\n====================================================');
  console.log(`  🏁 Resumo dos Testes: ${passed} passaram, ${failed} falharam.`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Erro fatal nos testes:', err);
  if (server) server.close();
  process.exit(1);
});
