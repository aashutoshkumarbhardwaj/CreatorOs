const express = require('express');
const { origin, live, random, hash, after, owner, record, revoke } = require('../services/mcp/access');
const { Grant, Request, Event, Operation } = require('../model/mcp');
const { protect, preventContributorWrites } = require('../middleware/auth');
const router = express.Router();
const oauth = origin() && require('../services/mcp/oauth')();
function guard(req,res,next) {
  const base = origin();
  res.set('Cache-Control','private, no-store');
  if (!base) return res.sendStatus(404);
  // Only enable this option behind an ingress which replaces forwarded headers.
  const secure = req.secure || (process.env.MCP_BEHIND_TLS_PROXY === 'true' && req.get('x-forwarded-proto') === 'https');
  if (req.get('host') !== new URL(base).host || (base.startsWith('https:') && !secure)) return res.sendStatus(403);
  if (req.get('origin') && req.get('origin')!==base) return res.sendStatus(403);
  next();
}
// The SDK's public registration and token endpoints never read browser sessions.
function protocol(req,res,next) {
  if (!/^\/(?:mcp|authorize|register|token|revoke|\.well-known\/oauth-(?:authorization-server|protected-resource\/mcp))\/?$/.test(req.path)) return next();
  guard(req,res,()=>{
    try {
      if (req.path.replace(/\/$/,'')==='/mcp') {
        return require('../services/mcp/transport')(req,res).catch(next);
      }
      if (!oauth) return res.sendStatus(404);
      return oauth(req,res,next);
    } catch(err) { next(err); }
  });
}

function flow(req) {
  return {browser:hash(req.cookies.mcpFlow || ''),resource:origin()+'/mcp',expiresAt:{$gt:new Date()}};
}
router.use('/integrations',protect,preventContributorWrites,async (req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  res.set('Referrer-Policy','same-origin');
  if (!req.cookies.token) return res.sendStatus(403);
  const user = await owner(req.user.id);
  if (!user || user.email !== req.user.email) return res.status(403).send('Sign in with a verified creator account.');
  res.locals.user = {...user,initials:user.name.slice(0,1).toUpperCase()};
  next();
});
router.get('/integrations/consent',guard,async(req,res)=>{
  const pending = await Request.findOneAndUpdate(flow(req),{$set:{consentOwner:req.user.id}},{new:true});
  if (!pending) return res.redirect('/integrations?notice=expired');
  const {permissions} = require('../services/mcp/catalog');
  const {consentGroups} = require('../services/mcp/consent');
  res.render('integrations',{pending,permissions,consentGroups:consentGroups(pending.scopes),endpoint:pending.resource});
});
router.post('/integrations/consent',guard,async(req,res)=>{
  if (req.body.account!==String(req.user.id)) return res.sendStatus(403);
  if (typeof req.body.requestId !== 'string' || !/^[a-f0-9]{24}$/.test(req.body.requestId)) return res.sendStatus(400);
  const pending = await Request.findOneAndDelete({...flow(req),_id:req.body.requestId,consentOwner:req.user.id});
  if (!pending) return res.status(409).send('Connection request expired. Restart sign-in in your agent.');
  res.clearCookie('mcpFlow',{path:'/'});
  const target = new URL(pending.redirect);
  target.searchParams.set('state',pending.state);
  target.searchParams.set('iss',origin()+'/');
  const scopes = pending.scopes.filter(k=>[req.body.scopes].flat().includes(k));
  const info = {owner:req.user.id,clientId:pending.clientId,name:pending.name};
  if (req.body.decision!=='allow' || !scopes.some(k=>k!=='offline_access')) {
    await record(info,'consent','denied');
    target.searchParams.set('error','access_denied');
  } else {
    const code = random();
    const grant = await Grant.create({...info,scopes,resource:pending.resource,redirect:pending.redirect,
      code:hash(code),challenge:pending.challenge,codeUntil:after(90),expiresAt:after(scopes.includes('offline_access')?30*86400:900)});
    await record(grant,'consent','allowed');
    target.searchParams.set('code',code);
  }
  res.redirect(303,target.href);
});
// Browser diagnostics expose configuration, never credentials or an OAuth grant.
router.get('/integrations/status',async(req,res)=>{
  const base = origin();
  const {catalog} = require('../services/mcp/catalog');
  res.json({enabled:Boolean(base),endpoint:base ? base+'/mcp':null,toolCount:base ? catalog.size+2:0});
});
router.get('/integrations',async(req,res)=>{
  const filter = {owner:req.user.id};
  const [grants,events,queue] = await Promise.all([
    Grant.find({...filter,revoked:null,expiresAt:{$gt:new Date()},access:{$exists:true}}).select('clientId name scopes lastSeen expiresAt accessUntil').sort({createdAt:-1}).lean(),
    Event.find(filter).sort({createdAt:-1}).limit(15).lean(),
    Operation.find({...filter,status:'pending',reviewUntil:{$gt:new Date()}}).select('+input').sort({createdAt:-1}).limit(20).lean()
  ]);
  const {permissions,catalog} = require('../services/mcp/catalog');
  const reviews = await Promise.all(queue.map(async op=>{
    const grant = grants.find(g=>String(g._id)===String(op.grant));
    if (!grant || !origin()) return null;
    let data;
    try {
      const current = await require('../services/mcp/operations').review(op.tool,op.input,req.user.id);
      if (current.snapshot===op.snapshot) data = current.data;
    } catch { /* Missing targets can only be rejected. */ }
    return { ...op, data, name:grant.name };
  }));
  const notices = {expired:'Request expired. Restart sign-in from your agent.',revoked:'Access revoked.',rejected:'Request declined.',
    completed:'Change saved.',failed:'Could not confirm this change. Check its current status.',stale:'Request changed or expired. Ask for a new preview.'};
  res.render('integrations',{pending:null,grants,events,reviews:reviews.filter(Boolean),permissions,
    toolCount:origin() ? catalog.size+2:0,
    endpoint:origin() ? origin()+'/mcp':null,notice:Object.hasOwn(notices,req.query.notice)?notices[req.query.notice]:''});
});
router.post('/integrations/revoke',async(req,res)=>{
  const filter = {owner:req.user.id,revoked:null};
  if (req.body.id!=='all') {
    if (!/^[a-f\d]{24}$/.test(req.body.id)) return res.sendStatus(400);
    filter._id=req.body.id;
  }
  const grants = await Grant.find(filter);
  await Promise.all(grants.map(revoke));
  res.redirect(303,'/integrations?notice=revoked');
});
router.post('/integrations/decision',guard,async(req,res)=>{
  if (!['approve','reject'].includes(req.body.decision) || !/^[a-f\d]{24}$/.test(req.body.id)) return res.sendStatus(400);
  try {
    const result = await require('../services/mcp/operations').decision(req.user.id,req.body.id,req.body.decision==='approve');
    res.redirect(303,'/integrations?notice='+(result ? result.status==='completed'?'completed':'failed':'rejected'));
  } catch (err) {
    if (err.status===409) return res.redirect(303,'/integrations?notice=stale');
    throw err;
  }
});
module.exports = { protocol, router, flow };
