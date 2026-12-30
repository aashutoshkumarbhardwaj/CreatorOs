'use strict';

const router=require('express').Router();
const {getSiteUrl}=require('../utils/seoCore');
const {buildRobotsTxt,buildSponsorshipSitemapXml}=require('../utils/sponsorshipSeo');
const {buildInstaToolsSitemapXml}=require('../utils/instatoolsSeo');
const {staticSitemap,sitemapIndex,publishedSitemap,pageNumber}=require('../services/publicSitemap');

const xml=builder=>async(req,res)=>{
  try {
    const body=await builder(req,getSiteUrl());
    res.set({'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=300, s-maxage=600'});
    res.send(body);
  } catch(error) {
    const status=[400,404].includes(error.status)?error.status:503;
    res.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});
    if(status===503)res.set('Retry-After','60');
    res.status(status).type('text/plain').send(status===503?'Sitemap temporarily unavailable.':error.message);
  }
};

router.get('/robots.txt',(req,res)=>res.type('text/plain').set('Cache-Control','public, max-age=3600').send(buildRobotsTxt(getSiteUrl())));
router.get('/sitemap.xml',xml((_req,origin)=>sitemapIndex(origin)));
router.get('/sitemap-static.xml',xml((_req,origin)=>staticSitemap(origin)));
router.get('/sitemap-sponsorship.xml',xml((_req,origin)=>buildSponsorshipSitemapXml(origin)));
router.get('/sitemap-instatools.xml',xml((_req,origin)=>buildInstaToolsSitemapXml(origin)));
router.get('/sitemap-smart-bio.xml',xml((req,origin)=>publishedSitemap('bio',origin,pageNumber(req.query.page))));
router.get('/sitemap-pages.xml',xml((req,origin)=>publishedSitemap('pages',origin,pageNumber(req.query.page))));
module.exports=router;
