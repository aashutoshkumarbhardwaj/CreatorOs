const mongoose = require('mongoose');
const { Schema } = mongoose;
const ref = { type: Schema.Types.ObjectId, required: true };
const scope = { ownerId: ref, accountId: ref, workflowId: ref };
const session = new Schema({
  ...scope,
  senderId: { type: String, required: true },
  version: Number,
  comment: Boolean,
  stage: { type: String, enum: ['waiting', 'retry', 'collecting', 'done'] },
  attempts: { type: Number, default: 0 },
  clicked: Boolean,
  confirmedNonFollower: Boolean,
  sharedEmail: Boolean,
  displayName: String,
  followerCount: Number,
  generation: String,
  openedAt: Date,
  expiresAt: { type: Date, expires: 0 },
});
session.index({ generation: 1 });
session.index({ accountId: 1, senderId: 1 }, { unique: true });
const outcome = new Schema(
  {
    ...scope,
    senderId: { type: String, required: true },
    name: String,
    emailCiphertext: { type: String, select: false },
    consentAt: Date,
    followedAt: Date,
  },
  { timestamps: true },
);
outcome.index({ ownerId: 1, workflowId: 1, senderId: 1 }, { unique: true });
const link = new Schema({
  ...scope,
  token: { type: String, required: true, unique: true },
  destination: { type: String, required: true },
  clicks: { type: Number, default: 0 },
});
link.index({ ownerId: 1, workflowId: 1, accountId: 1, destination: 1 }, { unique: true });
const review = new Schema({
  ownerId: ref,
  accountId: ref,
  eventId: String,
  category: String,
  family: String,
  ciphertext: { type: String, select: false },
  commentId: String,
  mediaId: String,
  hidden: Boolean,
  received: Date,
  expiresAt: { type: Date, expires: 0 },
});
review.index({ accountId: 1, eventId: 1 }, { unique: true });
review.index({ ownerId: 1, accountId: 1, _id: -1 });
module.exports = {
  Review: mongoose.models.DmReview || mongoose.model('DmReview', review),
  Session: mongoose.models.DmSession || mongoose.model('DmSession', session),
  Outcome: mongoose.models.DmOutcome || mongoose.model('DmOutcome', outcome),
  Link: mongoose.models.DmActionLink || mongoose.model('DmActionLink', link),
};
