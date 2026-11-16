'use strict';

const axios = require('axios');
const http = require('http');
const https = require('https');
const cache = require('./cache');

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 32 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 32 });

const COTONET_BASE = 'https://cotonetnet-cotonet.hf.space';

// Curated Instant-Response Seed Catalog for Kids, Animation and Portuguese Movies
const SEED_ANIMACAO = [
  {
    id: 'tt0944834',
    imdbId: 'tt0944834',
    type: 'movie',
    name: 'Caçadores de Dragões (2008) / Dragon Hunters',
    poster: 'https://image.tmdb.org/t/p/w500/bhHhTCh43aT3kAeknSd5T5BcZcJ.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/eK1GCPvhUnWW65yWdGf4QyoBC18.jpg',
    year: 2008,
    imdbRating: '6.5',
    genres: ['Animação', 'Clássicos', 'Aventura', 'Família'],
    description: 'Num fascinante universo de ilhas medievais flutuantes, Lian-Chu (o nobre guerreiro perito em tricot), Guizdo (o astuto negociador) e o dragãozinho Hector são contratados pela pequena Zoe para viajar até ao fim do mundo e derrotar o lendário Devorador de Mundos. Filme com a dobragem portuguesa (PT-PT) estreada nos cinemas com Tobias Monteiro e José Nobre.'
  },
  {
    id: 'cotonet:tt0110357',
    imdbId: 'tt0110357',
    type: 'movie',
    name: 'O Rei Leão (1994)',
    poster: 'https://image.tmdb.org/t/p/w500/b0BsK8mfnK7s21gVqf3aJvM8m4U.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/7k2vD7Y9qUvW39S7a61uP5R0y6G.jpg',
    year: 1994,
    imdbRating: '8.5',
    genres: ['Animação', 'Disney & Pixar', 'Clássicos', 'Família'],
    description: 'Um jovem leão herdeiro é forçado a fugir do seu reino após a morte trágica do seu pai, aprendendo o verdadeiro significado de coragem e responsabilidade com dobragem icónica em PT-PT.'
  },
  {
    id: 'cotonet:tt0126029',
    imdbId: 'tt0126029',
    type: 'movie',
    name: 'Shrek (2001)',
    poster: 'https://image.tmdb.org/t/p/w500/dyhaB19AIC4gi5AzUT4SpaoDY1M.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/mFdUSkoxC5B0Q97hZomc6k1gGjK.jpg',
    year: 2001,
    imdbRating: '7.9',
    genres: ['Animação', 'DreamWorks', 'Comédia', 'Família'],
    description: 'Um ogre solitário vê o seu pântano invadido por criaturas de contos de fadas banidas pelo malévolo Lorde Farquaad. Dobragem lendária com vozes portuguesas de topo.'
  },
  {
    id: 'cotonet:tt0114709',
    imdbId: 'tt0114709',
    type: 'movie',
    name: 'Toy Story - Os Rivais (1995)',
    poster: 'https://image.tmdb.org/t/p/w500/uXDfjJbdP4ijW5hWSBrPrlKpxab.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/lxD5ak7BOxQqAmxnhqwjcAUvZuV.jpg',
    year: 1995,
    imdbRating: '8.3',
    genres: ['Animação', 'Disney & Pixar', 'Clássicos', 'Aventura'],
    description: 'O cowboy Woody e o astronauta Buzz Lightyear descobrem o valor da verdadeira amizade no primeiro filme animado totalmente por computador da história.'
  },
  {
    id: 'cotonet:tt0266543',
    imdbId: 'tt0266543',
    type: 'movie',
    name: 'À Procura de Nemo (2003)',
    poster: 'https://image.tmdb.org/t/p/w500/eHuGQ10FUzK1mdOY69Tu8osAQel.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/9iuh928P5oT2Y5pYQ0a3F4a1E.jpg',
    year: 2003,
    imdbRating: '8.2',
    genres: ['Animação', 'Disney & Pixar', 'Aventura', 'Família'],
    description: 'Marlin, um peixe-palhaço cauteloso, cruza o oceano com a esquecida Dory para resgatar o seu filho Nemo na grande barreira de coral.'
  },
  {
    id: 'cotonet:tt2294629',
    imdbId: 'tt2294629',
    type: 'movie',
    name: 'Frozen: O Reino do Gelo (2013)',
    poster: 'https://image.tmdb.org/t/p/w500/kgNjT3t8XqWk5Q0n0t3p1p6r5e.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/f4Ew31c7u5a3b2b4b5e6e7.jpg',
    year: 2013,
    imdbRating: '7.4',
    genres: ['Animação', 'Disney & Pixar', 'Família', 'Aventura'],
    description: 'A jovem princesa Anna parte numa jornada épica pelas montanhas geladas para encontrar a sua irmã Elsa e quebrar a maldição do inverno perpétuo.'
  },
  {
    id: 'cotonet:tt0317219',
    imdbId: 'tt0317219',
    type: 'movie',
    name: 'Carros (2006)',
    poster: 'https://image.tmdb.org/t/p/w500/abW5hZ3tZz4aKk3Xp9E0u7t2p8.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/5yYyY8u8u8u8u8u8u8u8.jpg',
    year: 2006,
    imdbRating: '7.2',
    genres: ['Animação', 'Disney & Pixar', 'Comédia', 'Família'],
    description: 'Faísca McQueen perde-se na pacata vila de Radiator Springs ao longo da histórica Rota 66 e descobre que a vida é muito mais do que apenas cruzar a meta.'
  },
  {
    id: 'cotonet:tt1623674',
    imdbId: 'tt1623674',
    type: 'movie',
    name: 'Shin Chan: A Namorada do Futuro (2010)',
    poster: 'https://image.tmdb.org/t/p/w500/zUoLr4wvk45t19HdrNWFGp0RtbG.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/snDGwQ3fbfNiGwUfT7dVPQ4MTSV.jpg',
    year: 2010,
    imdbRating: '7.6',
    genres: ['Animação', 'Anime & Manga', 'Comédia'],
    description: 'Shin Chan viaja no tempo para Neo Tokyo do futuro para resgatar a sua versão adulta e ajudar a sua futura noiva Tamiko. Dobragem clássica em PT-PT!'
  },
  {
    id: 'cotonet:tt0477602',
    imdbId: 'tt0477602',
    type: 'movie',
    name: 'Shin Chan na Ilha do Tesouro (1994)',
    poster: 'https://image.tmdb.org/t/p/w500/d57Vbnh07ZDON9T1AeqdALHwjg.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/gU6PGO7u5BWYrsaZQ6UuTNG4xuj.jpg',
    year: 1994,
    imdbRating: '7.0',
    genres: ['Animação', 'Anime & Manga', 'Aventura'],
    description: 'Shin Chan e a família Nohara ganham uma viagem que se transforma numa caça ao tesouro repleta de disparates e gargalhadas.'
  },
  {
    id: 'cotonet:tt0409848',
    imdbId: 'tt0409848',
    type: 'movie',
    name: 'Shin Chan e a Invasão (1993)',
    poster: 'https://image.tmdb.org/t/p/w500/9GzmjFn1iosYdKn7DPnClK8ezrE.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/iGu27QGQtquhweyxXoVK4N6FkHs.jpg',
    year: 1993,
    imdbRating: '7.1',
    genres: ['Animação', 'Anime & Manga', 'Comédia'],
    description: 'O herói favorito de Shin Chan, Ultrahéroi, precisa de ajuda para salvar o mundo dos alienígenas invasores em Kasukabe.'
  },
  {
    id: 'cotonet:tt2465238',
    imdbId: 'tt2465238',
    type: 'movie',
    name: 'LEGO Batman: Super-Heróis Unidos (2013)',
    poster: 'https://image.tmdb.org/t/p/w500/kMULqTVLgbrjfcLzSsSWAjlc6Tj.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/uhUFao4ha2QWa5bdRexx0si4HaB.jpg',
    year: 2013,
    imdbRating: '6.5',
    genres: ['Animação', 'Aventura', 'Comédia', 'Família'],
    description: 'Batman junta forças com Superman e a Liga da Justiça quando o Joker e Lex Luthor formam uma aliança para dominar Gotham City.'
  },
  {
    id: 'cotonet:tt0362270',
    imdbId: 'tt0362270',
    type: 'movie',
    name: 'The Incredibles - Os Super-Heróis (2004)',
    poster: 'https://image.tmdb.org/t/p/w500/2LqaLgk4Z226KkgPJuiOQ58wvrm.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/seA7H77z5o7F5Q3uG8mQ8b.jpg',
    year: 2004,
    imdbRating: '8.0',
    genres: ['Animação', 'Disney & Pixar', 'Aventura', 'Família'],
    description: 'Bob Parr (Sr. Incrível) e a sua mulher Helen (Mulher-Elástica) vivem vidas suburbanas normais até que uma missão secreta convoca toda a super-família de volta à ação.'
  },
  {
    id: 'cotonet:tt0198781',
    imdbId: 'tt0198781',
    type: 'movie',
    name: 'Monstros e Companhia (2001)',
    poster: 'https://image.tmdb.org/t/p/w500/sgheTgq9BiF7t9rXGk8c1K5.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/9kF1t5r6u7i8o9p0a1s.jpg',
    year: 2001,
    imdbRating: '8.1',
    genres: ['Animação', 'Disney & Pixar', 'Comédia', 'Família'],
    description: 'Sulley e Mike Wazowski são os melhores assustadores de Monstropolis, até que uma corajosa menina chamada Boo entra no mundo dos monstros e muda tudo.'
  },
  {
    id: 'cotonet:tt0892791',
    imdbId: 'tt0892791',
    type: 'movie',
    name: 'Como Treinares o Teu Dragão (2010)',
    poster: 'https://image.tmdb.org/t/p/w500/ygGmAO60t8qCekufDpFuIRGQWCo.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/1v0u7k123456789.jpg',
    year: 2010,
    imdbRating: '8.1',
    genres: ['Animação', 'DreamWorks', 'Aventura', 'Família'],
    description: 'Soluço, um jovem viking desajeitado, desafia séculos de tradições ao fazer amizade com o temido dragão Fúria da Noite, Desdentado.'
  },
  {
    id: 'cotonet:tt1323594',
    imdbId: 'tt1323594',
    type: 'movie',
    name: 'Gru - O Maldisposto (2010)',
    poster: 'https://image.tmdb.org/t/p/w500/9l9G5U6Vf4K1P9t2m0x.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/2a1b3c4d5e6f7g8.jpg',
    year: 2010,
    imdbRating: '7.6',
    genres: ['Animação', 'Comédia', 'Família'],
    description: 'O arqui-vilão Gru planeia roubar a Lua com a ajuda do seu exército de Minions, até que três pequenas órfãs entram na sua vida e derretem o seu coração.'
  },
  {
    id: 'cotonet:tt6718170',
    imdbId: 'tt6718170',
    type: 'movie',
    name: 'Super Mario Bros. O Filme (2023)',
    poster: 'https://image.tmdb.org/t/p/w500/qNBAXBIQlnOThrVvA6mA2B5ggV6.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/9n2tJBplPbgR2ca05h6W7keurAq.jpg',
    year: 2023,
    imdbRating: '7.1',
    genres: ['Animação', 'Aventura', 'Comédia', 'Família'],
    description: 'Os irmãos canalizadores Mario e Luigi são transportados para o Reino dos Cogumelos e enfrentam o temível Bowser para salvar o reino e o irmão capturado.'
  }
];

