// Review-only staging workload. Never run against production or shared accounts.
// Each VU needs a distinct, authorized synthetic user's normal session cookie.
import http from 'k6/http';
import {check,sleep} from 'k6';
import {SharedArray} from 'k6/data';
const target=__ENV.ANALYTICS_LOAD_ORIGIN;
if(['https://creatorstool.in','https://www.creatorstool.in','https://officialcreatoros.vercel.app','https://creatoros.com'].includes(target))throw Error('Known production origins are prohibited.');
if(__ENV.APPROVED_STAGING_LOAD!=='yes'||!target||!/^https:\/\/[^/]+$/.test(target))throw Error('An explicitly approved HTTPS staging origin is required.');
const accounts=new SharedArray('isolated staging accounts',()=>{const rows=JSON.parse(open(__ENV.ANALYTICS_LOAD_ACCOUNTS_FILE));if(!Array.isArray(rows)||rows.some(row=>typeof row.cookie!=='string')||new Set(rows.map(row=>row.cookie)).size!==rows.length)throw Error('Each account needs its own authorized session.');return rows;});
if(accounts.length<10000)throw Error('Provide 10,000 distinct authorized synthetic accounts.');
export const options={
  stages:[{duration:'2m',target:100},{duration:'3m',target:1000},{duration:'5m',target:5000},{duration:'5m',target:10000},{duration:'10m',target:10000},{duration:'2m',target:0}],
  thresholds:{http_req_failed:['rate<0.001'],http_req_duration:['p(95)<800','p(99)<1500'],checks:['rate>0.999']},
  discardResponseBodies:false
};
export default function(){
  const account=accounts[__VU-1];
  const res=http.get(target+'/api/analytics/summary?range=30',{headers:{Cookie:account.cookie,Accept:'application/json'},tags:{route:'analytics_summary'}});
  let data;try{data=res.json();}catch{}
  check(res,{'authenticated summary succeeds':r=>r.status===200,'no partial source failures':()=>Array.isArray(data?.data?.issues)&&data.data.issues.length===0});
  // Representative reading time, not an unsolicited automatic poll in the app.
  sleep(30+Math.random()*30);
}
