const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  getCrmData,
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand,
  addContactHistory,
  getDeals,
  createDeal,
  updateDeal,
  deleteDeal,
  addTaskToDeal,
  toggleDealTask,
  addContractToDeal,
  getInvoices,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  markInvoicePaid,
  recordInvoicePayment,
  getMediaKit,
  updateMediaKit,
} = require("../controller/creatorCrmController");
const {
  listContacts,
  createContact,
  updateContact,
  deleteContact,
  addContactActivity,
  exportContacts,
  importContacts,
  validId,
} = require("../controller/crmContactController");

const {
  validateCrmQuery,
  validateBrand,
  validateDeal,
  validateInvoice,
  validateMediaKit,
  validateContact,
  validateContactActivity,
  validateInvoicePayment,
} = require("../middleware/validators/creatorCrmValidator");

router.use(protect);

// Combined feed
router.get("/data", validateCrmQuery, getCrmData);

// Brands & Sponsors
router.route("/brands").get(getBrands).post(validateBrand, createBrand);
router.route("/brands/:id").put(validateBrand, updateBrand).delete(deleteBrand);
router.post("/brands/:id/contact-history", addContactHistory);

// People are records separate from companies/brands. All routes are scoped to the authenticated creator.
router.get("/contacts/export.csv", exportContacts);
router.post("/contacts/import", importContacts);
router.route("/contacts").get(listContacts).post(validateContact, createContact);
router.route("/contacts/:id").put(validId, validateContact, updateContact).delete(validId, deleteContact);
router.post("/contacts/:id/activity", validId, validateContactActivity, addContactActivity);

// Deals & Campaign Pipeline
router.route("/deals").get(getDeals).post(validateDeal, createDeal);
router.route("/deals/:id").put(validateDeal, updateDeal).delete(deleteDeal);
router.post("/deals/:id/tasks", addTaskToDeal);
router.patch("/deals/:id/tasks/:taskId", toggleDealTask);
router.post("/deals/:id/contracts", addContractToDeal);

// Invoices & Payments
router.route("/invoices").get(getInvoices).post(validateInvoice, createInvoice);
router.route("/invoices/:id").put(validateInvoice, updateInvoice).delete(deleteInvoice);
router.patch("/invoices/:id/paid", markInvoicePaid);
router.post("/invoices/:id/payments", validateInvoicePayment, recordInvoicePayment);

// Media Kit
router.route("/media-kit").get(getMediaKit).put(validateMediaKit, updateMediaKit);

module.exports = router;
