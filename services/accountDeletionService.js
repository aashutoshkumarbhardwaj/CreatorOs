const fs = require("fs/promises");
const path = require("path");
const mongoose = require("mongoose");

const User = require("../model/user");
const Url = require("../model/url");
const Invite = require("../model/invite");
const Creator = require("../model/creator");
const AnalyticsSnapshot = require("../model/analyticsSnapshot");
const EngagementHistory = require("../model/engagementHistory");
const Post = require("../model/post");
const Task = require("../model/task");
const DmTrigger = require("../model/dmTrigger");
const Sponsor = require("../model/sponsor");
const SponsorshipEstimate = require("../model/sponsorshipEstimate");
const CreatorRateCard = require("../model/creatorRateCard");
const CrmBrand = require("../model/crmBrand");
const CrmDeal = require("../model/crmDeal");
const CrmInvoice = require("../model/crmInvoice");
const CrmMediaKit = require("../model/crmMediaKit");
const EventType = require("../model/eventType");
const MeetingBooking = require("../model/meetingBooking");
const Notification = require("../model/notification");
const NotificationPreference = require("../model/notificationPreference");
const AiInsight = require("../model/aiInsight");
const AssistantChat = require("../model/assistantChat");
const AssistantMemory = require("../model/assistantMemory");
const AssistantTask = require("../model/assistantTask");
const { AssistantApproval, AssistantExecution } = require("../model/assistantExecution");
const AssistantUsageCounter = require("../model/assistantUsageCounter");
const Mcp = require("../model/mcp");
const AssistantIdempotency = require("../model/assistantIdempotency");
const ContentOs = require("../model/contentOs");
const ContentFolder = require("../model/contentFolder");
const QrCode = require("../model/qrCode");
const ScheduledContent = require("../model/scheduledContent");
const PasswordResetToken = require("../model/passwordResetToken");
const Upload = require("../model/upload");
const VaultFile = require("../model/vaultFile");
const ContributorSession = require("../model/contributorSession");
const BioProfile = require('../model/bioProfile');
const BioAnalyticsEvent = require('../model/bioAnalyticsEvent');
const BioLead = require('../model/bioLead');
const BioAbuseReport = require('../model/bioAbuseReport');

const isMockDb = () => process.env.USE_MOCK_DB === "true";

function applySession(query, session) {
    return session ? query.session(session) : query;
}

async function deleteDirectUserData(session, userId) {
    const bioPages = await applySession(BioProfile.find({ userId }).select('_id').lean(), session);
    const bioIds = bioPages.map(page => page._id);
    for (const Model of [BioAnalyticsEvent, BioLead, BioAbuseReport]) {
        await applySession(Model.deleteMany({ pageId: { $in: bioIds } }), session);
    }
    await applySession(BioProfile.deleteMany({ userId }), session);
    const dmAccounts = await applySession(require('../model/dmConnectedAccount').find({ownerId:userId}).select('_id').lean(), session);
    const userIdModels = [
        [require('../model/dmDelivery'), { creatorId: { $in: dmAccounts.map(account => account._id) } }],
        ...Object.values(require('../model/dmConversation')).map(Model=>[Model,{ownerId:userId}]),
        [require('../model/dmOAuthState'), { ownerId: userId }],
        [Url, { userId }],
        [Invite, { inviter: userId }],
        [Task, { creatorId: userId }],
        [DmTrigger, { creatorId: userId }],
        [require('../model/dmCommentTrigger'), { ownerId: userId }],
        [require('../model/dmSuppressedContact'), { ownerId: userId }],
        [require('../model/dmConnectedAccount'), { ownerId: userId }],
        [Sponsor, { creatorId: userId }],
        [SponsorshipEstimate, { creatorId: userId }],
        [CreatorRateCard, { creatorId: userId }],
        [CrmBrand, { creatorId: userId }],
        [CrmDeal, { creatorId: userId }],
        [CrmInvoice, { creatorId: userId }],
        [CrmMediaKit, { creatorId: userId }],
        [EventType, { userId }],
        [MeetingBooking, { userId }],
        [Notification, { userId }],
        [NotificationPreference, { userId }],
        [AiInsight, { userId }],
        [AssistantChat, { userId }],
        [AssistantMemory, { actorId: userId }],
        [AssistantTask, { actorId: userId }],
        [AssistantApproval, { actorId: userId }],
        [AssistantExecution, { actorId: userId }],
        [AssistantUsageCounter, { actorId: userId }],
        [AssistantIdempotency, { actorId: userId }],
        [Mcp.Grant, { owner: userId }],
        [Mcp.Operation, { owner: userId }],
        [Mcp.Event, { owner: userId }],
        [Mcp.Request, { consentOwner: userId }],
        [ContentOs, { userId }],
        [ContentFolder, { userId }],
        [QrCode, { userId }],
        [ScheduledContent, { userId }],
        [PasswordResetToken, { userId }],
        [Upload, { userId }],
        [VaultFile, { userId }],
    ];

    for (const [Model, filter] of userIdModels) {
        await applySession(Model.deleteMany(filter), session);
    }

    await applySession(
        ContributorSession.deleteOne({ contributorId: userId.toString() }),
        session,
    );
}

