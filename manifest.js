'use strict';

const pkg = require('./package.json');

const GENRES_ANIMACAO = [
  'Todos',
  'Disney & Pixar',
  'DreamWorks',
  'Anime & Manga',
  'Clássicos',
  'Aventura',
  'Comédia',
  'Família'
];

const GENRES_FILMES = [
  'Todos',
  'Cinema Português',
  'Comédia',
  'Drama',
  'Ação',
  'Aventura',
  'Animação',
  'Documentário',
  'História'
];

const GENRES_SERIES = [
  'Todos',
  'Animação',
  'Ficção Nacional',
  'Comédia',
  'Drama',
  'Kids & Família'
];

const manifest = {
  id: 'community.ggplay.ptpt',
  version: pkg.version,
  name: 'GG Play PT (Filmes & Animação PT-PT)',
  description: 'Addon Stremio para Filmes, Séries e Animação em Português de Portugal (PT-PT) com streams diretos HTTP/HLS, catálogo infantil/kids e produções nacionais.',
  logo: 'https://ggplaypt.vercel.app/logo.png',
  background: 'https://ggplaypt.vercel.app/background.jpg',
  resources: [
    'catalog',
    'meta',
    'stream'
  ],
  types: [
    'movie',
    'series'
  ],
  idPrefixes: [
    'tt',
    'cotonet:',
    'ptpt:',
    'ggplay:'
  ],
  catalogs: [
    {
      type: 'movie',
      id: 'pt_animacao',
      name: '🧸 Animação & Kids PT-PT',
      extra: [
        { name: 'search', isRequired: false },
        { name: 'genre', isRequired: false, options: GENRES_ANIMACAO },
        { name: 'skip', isRequired: false }
      ]
    },
    {
      type: 'movie',
      id: 'pt_filmes',
      name: '🍿 Filmes PT-PT & Nacionais',
      extra: [
        { name: 'search', isRequired: false },
        { name: 'genre', isRequired: false, options: GENRES_FILMES },
        { name: 'skip', isRequired: false }
      ]
    },
    {
      type: 'series',
      id: 'pt_series_animacao',
      name: '✨ Séries de Animação PT-PT',
      extra: [
        { name: 'search', isRequired: false },
        { name: 'genre', isRequired: false, options: GENRES_SERIES },
        { name: 'skip', isRequired: false }
      ]
    },
    {
      type: 'series',
      id: 'pt_series',
      name: '📺 Séries Portuguesas',
      extra: [
        { name: 'search', isRequired: false },
        { name: 'genre', isRequired: false, options: GENRES_SERIES },
        { name: 'skip', isRequired: false }
      ]
    }
  ],
  behaviorHints: {
    configurable: false,
    configurationRequired: false
  }
};

module.exports = manifest;
