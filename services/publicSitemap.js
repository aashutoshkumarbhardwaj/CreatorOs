'use strict';

const connectDB=require('../connect');
const BioProfile=require('../model/bioProfile');
const ResourcePage=require('../model/resourcePage');
const {features}=require('../utils/publicFeatures');
const {buildUrlSetXml,buildSitemapIndexXml}=require('../utils/seoCore');
const {buildSmartBioSitemapXml}=require('../utils/smartBioSeo');

const PAGE_SIZE=1000;
const MAX_SITEMAPS=50000;
const profileFilter={publishingStatus:'published',publishedContent:{$ne:null},'publishedContent.seo.indexable':true};
const pageFilter={status:'published',publishedContent:{$ne:null},'publishedContent.seo.indexable':{$ne:false}};

function pageNumber(value) {
  if(value===undefined)return 1;
  if(typeof value!=='string'||!/^\d{1,5}$/.test(value)||Number(value)<1||Number(value)>MAX_SITEMAPS) {
    const error=new Error('Invalid sitemap page.');error.status=400;throw error;
  }
  return Number(value);
}

async function ready() {
  if(process.env.USE_MOCK_DB==='true')return false;
  await connectDB();return true;
}

function staticSitemap(origin) {
  return buildUrlSetXml(['/', '/features', '/sitemap', '/about', '/changelog', '/privacy', '/terms', '/contact', '/data-deletion',
    ...features.map(f=>'/features/'+f.slug)].map(path=>({loc:origin+path})));
}

async function sitemapIndex(origin) {
  let bioCount=0,pageCount=0;
  if(await ready()) [bioCount,pageCount]=await Promise.all([
    BioProfile.countDocuments(profileFilter),ResourcePage.countDocuments(pageFilter)
  ]);
  const bioPages=Math.max(1,Math.ceil(bioCount/PAGE_SIZE));
  const resourcePages=Math.max(1,Math.ceil(pageCount/PAGE_SIZE));
  if(bioPages+resourcePages+3>MAX_SITEMAPS)throw new Error('Sitemap index size limit reached.');
  const locations=['/sitemap-static.xml','/sitemap-sponsorship.xml','/sitemap-instatools.xml'];
  for(let n=1;n<=bioPages;n++)locations.push('/sitemap-smart-bio.xml'+(n===1?'':'?page='+n));
  for(let n=1;n<=resourcePages;n++)locations.push('/sitemap-pages.xml'+(n===1?'':'?page='+n));
  return buildSitemapIndexXml(locations.map(path=>origin+path));
}

async function publishedSitemap(kind,origin,page) {
  const model=kind==='bio'?BioProfile:ResourcePage;
  const filter=kind==='bio'?profileFilter:pageFilter;
  let documents=[];
  if(await ready()) {
    const count=await model.countDocuments(filter);
    if(page>Math.max(1,Math.ceil(count/PAGE_SIZE))) {const error=new Error('Sitemap page not found.');error.status=404;throw error;}
    documents=await model.find(filter).select(kind==='bio'?'handle publishedAt':'slug publishedAt')
      .sort({_id:1}).skip((page-1)*PAGE_SIZE).limit(PAGE_SIZE).lean();
  } else if(page!==1) {const error=new Error('Sitemap page not found.');error.status=404;throw error;}
  if(kind==='bio')return buildSmartBioSitemapXml(origin,documents,{includeStatic:page===1});
  return buildUrlSetXml(documents.filter(doc=>typeof doc.slug==='string'&&doc.slug).map(doc=>({
    loc:origin+'/resources/'+encodeURIComponent(doc.slug),lastmod:doc.publishedAt
  })));
}

module.exports={PAGE_SIZE,profileFilter,pageFilter,pageNumber,staticSitemap,sitemapIndex,publishedSitemap};
