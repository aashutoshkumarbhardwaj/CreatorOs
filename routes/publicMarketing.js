'use strict';
const router=require('express').Router();
const {features,findFeature}=require('../utils/publicFeatures');
const {getSiteUrl}=require('../utils/seoCore');
const {approvedShowcase}=require('../utils/customerShowcase');

const faqs=[
  ['What can I do in CreatorOS?','Publish Bio and resource pages, share links and files, plan content, track recorded activity and organize creator business workflows. Each feature page explains its current controls and setup requirements.'],
  ['Are my drafts public?','No. Private drafts and workspace records require authentication. Bio and Creator Pages publish a separate public snapshot only after explicit review.'],
  ['Can I connect my own AI agent?','MCP-compatible clients can use supported tools after browser authentication and scope consent. Consequential publishing and activation actions retain separate approvals.'],
  ['Does Instagram automation work immediately?','Live delivery needs an eligible account, Meta permissions/app review and a configured queue/worker. You can inspect supported workflows in the simulator first.']
];

function graph(origin,feature) {
  const path=feature?'/features/'+feature.slug:'/';
  const data=[{'@context':'https://schema.org','@type':'WebSite','@id':origin+'/#website',url:origin+'/',name:'CreatorOS'},
    {'@context':'https://schema.org','@type':'Organization','@id':origin+'/#organization',name:'CreatorOS',url:origin+'/',logo:origin+'/assets/branding/icon-light.svg'}];
  if(feature)data.push({'@context':'https://schema.org','@type':'WebPage',name:feature.title,description:feature.description,url:origin+path,
    isPartOf:{'@id':origin+'/#website'},about:{'@type':'SoftwareApplication',name:feature.name,applicationCategory:'BusinessApplication',operatingSystem:'Web'}});
  else data.push({'@context':'https://schema.org','@type':'ItemList',name:'CreatorOS features',itemListElement:features.map((f,index)=>({'@type':'ListItem',position:index+1,name:f.name,url:origin+'/features/'+f.slug}))});
  if(feature)data.push({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
    {'@type':'ListItem',position:1,name:'Home',item:origin+'/'},
    {'@type':'ListItem',position:2,name:'Features',item:origin+'/features'},
    {'@type':'ListItem',position:3,name:feature.name,item:origin+path}
  ]});
  return data;
}

function renderLanding(req,res) {
  // Home redirects authenticated visitors before this handler; never cache that redirect as public content.
  res.set('Cache-Control','private, no-store');
  return res.render('services-hub',{features,showcase:approvedShowcase(),faqs,jsonLd:graph(getSiteUrl()),groups:[...new Set(features.map(f=>f.group))]});
}

router.get('/features',(req,res)=>{
  res.set('Cache-Control','public, max-age=300, s-maxage=3600');
  res.render('public-features',{features,groups:[...new Set(features.map(f=>f.group))]});
});
router.get('/features/:slug',(req,res)=>{
  const feature=findFeature(req.params.slug);
  if(!feature)return res.status(404).set('X-Robots-Tag','noindex, nofollow').render('404',{url:req.originalUrl});
  res.set('Cache-Control','public, max-age=300, s-maxage=3600');
  res.render('public-feature',{feature,features,jsonLd:graph(getSiteUrl(),feature)});
});
router.get('/sitemap',(req,res)=>{
  res.set('Cache-Control','public, max-age=300, s-maxage=3600');
  res.render('public-site-map',{features});
});

module.exports={router,renderLanding,faqs,graph};
