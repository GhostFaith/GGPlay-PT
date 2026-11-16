'use strict';

const { createSignedProxyParams } = require('./security');

// ISO 639-2 standard mapping for Stremio subtitle matching
const ISO_639_2_MAP = {
  'pt': 'por', 'por': 'por', 'portuguese': 'por', 'português': 'por', 'pt-pt': 'por', 'pt-br': 'por',
  'en': 'eng', 'eng': 'eng', 'english': 'eng',
  'es': 'spa', 'spa': 'spa', 'spanish': 'spa', 'español': 'spa',
  'fr': 'fra', 'fra': 'fra', 'french': 'fra', 'français': 'fra',
  'de': 'deu', 'deu': 'deu', 'german': 'deu', 'deutsch': 'deu',
  'it': 'ita', 'ita': 'ita', 'italian': 'ita',
  'ja': 'jpn', 'jpn': 'jpn', 'japanese': 'jpn'
};

const DEFAULT_LABELS = {
  'por': 'Português (PT-PT)',
  'eng': 'English',
  'spa': 'Español',
  'fra': 'Français',
  'deu': 'Deutsch',
  'ita': 'Italiano',
  'jpn': '日本語'
};

/**
 * Normalizes language codes to ISO 639-2.
 */
function normalizeLanguage(rawLang, rawLabel) {
  const cleanLang = (rawLang || '').toLowerCase().trim();
  const cleanLabel = (rawLabel || '').trim();

  let isoCode = ISO_639_2_MAP[cleanLang];

  if (!isoCode && cleanLabel) {
    const labelLower = cleanLabel.toLowerCase();
    for (const [key, code] of Object.entries(ISO_639_2_MAP)) {
      if (labelLower.startsWith(key) || labelLower.includes(key)) {
        isoCode = code;
        break;
      }
    }
  }

  if (!isoCode) isoCode = 'por';

  let displayLabel = cleanLabel;
  if (!displayLabel || displayLabel.length <= 3) {
    displayLabel = DEFAULT_LABELS[isoCode] || 'Português (PT-PT)';
  }

  if (cleanLabel.toLowerCase().includes('brasil') || cleanLang === 'pt-br') {
    displayLabel = 'Português (Brasil)';
    isoCode = 'por';
  } else if (cleanLang === 'pt-pt' || cleanLabel.toLowerCase().includes('portugal') || cleanLabel.toLowerCase().includes('pt-pt')) {
    displayLabel = 'Português (Portugal)';
    isoCode = 'por';
  }

  return {
    lang: isoCode,
    label: displayLabel
  };
}

/**
 * Formats subtitle track with HMAC signature and proxy route.
 */
function formatSubtitleTrack({ url, lang, label, id }, referer = '', serverUrl = '') {
  if (!url || typeof url !== 'string' || !url.startsWith('http')) {
    return null;
  }

  const { lang: isoLang, label: cleanLabel } = normalizeLanguage(lang, label);

  let finalUrl = url;
  if (serverUrl) {
    const signed = createSignedProxyParams(url, referer);
    finalUrl = `${serverUrl}/subtitles.vtt?url=${encodeURIComponent(signed.url)}&referer=${encodeURIComponent(signed.referer || '')}&exp=${signed.exp}&sig=${signed.sig}`;
  }

  return {
    id: id || `sub_${isoLang}_${Math.random().toString(36).substring(2, 7)}`,
    url: finalUrl,
    lang: isoLang,
    label: cleanLabel
  };
}

/**
 * Formats stream card layout for Stremio with Portuguese badges and audio priority.
 */
function formatStreamCard({
  quality = '1080p',
  isPtPt = true,
  isPtBr = false,
  isNational = false,
  streamType = 'HTTP Directo',
  audio = '🇵🇹 Áudio: Português (PT-PT)',
  provider = 'GG Play PT',
  filename = '',
  server = ''
}) {
  const qStr = String(quality || '').toLowerCase();

  let qBadge = '🌐 1080p';
  let qualityTitle = '🎞️ 1080p Full HD';

  if (qStr.includes('2160') || qStr.includes('4k')) {
    qBadge = '🌟 4K UHD';
    qualityTitle = '🌟 4K Ultra HD (2160p)';
  } else if (qStr.includes('1080')) {
    qBadge = '🎞️ 1080p';
    qualityTitle = '🎞️ 1080p Full HD';
  } else if (qStr.includes('720')) {
    qBadge = '🌐 720p';
    qualityTitle = '🌐 720p HD';
  } else if (qStr.includes('480')) {
    qBadge = '📱 480p';
    qualityTitle = '📱 480p SD';
  }

  // Header display in Stremio left box
  const name = `GG Play PT\n${qBadge}`;

  const lines = [];

  // Line 1: Language badge (prominent PT-PT)
  if (isNational) {
    lines.push('🇵🇹 Produção Nacional (Cinema Português)');
  } else if (isPtPt) {
    lines.push('🇵🇹 Dobragem PT-PT (Portugal)');
  } else if (isPtBr) {
    lines.push('🇧🇷 Dobragem / Áudio PT-BR (Brasil)');
  }

  // Line 2: Stream Type / Delivery
  lines.push(`⚡ ${streamType}`);

  // Line 3: Resolution
  lines.push(qualityTitle);

  // Line 4: Audio track
  if (audio) {
    lines.push(audio);
  }

  // Line 5: Filename or extra info if available
  if (filename) {
    const cleanFn = filename.length > 45 ? filename.substring(0, 42) + '...' : filename;
    lines.push(`📁 ${cleanFn}`);
  }

  // Line 6: Provider tag
  const provTag = server ? `🏷️ Fonte: ${provider} (${server})` : `🏷️ Fonte: ${provider}`;
  lines.push(provTag);

  return {
    name,
    title: lines.join('\n')
  };
}

module.exports = {
  ISO_639_2_MAP,
  normalizeLanguage,
  formatSubtitleTrack,
  formatStreamCard
};
