'use strict';

const express = require('express');
const { templates } = require('../public/js/bio-registry');
const { getSiteUrl } = require('../utils/sponsorshipSeo');
const {
  SMART_BIO_SUBPAGES,
  getSmartBioSeo,
  buildSmartBioJsonLd,
} = require('../utils/smartBioSeo');

const router = express.Router();

function renderPublicSmartBio(req, res) {
  const slug = req.params.subpage || '';
  const pageMeta = getSmartBioSeo(slug);
  if (!pageMeta) {
    return res.status(404).render('404', { url: req.originalUrl });
  }
  const siteUrl = getSiteUrl(req);
  const canonical = pageMeta.slug
    ? `${siteUrl}/smart-bio/${pageMeta.slug}`
    : `${siteUrl}/smart-bio`;

  const featuredTemplates = templates.slice(0, pageMeta.slug === 'templates' ? 48 : 12);

  res.set('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  return res.render('smart-bio-public', {
    pageMeta,
    canonical,
    siteUrl,
    subpages: SMART_BIO_SUBPAGES,
    featuredTemplates,
    totalTemplates: templates.length,
    jsonLd: buildSmartBioJsonLd(pageMeta, siteUrl),
  });
}

router.get('/smart-bio', renderPublicSmartBio);
router.get('/smart-bio/:subpage', renderPublicSmartBio);

module.exports = router;
