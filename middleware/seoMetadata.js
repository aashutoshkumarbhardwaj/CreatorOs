'use strict';

const {getSiteUrl,buildPageSeo,serializeJsonLd}=require('../utils/seoCore');
const {features}=require('../utils/publicFeatures');
const {SMART_BIO_SUBPAGES}=require('../utils/smartBioSeo');
const {INSTATOOLS_PAGES}=require('../utils/instatoolsSeo');
const {SPONSORSHIP_PLATFORMS}=require('../utils/sponsorshipSeo');
const publicPaths=new Set(['/', '/features', '/sitemap', '/about', '/changelog', '/privacy', '/terms', '/contact', '/data-deletion',
  ...features.map(f=>'/features/'+f.slug),'/smart-bio',...SMART_BIO_SUBPAGES.map(p=>'/smart-bio/'+p.slug),
  '/instatools',...INSTATOOLS_PAGES.map(p=>'/instatools/'+p.slug),
  '/sponsorship-calculator',...SPONSORSHIP_PLATFORMS.map(p=>'/sponsorship-calculator/'+p.slug)]);

module.exports=function seoMetadata(req,res,next) {
  const normalized=req.path.toLowerCase().replace(/\/+$/, '') || '/';
  const isPublic=publicPaths.has(normalized);
  const context={origin:getSiteUrl(),path:req.path,robots:isPublic?'index, follow, max-image-preview:large':'noindex, nofollow'};
  // Only bundled, form-free marketing and discovery GETs may omit CSRF generation.
  // Login, public calculators and every state-changing request keep the normal token path.
  res.locals.cookieFreePublicPage=['GET','HEAD'].includes(req.method) && (
    ['/', '/features', '/sitemap', '/about', '/changelog', '/privacy', '/terms', '/contact', '/data-deletion', '/robots.txt',
      '/sitemap.xml', '/sitemap-static.xml', '/sitemap-sponsorship.xml', '/sitemap-instatools.xml',
      '/sitemap-smart-bio.xml', '/sitemap-pages.xml'].includes(req.path) ||
    features.some(f=>req.path==='/features/'+f.slug));
  res.locals.siteUrl=context.origin;
  res.locals.pageSeo=options=>buildPageSeo(options,context);
  res.locals.serializeJsonLd=serializeJsonLd;
  res.set('X-Robots-Tag',context.robots);
  if(isPublic&&req.path!==normalized&&['GET','HEAD'].includes(req.method))return res.redirect(301,normalized+req.originalUrl.slice(req.path.length));
  next();
};