async function deleteCreatorData(session, userId) {
    const creators = await applySession(
        Creator.find({ userId }).select("_id").lean(),
        session,
    );
    const creatorIds = creators.map((creator) => creator._id);

    if (!creatorIds.length) {
        return;
    }

    const creatorOwnedModels = [AnalyticsSnapshot, EngagementHistory, Post];

    for (const Model of creatorOwnedModels) {
        await applySession(Model.deleteMany({ creatorId: { $in: creatorIds } }), session);
    }

    for (const creatorId of creatorIds) {
        await applySession(Creator.deleteOne({ _id: creatorId }), session);
    }
}

async function removeCollaboratorReferences(session, userId) {
    await applySession(
        User.updateMany(
            { collaborators: userId },
            { $pull: { collaborators: userId } },
        ),
        session,
    );
}

async function getUploadsForDeletion(userId) {
    return Upload.find({ userId }).select("hfPath").lean();
}

async function deleteHuggingFaceUploads(uploads) {
    if (!uploads.length) {
        return;
    }

    const local = uploads.filter(upload => /^local-bio\/[a-f0-9-]+\.webp$/.test(upload.hfPath || ''));
    for (const upload of local) {
        const filename = upload.hfPath.slice('local-bio/'.length);
        await fs.unlink(path.join(__dirname, '../uploads/bio', filename)).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
    uploads = uploads.filter(upload => !local.includes(upload));
    if (!uploads.length) return;
    const accessToken = process.env.HF_TOKEN;
    const repository = process.env.HF_DATASET_REPO;
    if (!accessToken || !repository) {
        const error = new Error(
            "Hugging Face storage is not configured, so uploaded account files cannot be removed.",
        );
        error.code = "ACCOUNT_STORAGE_NOT_CONFIGURED";
        error.status = 500;
        throw error;
    }
    const { deleteFiles: hfDeleteFiles } = require("@huggingface/hub");

    const paths = uploads.map((upload) => upload.hfPath).filter(Boolean);
    if (!paths.length) {
        return;
    }

    const repo = { type: "dataset", name: repository };
    const batchSize = 100;

    for (let index = 0; index < paths.length; index += batchSize) {
        await hfDeleteFiles({
            repo,
            accessToken,
            paths: paths.slice(index, index + batchSize),
        });
    }
}

async function deleteLegacyVaultFiles(userId) {
    const storageRoot = path.resolve(
        process.env.VAULT_STORAGE_PATH || path.join(process.cwd(), "uploads", "vault"),
    );
    const userStoragePath = path.join(storageRoot, userId.toString());

    await fs.rm(userStoragePath, { recursive: true, force: true });
}

async function deleteMockAccountData(user) {
    const userId = user._id;

    await Url.deleteMany({ userId });
    await Invite.deleteMany({ inviter: userId });
    await ContentOs.deleteMany({ userId });
    await ContentFolder.deleteMany({ userId });
    await AssistantMemory.deleteMany({ actorId: userId });
    await AssistantTask.deleteMany({ actorId: userId });
    await AssistantApproval.deleteMany({ actorId: userId });
    await AssistantExecution.deleteMany({ actorId: userId });
    await AssistantUsageCounter.deleteMany({ actorId: userId });
    await AssistantIdempotency.deleteMany({ actorId: userId });
    await ContributorSession.deleteOne({ contributorId: userId.toString() });

    const creators = await Creator.find({ userId }).lean();
    for (const creator of creators) {
        await AnalyticsSnapshot.deleteMany({ creatorId: creator._id });
        await EngagementHistory.deleteMany({ creatorId: creator._id });
        await Post.deleteMany({ creatorId: creator._id });
        await Creator.deleteOne({ _id: creator._id });
    }

    if (typeof user.deleteOne === "function") {
        await user.deleteOne();
    }
}

async function deleteAccount(user) {
    if (!user || !user._id) {
        const error = new Error("User not found");
        error.status = 404;
        throw error;
    }

    if (isMockDb()) {
        await deleteMockAccountData(user);
        return;
    }

    const uploads = await getUploadsForDeletion(user._id);
    await deleteHuggingFaceUploads(uploads);
    await deleteLegacyVaultFiles(user._id);

    const session = await mongoose.startSession();

    try {
        session.startTransaction();

        await deleteDirectUserData(session, user._id);
        await deleteCreatorData(session, user._id);
        await removeCollaboratorReferences(session, user._id);
        await User.deleteOne({ _id: user._id }).session(session);

        await session.commitTransaction();
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        await session.endSession();
    }
}

module.exports = {
    deleteAccount,
};
