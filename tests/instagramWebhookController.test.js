jest.mock('../services/dmQueueService', () => ({
  dmQueue: {
    add: jest.fn().mockResolvedValue({ id: 'job-id' }),
  },
}));

describe('Instagram webhook event IDs', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  it('keeps distinct message IDs when a request-level event ID is shared', () => {
    const { buildEventId } = require('../controller/instagramWebhookController');

    const firstMessage = {
      mid: 'mid.first',
      text: 'first',
    };
    const secondMessage = {
      mid: 'mid.second',
      text: 'second',
    };

    const firstEventId = buildEventId('sender-1', 'creator-1', firstMessage, 1000);
    const secondEventId = buildEventId('sender-1', 'creator-1', secondMessage, 1001);

    expect(firstEventId).not.toBe(secondEventId);
  });

  it('produces a stable ID for the same message on webhook replay', () => {
    const { buildEventId } = require('../controller/instagramWebhookController');

    const message = {
      mid: 'mid.replay',
      text: 'hello',
    };

    expect(buildEventId('sender-1', 'creator-1', message, 2000))
      .toBe(buildEventId('sender-1', 'creator-1', message, 9999));
  });

  it('queues comment events separately with stable IDs and no outbound message payload', async () => {
    const controller = require('../controller/instagramWebhookController');
    const { dmQueue } = require('../services/dmQueueService');
    await controller.enqueueInstagramCommentEvent('ig-account-1', {
      id: 'comment-1',
      text: 'ROADMAP',
      from: { id: 'person-1' },
      media: { id: 'media-1', media_product_type: 'FEED' },
    }, 1234);
    const [jobName, data, options] = dmQueue.add.mock.calls[0];
    expect(jobName).toBe('process-comment');
    expect(options.jobId).toBe(data.eventId);
    expect(data).toMatchObject({ accountId: 'ig-account-1', commentId: 'comment-1', mediaId: 'media-1', provider: 'instagram' });
    expect(data).not.toHaveProperty('responseText');
  });
});

describe('bounded durable batch ingestion',()=>{
 afterEach(()=>{jest.resetModules();jest.clearAllMocks();});
 test('awaits every enqueue with bounded parallelism and retries failed batches without changing event identity',async()=>{
  const {handleWebhook}=require('../controller/instagramWebhookController');const {dmQueue}=require('../services/dmQueueService');
  let active=0,peak=0,completed=0;
  dmQueue.add.mockImplementation(async()=>{active++;peak=Math.max(peak,active);await new Promise(resolve=>setImmediate(resolve));active--;completed++;return {id:'queued'};});
  const body={object:'instagram',entry:[{id:'333',messaging:Array.from({length:20},(_,i)=>({sender:{id:'777'},timestamp:Date.now(),message:{mid:'batch-'+i,text:'guide'}}))}]};
  const res={status:jest.fn().mockReturnThis(),send:jest.fn().mockReturnThis(),sendStatus:jest.fn().mockReturnThis()};
  await handleWebhook({body},res,error=>{throw error;});expect(completed).toBe(20);expect(peak).toBeGreaterThan(1);expect(peak).toBeLessThanOrEqual(8);expect(res.status).toHaveBeenCalledWith(200);
  dmQueue.add.mockRejectedValueOnce(Object.assign(new Error('synthetic failure'),{code:'TEST_FAILURE'}));
  await handleWebhook({body:{object:'instagram',entry:[{id:'333',messaging:[body.entry[0].messaging[0]]}]}},res,error=>{throw error;});expect(res.status).toHaveBeenLastCalledWith(503);
 });
});
