const mongoose = require('mongoose');
const ContentBrandProfile = require('../model/contentBrandProfile');

const fields = ['name', 'niche', 'targetAudience', 'categories', 'businessObjective', 'preferredLanguages', 'voice', 'brandedHashtags', 'competitorAccounts'];

function inputFrom(body) {
  return Object.fromEntries(fields.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));
}

async function listProfiles(req, res) {
  const profiles = await ContentBrandProfile.find({ userId: req.user.id }).sort({ updatedAt: -1 }).limit(50).lean();
  return res.json({ success: true, profiles });
}

async function createProfile(req, res) {
  try {
    const profile = await ContentBrandProfile.create({ ...inputFrom(req.body), userId: req.user.id });
    return res.status(201).json({ success: true, profile });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'A brand profile with this name already exists.' });
    throw error;
  }
}

async function updateProfile(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid profile id.' });
  try {
    const profile = await ContentBrandProfile.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id }, { $set: inputFrom(req.body) },
      { new: true, runValidators: true }
    ).lean();
    if (!profile) return res.status(404).json({ success: false, message: 'Brand profile not found.' });
    return res.json({ success: true, profile });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'A brand profile with this name already exists.' });
    throw error;
  }
}

async function deleteProfile(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid profile id.' });
  const profile = await ContentBrandProfile.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!profile) return res.status(404).json({ success: false, message: 'Brand profile not found.' });
  return res.json({ success: true, deleted: true });
}

async function recordFeedback(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid profile id.' });
  const updated = await ContentBrandProfile.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { $push: { feedback: { $each: [{ text: req.body.feedback }], $slice: -100 } }, $set: { updatedAt: new Date() } },
    { new: true, runValidators: true }
  ).select('_id feedback').lean();
  if (!updated) return res.status(404).json({ success: false, message: 'Brand profile not found.' });
  return res.json({ success: true, feedbackCount: updated.feedback.length });
}

module.exports = { listProfiles, createProfile, updateProfile, deleteProfile, recordFeedback, inputFrom };
