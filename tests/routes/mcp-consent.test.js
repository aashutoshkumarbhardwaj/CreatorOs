process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'mcp-consent-isolated-test-secret';
process.env.MCP_ENABLED = 'true';
process.env.MCP_ORIGIN = 'http://127.0.0.1:3087';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI','REDIS_URL','OPENAI_API_KEY']) delete process.env[key];
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const User = require('../../model/user');
const { Request, Grant } = require('../../model/mcp');
const { permissions } = require('../../services/mcp/catalog');
const { consentGroups, groups } = require('../../services/mcp/consent');
const { after, hash } = require('../../services/mcp/access');
const app = require('../../index');
let user;
const csrf = 'isolated-consent-test-csrf';

beforeAll(async()=>{
  user = await User.create({name:'Ashutosh <script>unsafe()</script>',email:'consent@fixture.test',password:'test-only',isVerified:true});
});
async function flow(scopes=Object.keys(permissions)) {
  const browser=randomUUID();
  const pending=await Request.create({browser:hash(browser),clientId:'local-fixture',name:'Client <img src=x onerror=unsafe()>',
    redirect:'http://127.0.0.1:39129/callback',resource:process.env.MCP_ORIGIN+'/mcp',scopes,state:'fixture',expiresAt:after(600)});
  const cookie=[`token=${jwt.sign({id:user.id,email:user.email},process.env.JWT_SECRET)}`,`mcpFlow=${browser}`,`_csrf=${csrf}`];
  const get=()=>request(app).get('/integrations/consent').set('Host','127.0.0.1:3087').set('Cookie',cookie);
  const post=(form={})=>request(app).post('/integrations/consent').set('Host','127.0.0.1:3087').set('Cookie',cookie).set('Accept','application/json').type('form').send({_csrf:csrf,account:user.id,requestId:pending.id,decision:'allow',...form});
  return {pending,get,post};
}

test('five groups partition the entire permission catalog once and never add requested access',()=>{
  expect(groups).toHaveLength(5);
  const scopes=groups.flatMap(group=>group.scopes);
  expect(scopes.sort()).toEqual(Object.keys(permissions).sort());
  expect(new Set(scopes).size).toBe(scopes.length);
  expect(consentGroups(['bio:draft','offline_access','bio:draft']).flatMap(group=>group.scopes)).toEqual(['bio:draft','offline_access']);
  expect(consentGroups([])).toHaveLength(5);
  expect(consentGroups([]).flatMap(group=>group.scopes)).toEqual([]);
});

test('mounted consent renders escaped identity, five native groups and only requested scope checkboxes',async()=>{
  const {get}=await flow(['bio:draft','offline_access']);
  const page=await get();
  expect(page.status).toBe(200);
  expect(page.headers['cache-control']).toContain('no-store');
  expect(page.text).toContain('Continue as Ashutosh &lt;script&gt;unsafe()&lt;/script&gt;');
  expect(page.text).toContain('Client &lt;img src=x onerror=unsafe()&gt;');
  expect(page.text).not.toContain('<script>unsafe()');
  expect((page.text.match(/data-consent-group="/g)||[])).toHaveLength(5);
  expect((page.text.match(/Not requested by this agent/g)||[])).toHaveLength(3);
  expect([...page.text.matchAll(/name="scopes" value="([^"]+)"/g)].map(match=>match[1])).toEqual(['bio:draft','offline_access']);
  expect(page.text).not.toMatch(/value="offline_access" checked/);
  expect(page.text).toContain('data-consent-enhancement hidden');
});

test('consent grants only selected requested scopes and cannot be replayed',async()=>{
  const {pending,get,post}=await flow(['links:read','bio:read','offline_access']);
  await get();
  const response=await post({scopes:['links:read','crm:write','not-a-scope']});
  expect(response.status).toBe(303);
  expect(new URL(response.headers.location).searchParams.has('code')).toBe(true);
  const grant=await Grant.findOne({clientId:pending.clientId,code:{$exists:true}}).sort({createdAt:-1});
  expect(grant.scopes).toEqual(['links:read']);
  expect(grant.expiresAt.getTime()-Date.now()).toBeLessThanOrEqual(900000);
  expect((await post({scopes:['links:read']})).status).toBe(409);
});

test.each([{scopes:[]},{scopes:['offline_access']}])('empty or ongoing-only selection denies the connection: %j',async ({scopes})=>{
  const {get,post}=await flow(['links:read','offline_access']);
  await get();
  const before=await Grant.countDocuments();
  const response=await post({scopes});
  expect(response.status).toBe(303);
  expect(new URL(response.headers.location).searchParams.get('error')).toBe('access_denied');
  expect(await Grant.countDocuments()).toBe(before);
});

test('CSRF and changed account cannot authorize a grouped request',async()=>{
  const {get,post,pending}=await flow(['links:read']);
  await get();
  expect((await post({_csrf:'wrong',scopes:['links:read']})).status).toBe(403);
  expect((await post({account:'another-user',scopes:['links:read']})).status).toBe(403);
  expect(await Request.exists({_id:pending.id})).toBeTruthy();
});
