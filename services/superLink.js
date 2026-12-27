'use strict';

const { isHttpUrl } = require('../utils/smartBioValidation');
// Exact hosts only. App identities come from their official Google Play listings.
const apps = [
  [['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'], 'YouTube', 'com.google.android.youtube'],
  [['instagram.com', 'www.instagram.com'], 'Instagram', 'com.instagram.android'],
  [['open.spotify.com'], 'Spotify', 'com.spotify.music'],
  [['amazon.in', 'www.amazon.in', 'm.amazon.in'], 'Amazon', 'in.amazon.mShop.android.shopping'],
  [['flipkart.com', 'www.flipkart.com', 'm.flipkart.com'], 'Flipkart', 'com.flipkart.android'],
];

function handoff(destination, userAgent = '') {
  if (!isHttpUrl(destination) || !destination.startsWith('https://') || !/Android|iPhone|iPad|iPod/i.test(userAgent)) return null;
  const host = new URL(destination).hostname;
  const app = apps.find(([hosts]) => hosts.includes(host));
  let appUrl = destination;
  if (/Android/i.test(userAgent) && app) {
    // Chrome requires a tapped anchor, not an automatic timer or redirect.
    // https://developer.chrome.com/docs/android/intents
    appUrl = `intent:${destination.slice('https:'.length)}#Intent;scheme=https;package=${app[2]};S.browser_fallback_url=${encodeURIComponent(destination)};end`;
  }
  return { destination, appUrl, appName: app?.[1] || host };
}

function redirect(req, res, destination, enabled) {
  if (enabled === true) {
    res.set('Cache-Control', 'private, no-store');
    res.vary('User-Agent');
  }
  const target = enabled === true && handoff(destination, req.get('user-agent') || '');
  if (!target) return res.redirect(302, destination);
  res.set('Cache-Control', 'private, no-store');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  return res.render('super-link', target);
}

module.exports = { handoff, redirect };
