const {
    sendInstagramDM,
    isWithinInstagramMessagingWindow,
} = require('../services/dmQueueService');

describe('Instagram inbound messaging window', () => {
    const now = Date.UTC(2026, 11, 16, 12, 0, 0);

    it('allows a recent user-initiated message timestamp', () => {
        expect(isWithinInstagramMessagingWindow(now - 1000, now)).toBe(true);
    });

    it('rejects events at or beyond the 24-hour window', () => {
        expect(isWithinInstagramMessagingWindow(now - 24 * 60 * 60 * 1000, now)).toBe(false);
        expect(isWithinInstagramMessagingWindow(now - 25 * 60 * 60 * 1000, now)).toBe(false);
    });

    it('fails closed for absent, malformed or implausibly future event times', () => {
        expect(isWithinInstagramMessagingWindow(undefined, now)).toBe(false);
        expect(isWithinInstagramMessagingWindow('not-a-time', now)).toBe(false);
        expect(isWithinInstagramMessagingWindow(now + 10 * 60 * 1000, now)).toBe(false);
    });
});

describe('DM Queue Service sendInstagramDM', () => {
    const originalFetch = global.fetch;
    const originalToken = process.env.INSTAGRAM_ACCESS_TOKEN;

    afterEach(() => {
        global.fetch = originalFetch;

        if (originalToken === undefined) {
            delete process.env.INSTAGRAM_ACCESS_TOKEN;
        } else {
            process.env.INSTAGRAM_ACCESS_TOKEN = originalToken;
        }

    });

    it('requires an account-specific access token', async () => {
        delete process.env.INSTAGRAM_ACCESS_TOKEN;

        await expect(sendInstagramDM('12345', 'Hello!'))
            .rejects.toMatchObject({
                code: 'DM_CREDENTIAL_MISSING',
            });
    });

    it('requires an explicit creator access token even when a global token exists', async () => {
        process.env.INSTAGRAM_ACCESS_TOKEN = 'global_token';
        const fetch = jest.fn();
        global.fetch = fetch;

        await expect(sendInstagramDM('12345', 'Hello!'))
            .rejects.toMatchObject({
                code: 'DM_CREDENTIAL_MISSING',
            });
        expect(fetch).not.toHaveBeenCalled();
    });

    it('uses the supplied creator access token for the outbound request', async () => {
        process.env.INSTAGRAM_ACCESS_TOKEN = 'global_token';

        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ message_id: 'mid.100' }),
        });

        const result = await sendInstagramDM('12345', 'Hello Instagram!', {
            accessToken: 'creator_token_a',
            accountId: 'ig-account-7',
        });

        expect(global.fetch).toHaveBeenCalledTimes(1);
        const [url, options] = global.fetch.mock.calls[0];

        expect(url).toBe('https://graph.instagram.com/v27.0/ig-account-7/messages');
        expect(options.method).toBe('POST');
        expect(options.headers).toEqual({
            Authorization: 'Bearer creator_token_a',
            'Content-Type': 'application/json',
        });
        expect(JSON.parse(options.body)).toEqual({
            recipient: { id: '12345' },
            message: { text: 'Hello Instagram!' },
        });
        expect(options.signal).toBeInstanceOf(AbortSignal);
        expect(result).toEqual({ success: true, messageId: 'mid.100' });
    });

    it('throws an error with the HTTP status when Graph API returns failure', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 400,
            json: async () => ({
                error: { message: 'Invalid OAuth access token.' },
            }),
        });

        try {
            await sendInstagramDM('12345', 'Hello!', {
                accessToken: 'invalid_token',
                accountId: 'ig-account-7',
            });
            fail('Expected sendInstagramDM to throw error');
        } catch (error) {
            expect(error.message).toContain('Instagram message delivery failed (400)');
            expect(error.status).toBe(400);
        }
    });
});
