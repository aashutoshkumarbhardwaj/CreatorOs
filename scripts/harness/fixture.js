const bcrypt = require('bcryptjs');
const User = require('../../model/user');
const InboxMessage = require('../../model/inboxMessage');

async function seed() {
  const email = 'creator@bio.test';
  await User.updateOne({ email }, { $setOnInsert: {
    email, name: 'Taylor Reed', isVerified: true, password: await bcrypt.hash('BioBrowserTest123!', 10)
  } }, { upsert: true, setDefaultsOnInsert: true });
  await seedInbox();
}

async function seedInbox() {
  const otherEmail = 'creator-inbox-populated@bio.test';
  await User.updateOne({ email: otherEmail }, { $setOnInsert: {
    email: otherEmail, name: 'Inbox Fixture', isVerified: true, password: await bcrypt.hash('BioBrowserTest123!', 10)
  } }, { upsert: true, setDefaultsOnInsert: true });
  const other = await User.findOne({ email: otherEmail });
  if (await InboxMessage.countDocuments({ userId: other._id }) === 0) {
    await InboxMessage.create([
      { userId: other._id, channel: 'Email', sender: 'Studio North', subject: 'Spring campaign brief', body: 'Could you share your availability and deliverables for the spring campaign?', priority: 'High' },
      { userId: other._id, channel: 'Instagram', sender: 'Aarav Mehta', subject: 'Collaboration follow-up', body: 'Thanks for sharing your media kit. Let us schedule a call next week.', read: true },
      { userId: other._id, channel: 'X', sender: 'Priya Shah', subject: 'Podcast invitation', body: 'We would love to feature your creator journey on our podcast.', important: true }
    ]);
  }
}
module.exports = { seed, seedInbox };
