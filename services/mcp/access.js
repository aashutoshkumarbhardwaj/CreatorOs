const crypto = require('node:crypto');
const { Grant, Event, Operation, Counter } = require('../../model/mcp');
const User = require('../../model/user');
const random = () => crypto.randomBytes(32).toString('base64url');
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const after = seconds => new Date(Date.now() + seconds * 1000);
const loopback = host => ['localhost','127.0.0.1','[::1]'].includes(host);
function origin() {
  if (process.env.MCP_ENABLED !== 'true' || process.env.USE_MOCK_DB === 'true') return null;
  try {
    const u = new URL(process.env.MCP_ORIGIN);
    if (u.href !== u.origin + '/') return null;
    if (u.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && u.protocol === 'http:' && loopback(u.hostname))) return u.origin;
  } catch { /* An invalid origin leaves the service unavailable. */ }
  return null;
}
const live = () => ({ resource: origin() + '/mcp', revoked: null, expiresAt: { $gt: new Date() } });
async function owner(id, since) {
  const user = await User.findById(id).select('name email role passwordChangedAt isVerified authProvider').lean();
  if (!user || !['creator','admin'].includes(user.role) || (!user.isVerified && user.authProvider !== 'google') ||
      (since && user.passwordChangedAt > since)) return null;
  return { id: String(user._id), workspaceId: String(user._id), name: user.name, email: user.email, role: user.role };
}
function record(g, tool, outcome, digest) {
  return Event.create({ owner:g.owner, grant:g._id, clientId:g.clientId, name:g.name, tool, outcome, digest, expiresAt:after(90*86400) });
}
async function revoke(g) {
  await Grant.updateOne({ _id:g._id, revoked:null }, { $set:{ revoked:new Date() }, $unset:{ access:1, refresh:1, code:1 } });
  await Operation.updateMany({ grant:g._id, status:'pending' }, { $set:{ status:'cancelled' }, $unset:{ input:1 } });
  await record(g, 'connection', 'revoked');
}
async function quota(bucket, max) {
  const key = hash(bucket + ':' + Math.floor(Date.now()/60000));
  const row = await Counter.findByIdAndUpdate(key, { $inc:{ hits:1 }, $setOnInsert:{ expiresAt:after(120) } }, { upsert:true, new:true });
  return row.hits <= max;
}
module.exports = { origin, live, loopback, owner, record, revoke, quota, hash, random, after };
