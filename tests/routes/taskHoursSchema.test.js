const Task = require('../../model/task');

describe('Task hour bounds (#1324)', () => {
  const base = { creatorId: '655000000000000000000010', title: 'Sample' };

  test.each(['estimatedHours', 'spentHours'])('%s rejects negative values', field => {
    const task = new Task({ ...base, [field]: -0.1 });
    expect(task.validateSync().errors[field].kind).toBe('min');
  });

  test.each([0, 2.5])('accepts %p hours', hours => {
    const task = new Task({ ...base, estimatedHours: hours, spentHours: hours });
    expect(task.validateSync()).toBeUndefined();
  });

  test('defaults missing hours to zero', () => {
    const task = new Task(base);
    expect(task.estimatedHours).toBe(0);
    expect(task.spentHours).toBe(0);
    expect(task.validateSync()).toBeUndefined();
  });
});
