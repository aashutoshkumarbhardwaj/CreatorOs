const express=require('express');const request=require('supertest');
const {BRAND}=require('../utils/brand');const {getSiteUrl}=require('../utils/seoCore');
const {isAllowedOrigin}=require('../utils/corsPolicy');
const original={...process.env};afterEach(()=>{process.env={...original};});
test('production branding, SEO fallback and configured CORS use the official domain',()=>{
 for(const key of ['SITE_URL','APP_URL','BASE_URL','BIO_PUBLIC_ORIGIN'])delete process.env[key];
 expect(BRAND.siteUrl).toBe('https://creatorstool.in');expect(getSiteUrl()).toBe('https://creatorstool.in');
 expect(isAllowedOrigin('https://creatorstool.in',{NODE_ENV:'production',SITE_URL:'https://creatorstool.in'})).toBe(true);
 expect(isAllowedOrigin('https://attacker.example',{NODE_ENV:'production',SITE_URL:'https://creatorstool.in'})).toBe(false);
});
test('www redirects ordinary reads, preserving query, but never redirects OAuth, webhooks or writes',async()=>{
 process.env.CANONICAL_HOST_REDIRECT_ENABLED='true';
 const app=express();app.use(require('../middleware/canonicalHost'));app.use((req,res)=>res.status(200).send('unchanged'));
 const res=await request(app).get('/b/studio?from=site').set('Host','www.creatorstool.in');expect(res.status).toBe(308);expect(res.headers.location).toBe('https://creatorstool.in/b/studio?from=site');
 for(const path of ['/api/instagram/oauth/callback?code=test','/api/instagram/webhook?hub.mode=subscribe','/auth/google/callback?code=test'])expect((await request(app).get(path).set('Host','www.creatorstool.in')).status).toBe(200);
 expect((await request(app).post('/api/webhooks/instagram').set('Host','www.creatorstool.in')).status).toBe(200);
 expect((await request(app).get('/u/old-link').set('Host','officialcreatoros.vercel.app')).status).toBe(200);
});
