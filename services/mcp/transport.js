const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { ListToolsRequestSchema, CallToolRequestSchema } = require('@modelcontextprotocol/sdk/types.js');
const { owner, origin, hash, live, quota } = require('./access');
const { Grant } = require('../../model/mcp');
const { allowed, catalog, permissions } = require('./catalog');
const { invoke, statusTool, cancelTool, safeError } = require('./operations');

module.exports = async (req,res) => {
  if (req.method !== 'POST') return res.set('Allow','POST').sendStatus(405);
  const token = /^Bearer ([\w-]{43})$/i.exec(req.get('authorization') || '')?.[1];
  const grant = token && await Grant.findOneAndUpdate({...live(),access:hash(token),accessUntil:{$gt:new Date()}},
    {$set:{lastSeen:new Date()}},{new:true});
  const actor = grant && await owner(grant.owner,grant.createdAt);
  if (!actor) {
    const metadata = origin()+'/.well-known/oauth-protected-resource/mcp';
    res.set('WWW-Authenticate','Bearer resource_metadata="'+metadata+'", scope="'+Object.keys(permissions).join(' ')+'"');
    return res.status(401).json({error:'invalid_token'});
  }
  if (!await quota('client:'+grant.clientId,120) || !await quota('owner:'+actor.id,240)) return res.set('Retry-After','60').sendStatus(429);
  const server = new Server({name:'creatoros',version:'1.0.0'},{capabilities:{tools:{}}});
  server.setRequestHandler(ListToolsRequestSchema,async () => {
    const entries = [...catalog.values()].filter(tool=>allowed(grant,tool));
    return {tools:[...entries.map(t=>t.publicTool),...(entries.some(t=>t.mode!=='read')?[statusTool,cancelTool]:[])]};
  });
  server.setRequestHandler(CallToolRequestSchema,async ({params})=>{
    try {
      const value = await invoke(grant,actor,params.name,params.arguments || {});
      const json = JSON.stringify({data:value});
      if (Buffer.byteLength(json)>100000) throw Object.assign(new Error(),{status:400});
      return {structuredContent:JSON.parse(json),content:[{type:'text',text:json}],isError:['failed','unconfirmed'].includes(value?.status)};
    } catch (err) {
      return {isError:true,content:[{type:'text',text:safeError(err)}]};
    }
  });
  const transport = new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  res.once('close',()=>server.close().catch(()=>{}));
  await server.connect(transport);
  await transport.handleRequest(req,res,req.body);
};
