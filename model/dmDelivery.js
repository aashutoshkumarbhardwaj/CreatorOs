const mongoose = require("mongoose");

const dmDeliverySchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Creator",
      required: true,
      index: true,
    },
    stage: {type:String,enum:['initial','retry','collecting','button','primary','followup']},
    workflowId: mongoose.Schema.Types.ObjectId,
    publicReplyStatus: { type: String, enum: ['sent','failed','unknown'] },
    eventId: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["reserved", "sent", "unknown"],
      default: "reserved",
      required: true,
    },
    messageId: {
      type: String,
      default: null,
    },
    failureCode: {
      type: String,
      default: "",
      maxlength: 100,
    },
  },
  {
    timestamps: true,
  },
);

dmDeliverySchema.index(
  { creatorId: 1, eventId: 1 },
  { unique: true },
);

module.exports =
  mongoose.models.DmDelivery ||
  mongoose.model("DmDelivery", dmDeliverySchema);
