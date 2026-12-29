test('loading the real user model skips mock hashing and later mock login still works', async () => {
  const original = process.env.USE_MOCK_DB;
  const bcrypt = require('bcryptjs');
  try {
    process.env.USE_MOCK_DB = 'false';
    jest.isolateModules(() => {
      const localHash = jest.spyOn(require('bcryptjs'), 'hash');
      require('../../model/user');
      expect(localHash).not.toHaveBeenCalled();
      localHash.mockRestore();
    });
    process.env.USE_MOCK_DB = 'true';
    const user = await require('../../model/user').findOne({ email: 'test@local.com' });
    expect(await bcrypt.compare('Password123!', user.password)).toBe(true);
  } finally {
    if (original === undefined) delete process.env.USE_MOCK_DB;
    else process.env.USE_MOCK_DB = original;
  }
});
