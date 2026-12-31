// Review-only staging workload. Published fixture pages only; no customer traffic.
import http from 'k6/http';
import {check,sleep} from 'k6';
const origin=__ENV.PUBLIC_PAGE_LOAD_ORIGIN;
if(__ENV.APPROVED_STAGING_LOAD!=='yes' || !/^https:\/\/[^/]+$/.test(origin || ''))throw Error('An explicitly approved HTTPS staging origin is required.');
if(/^https:\/\/(officialcreatoros\.vercel\.app|creatoros\.com)(:\d+)?$/i.test(origin))throw Error('Production origins are prohibited.');
const slugs=JSON.parse(open(__ENV.PUBLIC_PAGE_LOAD_SLUGS_FILE));
if(!Array.isArray(slugs)||!slugs.length||slugs.some(slug=>typeof slug!=='string'||!/^[a-z0-9-]{1,160}$/.test(slug)))throw Error('Provide owned synthetic published-page slugs.');
export const options={stages:[{duration:'2m',target:100},{duration:'3m',target:1000},{duration:'5m',target:5000},{duration:'5m',target:10000},{duration:'10m',target:10000},{duration:'2m',target:0}],thresholds:{http_req_failed:['rate<0.001'],http_req_duration:['p(95)<800','p(99)<1500'],checks:['rate>0.999']}};
export default function(){
  const slug=slugs[(__VU-1)%slugs.length];
  const response=http.get(origin+'/resources/'+slug,{tags:{route:'public_resource'}});
  check(response,{'published reader succeeds':r=>r.status===200,'public icons rendered':r=>r.body.includes('author-socials'),'no private-library runtime':r=>!r.body.includes('shared-profile-library.js')});
  sleep(20+Math.random()*40);
}