const SEED_FILMES_PORTUGUESES = [
  {
    id: 'cotonet:tt0346571',
    imdbId: 'tt0346571',
    type: 'movie',
    name: 'Balas & Bolinhos (2001)',
    poster: 'https://image.tmdb.org/t/p/w500/9kR8i0X9P9h9e8u7y6t5r4e.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/8j7h6g5f4d3s2a1.jpg',
    year: 2001,
    imdbRating: '7.5',
    genres: ['Cinema Português', 'Comédia', 'Ação'],
    description: 'Tone sai da cadeia com um plano infalível para assaltar uma carrinha de valores e reúne a mítica quadrilha: Culatra, Rato e Bino. O maior clássico de culto do cinema tuga.'
  },
  {
    id: 'cotonet:tt0834057',
    imdbId: 'tt0834057',
    type: 'movie',
    name: 'Balas & Bolinhos - O Regresso (2004)',
    poster: 'https://image.tmdb.org/t/p/w500/7y6t5r4e3w2q1a.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/1a2s3d4f5g6h7j.jpg',
    year: 2004,
    imdbRating: '7.4',
    genres: ['Cinema Português', 'Comédia', 'Ação'],
    description: 'A sequela lendária onde o gangue mais desastrado de Portugal se volta a reunir para salvar o Rato de uma dívida de vida ou morte.'
  },
  {
    id: 'cotonet:tt2091217',
    imdbId: 'tt2091217',
    type: 'movie',
    name: 'Balas & Bolinhos: O Último Capítulo (2012)',
    poster: 'https://image.tmdb.org/t/p/w500/6f5e4d3c2b1a0.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/5t4r3e2w1q0p9.jpg',
    year: 2012,
    imdbRating: '7.1',
    genres: ['Cinema Português', 'Comédia', 'Ação'],
    description: 'O encerramento da trilogia épica nortenha com ainda mais tiros, explosões e tiradas inesquecíveis que marcaram a cultura popular em Portugal.'
  },
  {
    id: 'cotonet:tt0120626',
    imdbId: 'tt0120626',
    type: 'movie',
    name: 'Capitães de Abril (2000)',
    poster: 'https://image.tmdb.org/t/p/w500/5k7m8n9b0v1c2x.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/4j5k6l7m8n9b0v.jpg',
    year: 2000,
    imdbRating: '7.0',
    genres: ['Cinema Português', 'História', 'Drama'],
    description: 'A recriação cinematográfica realizada por Maria de Medeiros sobre a Revolução dos Cravos de 25 de Abril de 1974 que devolveu a liberdade a Portugal.'
  },
  {
    id: 'cotonet:tt2872392',
    imdbId: 'tt2872392',
    type: 'movie',
    name: 'Variações (2019)',
    poster: 'https://image.tmdb.org/t/p/w500/jZ0V6VlS1aV4tM9wY8K0.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/9x8y7z6w5v4u3t2.jpg',
    year: 2019,
    imdbRating: '7.2',
    genres: ['Cinema Português', 'Drama', 'História'],
    description: 'A vida e a carreira musical de António Variações, barbeiro e cantor visionário que transformou para sempre a música e a cultura portuguesa dos anos 80.'
  },
  {
    id: 'cotonet:tt4028670',
    imdbId: 'tt4028670',
    type: 'movie',
    name: 'O Pátio das Cantigas (2015)',
    poster: 'https://image.tmdb.org/t/p/w500/3p4o5i6u7y8t9r.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/2q3w4e5r6t7y8u.jpg',
    year: 2015,
    imdbRating: '6.0',
    genres: ['Cinema Português', 'Comédia'],
    description: 'A homenagem moderna ao clássico do cinema português com César Mourão, Miguel Guilherme e Dânia Neto num típico bairro lisboeta durante os Santos Populares.'
  }
];

