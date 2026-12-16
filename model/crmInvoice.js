const mongoose = require("mongoose");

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
    currency: {
      type: String,
      enum: ["INR", "USD", "EUR", "GBP", "AUD", "CAD"],
      default: undefined,
    },
    status: {
      type: String,
      enum: ["draft", "pending", "paid", "overdue", "cancelled"],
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

module.exports =
  mongoose.models.CrmInvoice || mongoose.model("CrmInvoice", crmInvoiceSchema);
