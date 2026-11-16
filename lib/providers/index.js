'use strict';

const { isValidMediaUrl } = require('../security');
const { formatSubtitleTrack } = require('../languages');

const cotonet = require('./cotonet');
const osteusfilmestuga = require('./osteusfilmestuga');
const ptgdrive = require('./ptgdrive');
const tugaflix = require('./tugaflix');
const moviebox = require('./moviebox');
const vidlink = require('./vidlink');
const videasy = require('./videasy');
const cinejoy = require('./cinejoy');
const vixsrc = require('./vixsrc');
const vaplayer = require('./vaplayer');
const directweb = require('./directweb');

// Registered stream providers (PT-PT specialized providers run first)
const providers = [
  osteusfilmestuga,
  ptgdrive,
  cotonet,
  tugaflix,
  moviebox,
  vidlink,
  videasy,
  cinejoy,
  vixsrc,
  vaplayer,
  directweb
];

const PROVIDER_TIMEOUT_MS = 6000;

/**
 * Runs a provider with an isolated timeout and signal.
 */
async function runProvider(provider, query) {
  const abortController = new AbortController();
  let timerId;

  try {
    const timerPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        abortController.abort();
        reject(new Error(`Timeout after ${PROVIDER_TIMEOUT_MS}ms`));
      }, PROVIDER_TIMEOUT_MS);
    });

    const result = await Promise.race([
      provider.getStreams({ ...query, signal: abortController.signal }),
      timerPromise
    ]);

    return Array.isArray(result) ? result : [];
  } catch (err) {
    abortController.abort();
    return [];
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

/**
 * Aggregates streams across providers with PT-PT audio prioritization and quality ranking.
 */
async function aggregateStreams(query) {
  const results = await Promise.all(
    providers.map(provider => runProvider(provider, query))
  );

  const flatStreams = results.flat();
  const seenUrls = new Set();
  const uniqueStreams = [];

  for (const st of flatStreams) {
    if (!st || !st.url || typeof st.url !== 'string') continue;

    // Strict malware & protocol safety check
    if (!isValidMediaUrl(st.url)) {
      continue;
    }

    // Strict safety check: ABSOLUTELY NO TORRENTS
    if (st.infoHash || st.sources) {
      delete st.infoHash;
      delete st.sources;
    }

    // Validate, standardize (ISO 639-2), and proxy subtitles via /subtitles.vtt
    if (Array.isArray(st.subtitles) && st.subtitles.length > 0) {
      const formattedSubs = [];
      const seenSubs = new Set();

      for (const sub of st.subtitles) {
        if (!sub || !sub.url || typeof sub.url !== 'string') continue;
        const referer = sub.referer || (st.behaviorHints?.proxyHeaders?.request?.Referer) || '';
        const formatted = formatSubtitleTrack(sub, referer, query.serverUrl);
        if (formatted) {
          const key = `${formatted.lang}-${formatted.label}`;
          if (!seenSubs.has(key)) {
            seenSubs.add(key);
            formattedSubs.push(formatted);
          }
        }
      }

      if (formattedSubs.length > 0) {
        st.subtitles = formattedSubs;
      } else {
        delete st.subtitles;
      }
    }

    st.name = st.name || 'GG Play PT';

    if (!seenUrls.has(st.url)) {
      seenUrls.add(st.url);
      uniqueStreams.push(st);
    }
  }

  // Priority Ranking Engine:
  // 1. PT-PT Dobragem / Áudio PT-PT / Cinema Nacional (+500 pts priority)
  // 2. Secondary: PT-BR Dobragem (+120 pts)
  // 3. 4K Ultra HD > 1080p Full HD > 720p HD
  // 4. Fast CDN response
  uniqueStreams.sort((a, b) => {
    const getScore = (item) => {
      const text = `${item.name || ''} ${item.title || ''}`.toLowerCase();
      const isPtPt = text.includes('pt-pt') || text.includes('portugal') || text.includes('cinema português') || text.includes('nacional');
      const isPtBr = text.includes('pt-br') || text.includes('brasil');
      const is4K = text.includes('4k') || text.includes('2160');
      const is1080 = text.includes('1080p') || text.includes('full hd');
      const is720 = text.includes('720p');

      let score = 50;

      // TOP PRIORITY: Authentic PT-PT Audio & Dubbing
      if (isPtPt) {
        score += 500;
      } else if (isPtBr) {
        score += 120; // Secondary priority for PT-BR
      }

      if (is4K) {
        score += 80;
      } else if (is1080) {
        score += 50;
      } else if (is720) {
        score += 20;
      }

      return score;
    };

    return getScore(b) - getScore(a);
  });

  return uniqueStreams;
}

module.exports = {
  aggregateStreams,
  providers
};
