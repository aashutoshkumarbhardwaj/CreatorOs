const bcrypt = require('bcryptjs');
const User = require('../../model/user');

async function seed() {
  const email = 'creator@bio.test';
  await User.updateOne({ email }, { $setOnInsert: {
    email, name: 'Taylor Reed', isVerified: true, password: await bcrypt.hash('BioBrowserTest123!', 10)
  } }, { upsert: true, setDefaultsOnInsert: true });
}
module.exports = { seed };