const SEED_SERIES_ANIMACAO = [
  {
    id: 'cotonet:tt7678620',
    imdbId: 'tt7678620',
    type: 'series',
    name: 'Bluey (PT-PT)',
    poster: 'https://image.tmdb.org/t/p/w500/9p4pNoGcuyCfHcGWKNrTopqMWtq.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/tWdNZ3xuFBhJ2ZoQ9vShNGHTb85.jpg',
    year: 2018,
    imdbRating: '8.6',
    genres: ['Animação', 'Kids & Família', 'Comédia'],
    description: 'Bluey é uma cadelinha Blue Heeler de seis anos inesgotável que transforma o dia a dia familiar em aventuras extraordinárias e lições de vida com dobragem em PT-PT.'
  },
  {
    id: 'cotonet:tt13622982',
    imdbId: 'tt13622982',
    type: 'series',
    name: 'Star Wars: Visões (PT-PT)',
    poster: 'https://image.tmdb.org/t/p/w500/pr14JeqHiiQkm4w8EML23DHvwjv.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/m2QTmJhe36uKrkQjC1MsNV7Dcqp.jpg',
    year: 2021,
    imdbRating: '7.1',
    genres: ['Animação', 'Ficção Nacional', 'Ação'],
    description: 'Uma antologia animada celebrando a mitologia de Star Wars através de diferentes perspetivas culturais com dobragem completa em Português de Portugal.'
  }
];

