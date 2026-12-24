const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const { isPrivateIP } = require('./ssrf');

function cleanInputUrl(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) {
    throw new Error('Enter a valid video, reel, ad, or product URL (up to 2,048 characters).');
  }
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
  } catch {
    throw new Error('Enter a valid public HTTP or HTTPS URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only public HTTP or HTTPS links are supported.');
  }
  if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || isPrivateIP(url.hostname.replace(/^\[|\]$/g, ''))) {
    throw new Error('Private or local network links cannot be analyzed.');
  }
  return url;
}

function identifyContent(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) {
    let id = null;
    let resourceType = 'video';
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] || null;
    else if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (/^\/(shorts|embed|live)\/[^/]+/.test(url.pathname)) {
      const [, kind, value] = url.pathname.split('/');
      id = value;
      resourceType = kind === 'shorts' ? 'short' : 'video';
    } else if (/^\/@[^/]+/.test(url.pathname) || /^\/(channel|c|user)\/[^/]+/.test(url.pathname)) {
      resourceType = 'channel';
    }
    return { platform: 'YouTube', resourceType, resourceId: id, canonicalUrl: id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : url.origin + url.pathname };
  }
  if (host === 'instagram.com') {
    const parts = url.pathname.split('/').filter(Boolean);
    const kind = parts[0];
    const isMedia = ['reel', 'reels', 'p', 'tv'].includes(kind);
    return { platform: 'Instagram', resourceType: isMedia ? (kind.startsWith('reel') ? 'reel' : 'post') : 'profile', resourceId: isMedia ? (parts[1] || null) : null, canonicalUrl: `https://www.instagram.com/${parts.join('/')}${parts.length ? '/' : ''}` };
  }
  if (host === 'facebook.com' || host === 'fb.watch') {
    const adLibrary = url.pathname.includes('/ads/library');
    return { platform: 'Facebook', resourceType: adLibrary ? 'ad-library' : (/\/videos?\//.test(url.pathname) || host === 'fb.watch' ? 'video' : 'page-or-post'), resourceId: null, canonicalUrl: url.toString() };
  }
  if (host === 'x.com' || host === 'twitter.com') {
    return { platform: 'X', resourceType: /\/status\//.test(url.pathname) ? 'post' : 'profile', resourceId: url.pathname.match(/\/status\/(\d+)/)?.[1] || null, canonicalUrl: `https://x.com${url.pathname}` };
  }
  if (host === 'tiktok.com') return { platform: 'TikTok', resourceType: /\/video\//.test(url.pathname) ? 'video' : 'profile', resourceId: url.pathname.match(/\/video\/(\d+)/)?.[1] || null, canonicalUrl: url.toString() };
  if (host === 'ads.google.com') return { platform: 'Google Ads', resourceType: 'ad', resourceId: null, canonicalUrl: url.toString() };
  if (host === 'bio.link' || host.endsWith('.bio.link')) return { platform: 'Bio link', resourceType: 'landing-page', resourceId: null, canonicalUrl: url.toString() };
  return { platform: 'Website', resourceType: 'landing-page-or-product', resourceId: null, canonicalUrl: url.toString() };
}

function capabilityFor(content, hasYoutubeApiKey) {
  if (content.platform === 'YouTube' && content.resourceId) {
    return {
      publicMetadata: hasYoutubeApiKey ? 'available' : 'needs_api_key',
      publicCounters: hasYoutubeApiKey ? 'available' : 'needs_api_key',
      privateAnalytics: 'needs_creator_oauth',
      creativeBreakdown: 'needs_authorized_upload_or_transcript',
      publicCountersNote: 'Public view, like and comment counts may be returned when YouTube exposes them for this video.',
    };
  }
  if (['Instagram', 'Facebook', 'TikTok', 'X'].includes(content.platform)) {
    return { publicMetadata: 'limited_or_provider_dependent', publicCounters: 'not_connected', privateAnalytics: 'needs_owner_authorization', creativeBreakdown: 'needs_authorized_upload_or_transcript', publicCountersNote: 'This app does not currently retrieve public metrics for this platform.' };
  }
  return { publicMetadata: 'not_connected', publicCounters: 'not_connected', privateAnalytics: 'not_available_from_public_url', creativeBreakdown: 'needs_authorized_upload_or_transcript', publicCountersNote: 'A URL alone does not expose analytics for this page.' };
}

async function analyzeContentUrl(value, options = {}) {
  const url = cleanInputUrl(value);
  const content = identifyContent(url);
  const apiKey = options.youtubeApiKey ?? process.env.YOUTUBE_API_KEY;
  const result = {
    content,
    dataSource: 'publicly_observed',
    analyzedAt: new Date().toISOString(),
    metrics: [],
    capabilities: capabilityFor(content, Boolean(apiKey)),
    findings: [],
    nextSteps: [],
  };

  if (content.platform === 'YouTube' && content.resourceId && apiKey) {
    const requestUrl = new URL('https://youtube.googleapis.com/youtube/v3/videos');
    requestUrl.search = new URLSearchParams({ part: 'snippet,statistics,contentDetails', id: content.resourceId, key: apiKey }).toString();
    const fetcher = options.fetch || global.fetch;
    let response;
    try {
      response = await fetcher(requestUrl, { method: 'GET', signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' }, redirect: 'error' });
    } catch {
      throw new Error('YouTube metadata service could not be reached. Try again later.');
    }
    if (!response.ok) {
      if (response.status === 403) throw new Error('YouTube public metadata is unavailable. Check the API key, quota, and YouTube Data API v3 configuration.');
      if (response.status === 404) throw new Error('YouTube could not retrieve this video. It may be private, deleted, or unavailable.');
      throw new Error('YouTube metadata could not be retrieved right now. Try again later.');
    }
    const payload = await response.json();
    const video = payload.items?.[0];
    if (!video) throw new Error('YouTube could not retrieve this video. It may be private, deleted, or unavailable.');
    result.content.title = video.snippet?.title || null;
    result.content.description = video.snippet?.description || null;
    result.content.channelTitle = video.snippet?.channelTitle || null;
    result.content.publishedAt = video.snippet?.publishedAt || null;
    result.content.thumbnailUrl = video.snippet?.thumbnails?.high?.url || video.snippet?.thumbnails?.medium?.url || null;
    result.content.duration = video.contentDetails?.duration || null;
    for (const [key, label] of [['viewCount', 'Views'], ['likeCount', 'Likes'], ['commentCount', 'Comments']]) {
      const raw = video.statistics?.[key];
      if (raw !== undefined && /^\d+$/.test(String(raw))) result.metrics.push({ name: label, value: Number(raw), unit: 'count', source: 'YouTube Data API v3', classification: 'publicly_observed', collectedAt: result.analyzedAt });
    }
    result.findings.push('These are public counters observed at analysis time; they are not reach, watch time, retention, impressions, or conversion analytics.');
    result.nextSteps.push('Connect the channel to retrieve authorized YouTube Analytics where supported.', 'Upload an authorized video or transcript for timestamped creative analysis.');
  } else if (content.platform === 'YouTube' && content.resourceId) {
    result.findings.push('YouTube public counters are not configured. The platform and video were identified, but no metrics were invented.');
    result.nextSteps.push('Configure YOUTUBE_API_KEY to retrieve public video metadata and counters.', 'Connect the channel with OAuth for private analytics such as watch time and retention.', 'Upload an authorized video or transcript for creative analysis.');
  } else {
    result.findings.push('The link was classified, but this platform does not yet have a verified live data adapter configured.');
    result.nextSteps.push('Connect an authorized platform account or upload an analytics export to unlock private metrics.', 'Upload an authorized creative or transcript for analysis.');
  }
  return result;
}

module.exports = { cleanInputUrl, identifyContent, capabilityFor, analyzeContentUrl };
