jest.mock("../../model/crmBrand", () => {
  const mockBrandDoc = {
    _id: "brand-123",
    companyName: "Acme Corp",
    category: "Tech",
    status: "lead",
    contactHistory: [],
    save: jest.fn().mockResolvedValue(true),
  };

  return {
    countDocuments: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
    insertMany: jest.fn(),
  };
});

jest.mock("../../model/crmDeal", () => {
  return {
    countDocuments: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
    insertMany: jest.fn(),
  };
});

jest.mock("../../model/crmInvoice", () => {
  return {
    countDocuments: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
    updateOne: jest.fn(),
    insertMany: jest.fn(),
  };
});

jest.mock("../../model/crmMediaKit", () => {
  return {
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
});

const CrmBrand = require("../../model/crmBrand");
const CrmDeal = require("../../model/crmDeal");
const CrmInvoice = require("../../model/crmInvoice");
const CrmMediaKit = require("../../model/crmMediaKit");
const {
  getCrmData,
  createBrand,
  getBrands,
  updateBrand,
  deleteBrand,
  addContactHistory,
  createDeal,
  getDeals,
  updateDeal,
  deleteDeal,
  toggleDealTask,
  createInvoice,
  getInvoices,
  markInvoicePaid,
  getMediaKit,
  updateMediaKit,
  buildCrmSummary,
} = require("../../controller/creatorCrmController");

function createResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
}

function sortedLeanResult(value) {
  const query = {
    sort: jest.fn(() => query),
    lean: jest.fn().mockResolvedValue(value),
  };
  return query;
}

