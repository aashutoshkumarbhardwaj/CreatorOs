const mongoose = require('mongoose');
const express = require('express');
const request = require('supertest');
const Task = require('../../model/task');
const CrmContact = require('../../model/crmContact');
const CrmDeal = require('../../model/crmDeal');

const USER_A = new mongoose.Types.ObjectId().toString();
const USER_B = new mongoose.Types.ObjectId().toString();

const mockProtect = jest.fn((req, res, next) => {
    req.user = { id: USER_A };
    next();
});

jest.mock('../../middleware/auth', () => ({
    protect: mockProtect,
}));

const taskRoutes = require('../../routes/taskRoutes');

const app = express();
app.use(express.json());
app.use(taskRoutes);

describe('Task Ownership IDOR & MongoDB Operator Integration', () => {
    beforeAll(() => {
        process.env.USE_MOCK_DB = 'false';
    });

    beforeEach(async () => {
        await Task.deleteMany({});
        await CrmContact.deleteMany({ creatorId: { $in: [USER_A, USER_B] } });
        await CrmDeal.deleteMany({ creatorId: { $in: [USER_A, USER_B] } });
    });

    it('prevents a user from transferring task ownership via $set operator injection', async () => {
        const task = await Task.create({
            creatorId: USER_A,
            title: 'My original task',
            status: 'todo',
            priority: 'low',
            category: 'content',
        });

        const res = await request(app)
            .put('/api/tasks/' + task._id)
            .send({
                title: 'Updated title',
                $set: { creatorId: USER_B },
            });

        expect(res.status).toBe(200);

        const updatedTask = await Task.findById(task._id);

        expect(updatedTask.creatorId.toString()).toBe(USER_A);
        
        expect(updatedTask.title).toBe('Updated title');
    });

    it('creates CRM follow-ups linked only to records owned by the task creator', async () => {
        const contact = await CrmContact.create({ creatorId: USER_A, name: 'Agency Contact' });
        const deal = await CrmDeal.create({ creatorId: USER_A, companyName: 'Agency Client', dealName: 'Audit' });
        const response = await request(app).post('/api/tasks').send({
            title: 'Send proposal follow-up', category: 'sponsorship', priority: 'high',
            dueDate: '2026-12-20T10:00:00.000Z', crmContactId: String(contact._id), crmDealId: String(deal._id),
        });
        expect(response.status).toBe(201);
        const saved = await Task.findById(response.body.task._id);
        expect(saved.crmContactId.toString()).toBe(String(contact._id));
        expect(saved.crmDealId.toString()).toBe(String(deal._id));

        const privateContact = await CrmContact.create({ creatorId: USER_B, name: 'Other Workspace Contact' });
        const denied = await request(app).post('/api/tasks').send({ title: 'Cross owner follow-up', crmContactId: String(privateContact._id) });
        expect(denied.status).toBe(404);
        expect(await Task.countDocuments({ creatorId: USER_A })).toBe(1);
    });
});
