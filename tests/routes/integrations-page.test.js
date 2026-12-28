process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'integrations-page-isolated-test-secret';
process.env.MCP_ENABLED = 'true';
process.env.MCP_ORIGIN = 'http://127.0.0.1:3087';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI','REDIS_URL','OPENAI_API_KEY']) delete process.env[key];
const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../../model/user');
const { Grant, Event, Operation, Request, Client } = require('../../model/mcp');
const { catalog } = require('../../services/mcp/catalog');
const { after } = require('../../services/mcp/access');
const app = require('../../index');
let creator,other,cookie;
const get = url=>request(app).get(url).set('Cookie',cookie).set('Accept','application/json');

beforeAll(async()=>{
  creator = await User.create({name:'Integration Fixture',email:'integrations@fixture.test',password:'test-only',isVerified:true});
  other = await User.create({name:'Other Fixture',email:'other-integration@fixture.test',password:'test-only',isVerified:true});
  cookie = 'token='+jwt.sign({id:creator.id,email:creator.email,name:creator.name},process.env.JWT_SECRET);
});

test('protected read-only status returns real catalog metadata without issuing access',async()=>{
  expect((await request(app).get('/integrations/status').set('Accept','application/json')).status).toBe(401);
  const models = [Grant,Event,Operation,Request,Client].filter(Boolean);
  const before = await Promise.all(models.map(model=>model.countDocuments()));
  const response = await get('/integrations/status');
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toContain('no-store');
  expect(response.body).toEqual({enabled:true,endpoint:process.env.MCP_ORIGIN+'/mcp',toolCount:catalog.size+2});
  expect(await Promise.all(models.map(model=>model.countDocuments()))).toEqual(before);
  expect(JSON.stringify(response.body)).not.toMatch(/token|clientId|accessUntil|secret/i);
});

test('disabled status and page do not offer fabricated connections or setup commands',async()=>{
  process.env.MCP_ENABLED = 'false';
  try {
    expect((await get('/integrations/status')).body).toEqual({enabled:false,endpoint:null,toolCount:0});
    const page = await get('/integrations');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Agent connections are disabled');
    expect(page.text).not.toContain('id="agent-command"');
    expect(page.text).not.toContain('id="agent-handshake"');
    expect(page.text).toContain('No connection activity yet');
  } finally { process.env.MCP_ENABLED = 'true'; }
});

test('page renders real owner grants/activity, reference controls and no other account data',async()=>{
  const shared = {clientId:'fixture',scopes:['links:read'],resource:process.env.MCP_ORIGIN+'/mcp',expiresAt:after(3600),access:'fixture-digest',accessUntil:after(600)};
  await Grant.create({...shared,owner:creator.id,name:'Authorized fixture'});
  await Grant.create({...shared,access:'other-fixture-digest',owner:other.id,name:'Private other agent'});
  await Event.create({owner:creator.id,name:'Authorized fixture',clientId:'fixture',tool:'list_links',outcome:'completed',expiresAt:after(3600)});
  await Event.create({owner:other.id,name:'Private other agent',clientId:'fixture',tool:'private_other_action',outcome:'completed',expiresAt:after(3600)});
  const page = await get('/integrations');
  expect(page.status).toBe(200);
  for(const text of ['Copy client setup','Authorize in browser','Start prompting','Test handshake','Server address &amp; permissions preview','Authorized fixture','list_links','completed','data-agent-prompt=','id="agent-all"']) expect(page.text).toContain(text);
  for(const text of ['Private other agent','private_other_action','fixture-digest']) expect(page.text).not.toContain(text);
  expect(page.text).toMatch(/<option>Codex CLI<\/option><option>Claude Code<\/option><option>Hermes Agent<\/option><option>Other MCP client<\/option>/);
  expect(page.text).toContain('<option>Cursor</option><option>Windsurf</option>');
  expect(page.text).toContain('action="/integrations/revoke"');
  expect(page.text).toContain(catalog.size+2+' MCP tools in catalog');
});