const SEED_SERIES_PORTUGUESAS = [
  {
    id: 'cotonet:tt14757302',
    imdbId: 'tt14757302',
    type: 'series',
    name: 'Pôr do Sol',
    poster: 'https://image.tmdb.org/t/p/w500/u1v2w3x4y5z6a7.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/b8c9d0e1f2g3h4.jpg',
    year: 2021,
    imdbRating: '8.4',
    genres: ['Ficção Nacional', 'Comédia'],
    description: 'A hilariante mini-novela que satirizou todos os clichés da ficção e das novelas portuguesas, tornando-se num fenómeno nacional de culto na RTP.'
  },
  {
    id: 'cotonet:tt20561198',
    imdbId: 'tt20561198',
    type: 'series',
    name: 'Rabo de Peixe',
    poster: 'https://image.tmdb.org/t/p/w500/4r5t6y7u8i9o0p.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/1q2w3e4r5t6y7u.jpg',
    year: 2023,
    imdbRating: '7.8',
    genres: ['Ficção Nacional', 'Drama'],
    description: 'Na vila açoriana de Rabo de Peixe, um barco naufraga com toneladas de cocaína pura, alterando para sempre o destino de quatro amigos e de toda a comunidade.'
  },
  {
    id: 'cotonet:tt13303644',
    imdbId: 'tt13303644',
    type: 'series',
    name: 'Glória',
    poster: 'https://image.tmdb.org/t/p/w500/8k9l0m1n2b3v4c.jpg',
    background: 'https://image.tmdb.org/t/p/w1280/5j6k7l8m9n0b1v.jpg',
    year: 2021,
    imdbRating: '7.5',
    genres: ['Ficção Nacional', 'Drama'],
    description: 'Nos anos 60 da Guerra Fria em Portugal, uma pequena vila ribatejana torna-se o epicentro da espionagem mundial com a estação repetidora da RARET.'
  }
];

