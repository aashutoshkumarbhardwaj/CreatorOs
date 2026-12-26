const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0.01 },
  recordedAt: { type: Date, required: true, default: Date.now },
  method: { type: String, trim: true, maxlength: 40, default: "manual" },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { _id: true });

const crmInvoiceSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
    dealId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CrmDeal",
    },
    invoiceNumber: {
      type: String,
      trim: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    invoiceName: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Invoice amount cannot be negative'],
    },
    amountPaid: { type: Number, min: 0, default: 0 },
    payments: { type: [paymentSchema], default: [] },
    currency: {
      type: String,
      enum: ["INR", "USD", "EUR", "GBP", "AUD", "CAD"],
      default: undefined,
    },
    status: {
      type: String,
      enum: ["draft", "sent", "pending", "partial", "paid", "overdue", "cancelled"],
      default: "pending",
    },
    dueDate: {
      type: Date,
    },
    paidAt: {
      type: Date,
    },
    notes: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// Only numbered invoices participate; compound sparse indexes also include
// documents that have creatorId but no invoiceNumber.
crmInvoiceSchema.index(
  { creatorId: 1, invoiceNumber: 1 },
  { unique: true, partialFilterExpression: { invoiceNumber: { $type: "string", $gt: "" } } }
);

module.exports =
  mongoose.models.CrmInvoice || mongoose.model("CrmInvoice", crmInvoiceSchema);
