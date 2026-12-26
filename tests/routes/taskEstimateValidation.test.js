// Verify the actual route chain without connecting to a database.
process.env.USE_MOCK_DB = 'true';
const mongoose = require('mongoose');
const express = require('express');
const request = require('supertest');

jest.mock('../../model/task', () => ({
    create: jest.fn(),
    findOne: jest.fn(),
    findOneAndDelete: jest.fn(),
    findOneAndUpdate: jest.fn(),
}));
jest.mock('../../middleware/auth', () => ({
    protect: (req, _res, next) => {
        req.user = { id: '655000000000000000000010' };
        next();
    },
}));
const Task = require('../../model/task');
const app = express();
app.use(express.json());
app.use(require('../../routes/taskRoutes'));
app.use(require('../../middleware/errorHandler'));

const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
beforeEach(() => {
    jest.clearAllMocks();
    process.env.USE_MOCK_DB = 'false';
    Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1, writable: true });
});
afterEach(() => {
    process.env.USE_MOCK_DB = 'true';
    if (originalReadyStateDescriptor) Object.defineProperty(mongoose.connection, 'readyState', originalReadyStateDescriptor);
    else delete mongoose.connection.readyState;
});

// Schema bounds are also enforced by the create/update entry points, including
// update operations that would otherwise bypass Mongoose's update validators.
describe('Task estimated hours API contract (#1324)', () => {
    const id = '655000000000000000000011';
    const basePath = '/api/tasks';
    const allowOwned = () => Task.findOne.mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: id }) }) });

    test.each([-1, '-0.1', 'Infinity', 'not-a-number', true, {}])('create and update reject invalid estimate %p without persistence writes', async value => {
        allowOwned();
        const create = await request(app).post(basePath).send({ title: 'Sample', estimatedHours: value });
        const update = await request(app).put(`${basePath}/${id}`).send({ estimatedHours: value });
        expect(create.status).toBe(400);
        expect(update.status).toBe(400);
        expect(Task.create).not.toHaveBeenCalled();
        expect(Task.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test.each([[undefined, 0], [0, 0], ['2.5', 2.5]])('allows estimate %p and defaults omitted estimates', async (value, expected) => {
        allowOwned();
        Task.create.mockResolvedValue({ _id: id, estimatedHours: expected });
        Task.findOneAndUpdate.mockResolvedValue({ _id: id, estimatedHours: expected });
        const create = await request(app).post(basePath).send({ title: 'Sample', estimatedHours: value });
        expect(create.status).toBe(201);
        expect(Task.create).toHaveBeenCalledWith(expect.objectContaining({ estimatedHours: expected }));
        if (value !== undefined) {
            const update = await request(app).put(`${basePath}/${id}`).send({ estimatedHours: value });
            expect(update.status).toBe(200);
            expect(Task.findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({ _id: id }), { $set: { estimatedHours: expected } }, { new: true });
        }
    });
});