/**
 * Normalizes text for search matching.
 */
function normalizeQuery(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim();
}

/**
 * Filters items by query string across name and description.
 */
function filterBySearch(items, query) {
  if (!query) return items;
  const q = normalizeQuery(query);
  return items.filter(it => normalizeQuery(it.name).includes(q) || normalizeQuery(it.description).includes(q));
}

/**
 * Filters items by genre tag.
 */
function filterByGenre(items, genre) {
  if (!genre || genre === 'Todos' || genre === 'None') return items;
  return items.filter(it => Array.isArray(it.genres) && it.genres.some(g => normalizeQuery(g) === normalizeQuery(genre)));
}

/**
 * Retrieves catalog items with caching and upstream synchronization.
 */
async function getCatalog(catalogId, type, { search, genre, skip = 0, limit = 100 } = {}) {
  const cacheKey = `catalog:${catalogId}:${type}`;

  // 1. Determine base seed items
  let baseItems = [];
  if (catalogId === 'pt_animacao') {
    baseItems = [...SEED_ANIMACAO];
  } else if (catalogId === 'pt_filmes') {
    baseItems = [...SEED_FILMES_PORTUGUESES, ...SEED_ANIMACAO];
  } else if (catalogId === 'pt_series_animacao') {
    baseItems = [...SEED_SERIES_ANIMACAO];
  } else if (catalogId === 'pt_series') {
    baseItems = [...SEED_SERIES_PORTUGUESAS, ...SEED_SERIES_ANIMACAO];
  }

  // 2. Try fetching dynamic items from upstream Cotonet catalog (3.5s timeout)
  let dynamicItems = [];
  const upstreamCacheKey = `upstream:${catalogId}:${type}`;
  const cachedUpstream = cache.get(upstreamCacheKey);

  if (cachedUpstream) {
    dynamicItems = cachedUpstream;
  } else {
    try {
      const endpoint = type === 'series' ? 'cotonet_series_todas' : 'cotonet_todos';
      const res = await axios.get(`${COTONET_BASE}/catalog/${type}/${endpoint}.json`, {
        timeout: 3500,
        httpAgent,
        httpsAgent,
        validateStatus: s => s === 200
      });

      if (res.data && Array.isArray(res.data.metas)) {
        dynamicItems = res.data.metas.map(m => ({
          id: m.id.startsWith('cotonet:') ? m.id : `cotonet:${m.id}`,
          imdbId: m.id.match(/tt\d{7,10}/)?.[0] || '',
          type: m.type || type,
          name: m.name || 'Sem título',
          poster: m.poster || '',
          background: m.background || '',
          year: m.year || '',
          imdbRating: m.imdbRating || '',
          genres: Array.isArray(m.genres) ? m.genres : ['Animação', 'PT-PT'],
          description: m.description || 'Filme/Série com áudio e dobragem em Português de Portugal (PT-PT).'
        }));

        cache.set(upstreamCacheKey, dynamicItems, 6 * 60 * 60 * 1000); // 6h cache
      }
    } catch (err) {
      // Graceful fallback: seed items ensure zero interruption
    }
  }

  // Combine items, avoiding duplicates
  const seenIds = new Set();
  const combined = [];

  for (const item of [...baseItems, ...dynamicItems]) {
    const idKey = item.imdbId || item.id;
    if (!seenIds.has(idKey)) {
      seenIds.add(idKey);
      combined.push(item);
    }
  }

  // 3. Apply search filtering
  let filtered = filterBySearch(combined, search);

  // 4. Apply genre filtering
  filtered = filterByGenre(filtered, genre);

  // 5. Apply pagination (skip and limit)
  const skipNum = Math.max(0, parseInt(skip, 10) || 0);
  const paged = filtered.slice(skipNum, skipNum + limit);

  return paged;
}

module.exports = {
  getCatalog,
  SEED_ANIMACAO,
  SEED_FILMES_PORTUGUESES,
  SEED_SERIES_ANIMACAO,
  SEED_SERIES_PORTUGUESAS
};
