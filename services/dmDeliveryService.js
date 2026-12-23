const DmDelivery = require("../model/dmDelivery");

async function reserveDmDelivery(creatorId, eventId, workflowId, stage = 'initial') {
  if (!creatorId || !eventId) {
    throw new Error("Creator ID and event ID are required for DM delivery state.");
  }

  // The first webhook can race a fresh database's background index build.
  // Do not send until the account/event constraint can arbitrate concurrent jobs.
  await DmDelivery.init();
  try {
    const delivery = await DmDelivery.create({
      creatorId,
      workflowId,
      stage,
      eventId,
      status: "reserved",
    });

    return { claimed: true, delivery };
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    const delivery = await DmDelivery.findOne({ creatorId, eventId });
    if (!delivery) {
      throw new Error("DM delivery reservation could not be recovered after a duplicate claim.");
    }

    return { claimed: false, delivery };
  }
}

async function markDmDeliverySent(creatorId, eventId, messageId) {
  await DmDelivery.updateOne(
    { creatorId, eventId },
    {
      $set: {
        status: "sent",
        messageId: messageId || null,
      },
    },
  );
}

async function releaseDmDelivery(creatorId, eventId) {
  await DmDelivery.deleteOne({ creatorId, eventId, status: "reserved" });
}

async function markDmDeliveryUnknown(creatorId, eventId, failureCode) {
  await DmDelivery.updateOne(
    { creatorId, eventId, status: "reserved" },
    { $set: { status: "unknown", failureCode: String(failureCode || "DELIVERY_AMBIGUOUS").slice(0, 100) } },
  );
}

module.exports = {
  reserveDmDelivery,
  markDmDeliverySent,
  releaseDmDelivery,
  markDmDeliveryUnknown,
};