describe("Creator CRM Controller", () => {
  const userId = "64b7f1f1f1f1f1f1f1f1f1f1";
  let req;
  let res;

  beforeEach(() => {
    jest.clearAllMocks();
    req = {
      user: { id: userId, name: "Test Creator" },
      query: {},
      params: {},
      body: {},
    };
    res = createResponse();
  });

  describe("getCrmData", () => {
    it("returns actual CRM records without inserting fabricated starter data", async () => {
      CrmDeal.find.mockReturnValue(sortedLeanResult([{ dealName: "Test Deal", amount: 5000 }]));
      CrmBrand.find.mockReturnValue(sortedLeanResult([{ companyName: "Test Brand" }]));
      CrmInvoice.find.mockReturnValue(sortedLeanResult([{ amount: 1000, status: "pending" }]));
      CrmMediaKit.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue({ bio: "Creator Bio" }) });

      await getCrmData(req, res);

      expect(CrmDeal.insertMany).not.toHaveBeenCalled();
      expect(CrmBrand.insertMany).not.toHaveBeenCalled();
      expect(CrmInvoice.insertMany).not.toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            deals: expect.any(Array),
            brands: expect.any(Array),
            invoices: expect.any(Array),
            summary: expect.objectContaining({
              expectedRevenueByCurrency: { Unspecified: 5000 },
              outstandingByCurrency: { Unspecified: 1000 },
            }),
          }),
        })
      );
    });

    it("separates expected, paid and outstanding amounts by recorded currency", () => {
      const summary = buildCrmSummary(
        [
          { stage: "lead", amount: 10000, currency: "INR" },
          { stage: "closed_won", amount: 4000, currency: "INR" },
          { stage: "lost", amount: 200, currency: "USD" },
        ],
        [{ status: "lead" }, { status: "partner" }],
        [
          { status: "paid", amount: 500, currency: "USD" },
          { status: "overdue", amount: 2500, currency: "INR" },
        ]
      );

      expect(summary.expectedRevenueByCurrency).toEqual({ INR: 10000 });
      expect(summary.actualRevenueByCurrency).toEqual({ USD: 500 });
      expect(summary.outstandingByCurrency).toEqual({ INR: 2500 });
      expect(summary.activeDealsCount).toBe(1);
      expect(summary.activeClientsCount).toBe(1);
      expect(summary.leadCount).toBe(1);
    });

    it("treats regex metacharacters in search text literally", async () => {
      req.query = { q: "a+(b)" };
      CrmDeal.countDocuments.mockResolvedValue(1);
      CrmBrand.countDocuments.mockResolvedValue(1);
      CrmDeal.find.mockReturnValue(sortedLeanResult([]));
      CrmBrand.find.mockReturnValue(sortedLeanResult([]));
      CrmInvoice.find.mockReturnValue(sortedLeanResult([]));
      CrmMediaKit.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });

      await getCrmData(req, res);

      const dealQuery = CrmDeal.find.mock.calls[0][0];
      const brandQuery = CrmBrand.find.mock.calls[0][0];
      const invoiceQuery = CrmInvoice.find.mock.calls[0][0];
      const searchRegex = dealQuery.$or[0].dealName;

      expect(searchRegex).toBeInstanceOf(RegExp);
      expect(searchRegex.test("a+(b)")).toBe(true);
      expect(searchRegex.test("aaab")).toBe(false);
      expect(brandQuery.$or[0].companyName).toBe(searchRegex);
      expect(invoiceQuery.$or[0].invoiceName).toBe(searchRegex);
    });
  });

  describe("Brands CRUD", () => {
    it("creates a new brand contact", async () => {
      req.body = { companyName: "Acme Corp", category: "Tech", contactName: "Alice" };
      CrmBrand.create.mockResolvedValue({ _id: "507f1f77bcf86cd799439011", ...req.body, creatorId: userId });

      await createBrand(req, res);

      expect(CrmBrand.create).toHaveBeenCalledWith(expect.objectContaining({ companyName: "Acme Corp", creatorId: userId }));
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("returns 400 if companyName is missing", async () => {
      req.body = {};
      await createBrand(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("adds contact history to brand", async () => {
      req.params = { id: "507f1f77bcf86cd799439011" };
      req.body = { type: "call", note: "Discussed sponsorship terms" };

      const mockBrand = {
        _id: "507f1f77bcf86cd799439011",
        creatorId: userId,
        contactHistory: [],
        save: jest.fn().mockResolvedValue(true),
      };
      CrmBrand.findOne.mockResolvedValue(mockBrand);

      await addContactHistory(req, res);

      expect(mockBrand.contactHistory.length).toBe(1);
      expect(mockBrand.save).toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith({ success: true, data: mockBrand });
    });
  });

  describe("Deals CRUD", () => {
    it("creates a deal", async () => {
      req.body = { dealName: "Q3 Campaign", companyName: "Nike", amount: 8000 };
      CrmDeal.create.mockResolvedValue({ _id: "d1", ...req.body, creatorId: userId });

      await createDeal(req, res);

      expect(CrmDeal.create).toHaveBeenCalledWith(expect.objectContaining({ dealName: "Q3 Campaign", amount: 8000 }));
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("updates a deal stage", async () => {
      req.params = { id: "d1" };
      req.body = { stage: "negotiation" };
      CrmDeal.findOneAndUpdate.mockResolvedValue({ _id: "d1", stage: "negotiation" });
      CrmDeal.findOne.mockReturnValue({
        select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ stage: "lead" }) }),
      });

      await updateDeal(req, res);

      expect(CrmDeal.findOne).toHaveBeenCalledWith({ _id: "d1", creatorId: userId });
      const [query, update, options] = CrmDeal.findOneAndUpdate.mock.calls[0];
      expect(query).toEqual({ _id: "d1", creatorId: userId, stage: "lead" });
      expect(update.$set).toEqual({ stage: "negotiation" });
      expect(update.$push.stageHistory.$each).toEqual([
        expect.objectContaining({ stage: "lead", changedBy: userId, reason: expect.stringContaining("earlier transition history is unavailable") }),
        expect.objectContaining({ stage: "negotiation", changedBy: userId }),
      ]);
      expect(options).toEqual({ new: true, runValidators: true });
      expect(res.json).toHaveBeenCalledWith({ success: true, data: { _id: "d1", stage: "negotiation" } });
    });

    describe("toggleDealTask", () => {
      const validDealId = "507f1f77bcf86cd799439011";
      const validTaskId = "507f191e810c19729de860ea";
      const nonexistentDealId = "507f1f77bcf86cd799439099";
      const nonexistentTaskId = "507f191e810c19729de86099";
      let mockTask;
      let mockDeal;

      beforeEach(() => {
        mockTask = {
          _id: validTaskId,
          title: "Send contract draft",
          completed: false,
        };
        mockDeal = {
          _id: validDealId,
          creatorId: userId,
          dealName: "Test Deal",
          tasks: {
            id: jest.fn((taskId) => (taskId === validTaskId ? mockTask : null)),
          },
          save: jest.fn().mockResolvedValue(true),
        };
      });

      it("successfully toggles task completion with valid deal ID and task ID", async () => {
        req.params = { id: validDealId, taskId: validTaskId };
        CrmDeal.findOne.mockResolvedValue(mockDeal);
        CrmDeal.findOneAndUpdate.mockResolvedValue(mockDeal);

        await toggleDealTask(req, res);

        expect(CrmDeal.findOne).toHaveBeenCalledWith({ _id: validDealId, creatorId: userId });
        expect(mockDeal.tasks.id).toHaveBeenCalledWith(validTaskId);
        expect(CrmDeal.findOneAndUpdate).toHaveBeenCalledWith(
          { _id: validDealId, creatorId: userId, "tasks._id": validTaskId },
          { $set: { "tasks.$.completed": true } },
          { new: true }
        );
        expect(mockDeal.save).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({ success: true, data: mockDeal });
      });

      it("toggles a valid task from false to true", async () => {
        mockTask.completed = false;
        req.params = { id: validDealId, taskId: validTaskId };
        CrmDeal.findOne.mockResolvedValue(mockDeal);
        CrmDeal.findOneAndUpdate.mockResolvedValue(mockDeal);

        await toggleDealTask(req, res);

        expect(CrmDeal.findOneAndUpdate).toHaveBeenCalledWith(
          { _id: validDealId, creatorId: userId, "tasks._id": validTaskId },
          { $set: { "tasks.$.completed": true } },
          { new: true }
        );
        expect(res.json).toHaveBeenCalledWith({ success: true, data: mockDeal });
      });

      it("toggles a valid task from true to false", async () => {
        mockTask.completed = true;
        req.params = { id: validDealId, taskId: validTaskId };
        CrmDeal.findOne.mockResolvedValue(mockDeal);
        CrmDeal.findOneAndUpdate.mockResolvedValue(mockDeal);

        await toggleDealTask(req, res);

        expect(CrmDeal.findOneAndUpdate).toHaveBeenCalledWith(
          { _id: validDealId, creatorId: userId, "tasks._id": validTaskId },
          { $set: { "tasks.$.completed": false } },
          { new: true }
        );
        expect(res.json).toHaveBeenCalledWith({ success: true, data: mockDeal });
      });

      it("returns HTTP 400 with 'Invalid deal ID' for a malformed deal ID", async () => {
        req.params = { id: "invalid-deal-id", taskId: validTaskId };

        await toggleDealTask(req, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: "Invalid deal ID" });
      });

      it("does not execute the database query for a malformed deal ID", async () => {
        req.params = { id: "invalid-deal-id", taskId: validTaskId };

        await toggleDealTask(req, res);

        expect(CrmDeal.findOne).not.toHaveBeenCalled();
      });

      it("returns HTTP 404 with 'Deal not found' for a valid-format but nonexistent deal ID", async () => {
        req.params = { id: nonexistentDealId, taskId: validTaskId };
        CrmDeal.findOne.mockResolvedValue(null);

        await toggleDealTask(req, res);

        expect(CrmDeal.findOne).toHaveBeenCalledWith({ _id: nonexistentDealId, creatorId: userId });
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: "Deal not found" });
      });

      it("returns HTTP 400 with 'Invalid task ID' for a malformed task ID", async () => {
        req.params = { id: validDealId, taskId: "invalid-task-id" };
        CrmDeal.findOne.mockResolvedValue(mockDeal);

        await toggleDealTask(req, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: "Invalid task ID" });
      });

      it("does not perform task lookup for a malformed task ID", async () => {
        req.params = { id: validDealId, taskId: "invalid-task-id" };
        CrmDeal.findOne.mockResolvedValue(mockDeal);

        await toggleDealTask(req, res);

        expect(mockDeal.tasks.id).not.toHaveBeenCalled();
      });

      it("returns HTTP 404 with 'Task not found' for a valid-format but nonexistent task ID", async () => {
        req.params = { id: validDealId, taskId: nonexistentTaskId };
        CrmDeal.findOne.mockResolvedValue(mockDeal);

        await toggleDealTask(req, res);

        expect(mockDeal.tasks.id).toHaveBeenCalledWith(nonexistentTaskId);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: "Task not found" });
        expect(mockDeal.save).not.toHaveBeenCalled();
      });

      it("does not allow access to a deal belonging to another user", async () => {
        req.user = { id: "other-user-456", name: "Other User" };
        req.params = { id: validDealId, taskId: validTaskId };
        CrmDeal.findOne.mockResolvedValue(null);

        await toggleDealTask(req, res);

        expect(CrmDeal.findOne).toHaveBeenCalledWith({ _id: validDealId, creatorId: "other-user-456" });
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: "Deal not found" });
      });
    });
  });

  describe("Invoices CRUD", () => {
    it("creates an invoice", async () => {
      req.body = { companyName: "Skillshare", invoiceName: "Annual Sub", amount: 12000 };
      CrmInvoice.countDocuments.mockResolvedValue(0);
      CrmInvoice.create.mockResolvedValue({ _id: "507f1f77bcf86cd799439011", invoiceNumber: "INV-2026-001", ...req.body });

      await createInvoice(req, res);

      expect(CrmInvoice.create).toHaveBeenCalledWith(expect.objectContaining({ companyName: "Skillshare", amount: 12000 }));
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("marks invoice as paid", async () => {
      req.params = { id: "507f1f77bcf86cd799439011" };
      const existingInvoice = { _id: req.params.id, amount: 1200, amountPaid: 200, status: "partial" };
      const updatedInvoice = { ...existingInvoice, amountPaid: 1200, status: "paid" };
      CrmInvoice.findOne
        .mockReturnValueOnce({ lean: jest.fn().mockResolvedValue(existingInvoice) })
        .mockReturnValueOnce({ lean: jest.fn().mockResolvedValue(updatedInvoice) });
      CrmInvoice.updateOne.mockResolvedValue({ matchedCount: 1 });

      await markInvoicePaid(req, res);

      expect(CrmInvoice.updateOne).toHaveBeenCalledWith(
        expect.objectContaining({ _id: req.params.id, creatorId: userId, status: { $in: ["sent", "pending", "partial", "overdue"] } }),
        expect.any(Array),
      );
      expect(res.json).toHaveBeenCalledWith({ success: true, data: updatedInvoice });
    });
  });

  describe("MediaKit", () => {
    it("gets media kit", async () => {
      CrmMediaKit.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue({ creatorId: userId, bio: "My bio" }) });
      await getMediaKit(req, res);
      expect(res.json).toHaveBeenCalledWith({ success: true, data: expect.objectContaining({ bio: "My bio" }) });
    });
  });
});

