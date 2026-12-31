jest.mock('../../model/bioProfile', () => ({
  init: jest.fn().mockResolvedValue(),
  countDocuments: jest.fn(),
  create: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
  exists: jest.fn(),
  schema: {},
}));
jest.mock('../../model/user', () => ({
  findById: jest.fn(),
}));
jest.mock('../../services/savedProfiles', () => ({
  normalizeProfile: value => value,
  bioDestinations: (...args) => jest.requireActual('../../services/savedProfiles').bioDestinations(...args),
  savedProfiles: jest.fn().mockResolvedValue(['https://instagram.com/shared.fixture']),
  rememberForDraft: jest.fn().mockResolvedValue(null),
}));

const mongoose = require('mongoose');
const BioProfile = require('../../model/bioProfile');
const User = require('../../model/user');
const service = require('../../services/smartBioService');

describe('Smart Bio multi-page support & pre-claim draft saving', () => {
  const ownerA = '64b000000000000000000001';
  const page1Id = '64b000000000000000000011';
  const page2Id = '64b000000000000000000012';
  const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, writable: true, configurable: true });
    delete process.env.USE_MOCK_DB;
    User.findById.mockReturnValue({
      select: () => ({ lean: async () => ({ _id: ownerA, name: 'Taylor Reed', bio: 'Creator' }) }),
    });
  });

  afterAll(() => {
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', originalReadyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  });

  it('allows one user to create a second Smart Bio page preserving pre-claim links and template', async () => {
    BioProfile.countDocuments.mockResolvedValue(1);
    const prebuiltDraft = {
      templateId: 'brutalism',
      profile: {
        name: 'Taylor Portfolio',
        bio: 'Design and code',
        socials: [{ id: 'soc-1234', url: 'https://instagram.com/taylor' }],
      },
      blocks: [
        {
          id: 'blk-1234',
          type: 'link',
          enabled: true,
          content: { title: 'My Work', url: 'https://taylor.example' },
          appearance: {},
        },
      ],
      appearance: {},
      seo: {},
    };
    BioProfile.create.mockImplementation(async (doc) => ({
      ...doc,
      _id: page2Id,
      updatedAt: new Date(),
      toObject() { return { ...this }; },
    }));

    const created = await service.create(ownerA, 'taylor-portfolio', prebuiltDraft);
    expect(created.handle).toBe('taylor-portfolio');
    expect(created.draftContent.templateId).toBe('brutalism');
    expect(created.draftContent.profile.socials).toHaveLength(1);
    expect(created.draftContent.blocks).toHaveLength(1);
  });

  it('enforces the per-user page cap', async () => {
    BioProfile.countDocuments.mockResolvedValue(service.MAX_PAGES_PER_USER);
    await expect(service.create(ownerA, 'one-too-many')).rejects.toThrow(/up to 25/i);
  });

  it('persists a designed default and inherited profiles before opening the editor', async () => {
    BioProfile.countDocuments.mockResolvedValue(0);
    BioProfile.create.mockImplementation(async doc => ({ toObject: () => ({ ...doc, _id: page1Id }) }));
    const created = await service.create(ownerA, 'shared-fixture');
    expect(created.draftContent.templateId).toBe('sky-ticket');
    expect(created.draftContent.profile.socialsConfigured).toBe(true);
    expect(created.draftContent.profile.socials[0].url).toBe('https://instagram.com/shared.fixture');
  });

  it('respects explicit empty socials and existing plain templates', async () => {
    BioProfile.countDocuments.mockResolvedValue(0);
    BioProfile.create.mockImplementation(async doc => ({ toObject: () => ({ ...doc, _id: page1Id }) }));
    const created = await service.create(ownerA, 'private-fixture', { templateId: 'minimal', profile: { name: 'Taylor', socialsConfigured: true, socials: [] } });
    expect(created.draftContent.templateId).toBe('minimal');
    expect(created.draftContent.profile.socials).toEqual([]);
  });

  it('does not mutate existing snapshots while displaying inherited defaults', async () => {
    const content = service.blankContent('Taylor');
    const original = structuredClone(content);
    const inherited = service.inheritProfiles(content, ['https://instagram.com/shared.fixture']);
    expect(content).toEqual(original);
    expect(inherited.profile.socials).toHaveLength(1);
    expect(inherited.profile.socialsConfigured).toBe(false);
  });

  it('scopes listOwned, owned, and mutate strictly by ownerId and pageId', async () => {
    BioProfile.find.mockReturnValue({
      sort: () => ({
        lean: async () => [
          { _id: page1Id, userId: ownerA, handle: 'main', schemaVersion: 2, revision: 0, draftContent: service.blankContent('A', '') },
          { _id: page2Id, userId: ownerA, handle: 'shop', schemaVersion: 2, revision: 1, draftContent: service.blankContent('B', '') },
        ],
      }),
    });

    const pages = await service.listOwned(ownerA);
    expect(pages.map((p) => p.handle)).toEqual(['main', 'shop']);
    expect(BioProfile.find).toHaveBeenCalledWith({ userId: ownerA });

    BioProfile.findOne.mockReturnValue({ lean: async () => null });
    const other = await service.owned(ownerA, page2Id);
    expect(other).toBeNull();
    expect(BioProfile.findOne).toHaveBeenCalledWith({ _id: page2Id, userId: ownerA });

    BioProfile.findOneAndUpdate.mockReturnValue({
      lean: async () => ({ _id: page2Id, userId: ownerA, handle: 'shop', schemaVersion: 2, revision: 2 }),
    });
    const updated = await service.mutate(ownerA, 1, { publishingStatus: 'unpublished' }, page2Id);
    expect(updated.revision).toBe(2);
    expect(BioProfile.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: page2Id, userId: ownerA, schemaVersion: 2, revision: 1 },
      { $set: { publishingStatus: 'unpublished' }, $inc: { revision: 1 } },
      { new: true, runValidators: true },
    );
  });
});
