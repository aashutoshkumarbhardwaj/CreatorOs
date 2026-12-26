const mongoose = require('mongoose');
const { ObjectId, Mixed } = mongoose.Schema.Types;
function collection(name, fields, indexes = []) {
  const schema = new mongoose.Schema({ ...fields, expiresAt: { type: Date, expires: 0, required: true } }, { timestamps: true });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.models[name] || mongoose.model(name, schema);
}

const Client = collection('McpClient', { clientId: { type: String, unique: true }, name: String, redirects: [String] });
const Request = collection('McpRequest', {
  browser: { type: String, unique: true }, clientId: String, name: String, redirect: String, state: String,
  challenge: String, scopes: [String], resource: String, googleState: String, consentOwner: ObjectId
});
const Grant = collection('McpGrant', {
  owner: { type: ObjectId, required: true, index: true }, clientId: String, name: String, scopes: [String],
  resource: String, challenge: String, redirect: String, code: String, codeUntil: Date,
  access: String, accessUntil: Date, refresh: String, used: [String], revoked: Date, lastSeen: Date
}, [[{ access: 1 }, { sparse: true, unique: true }], [{ refresh: 1 }, { sparse: true, unique: true }],
  [{ code: 1 }, { sparse: true, unique: true }], [{ used: 1 }]]);
const Operation = collection('McpOperation', {
  owner: ObjectId, grant: ObjectId, clientId: String, tool: String, scope: String, key: String,
  digest: String, previous: { type: Mixed, select: false }, input: { type: Mixed, select: false }, snapshot: String, reviewUntil: Date,
  status: String, receipt: Mixed, error: String
}, [[{ grant: 1, key: 1 }, { unique: true }], [{ owner: 1, status: 1, createdAt: -1 }]]);
const Event = collection('McpEvent', {
  owner: ObjectId, grant: ObjectId, clientId: String, name: String, tool: String, outcome: String, digest: String
}, [[{ owner: 1, createdAt: -1 }]]);
const Counter = collection('McpCounter', { _id: String, hits: Number });
module.exports = { Client, Request, Grant, Operation, Event, Counter };
