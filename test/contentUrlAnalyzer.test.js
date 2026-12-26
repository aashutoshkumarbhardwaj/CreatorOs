const { analyzeContentUrl, cleanInputUrl, identifyContent } = require('../utils/contentUrlAnalyzer');

describe('content URL analyzer', () => {
  test.each([
    ['https://youtu.be/abc123?t=4', 'YouTube', 'video', 'abc123'],
    ['https://www.youtube.com/shorts/xyz456', 'YouTube', 'short', 'xyz456'],
    ['https://www.instagram.com/reel/ABC123/', 'Instagram', 'reel', 'ABC123'],
    ['https://x.com/creator/status/123456', 'X', 'post', '123456'],
  ])('identifies %s links', (url, platform, resourceType, resourceId) => {
    expect(identifyContent(new URL(url))).toMatchObject({ platform, resourceType, resourceId });
  });

  test.each(['javascript:alert(1)', 'http://127.0.0.1/admin', 'http://[::1]/'])('rejects unsafe URL %s', (url) => {
    expect(() => cleanInputUrl(url)).toThrow();
  });

  test('reports platform and data limits without inventing metrics when no provider is configured', async () => {
    const result = await analyzeContentUrl('https://youtu.be/abc123', { youtubeApiKey: '' });
    expect(result.content.platform).toBe('YouTube');
    expect(result.metrics).toEqual([]);
    expect(result.capabilities.privateAnalytics).toBe('needs_creator_oauth');
    expect(result.findings.join(' ')).toMatch(/no metrics were invented/);
  });

  test('uses only the fixed YouTube API endpoint and returns observed public counters', async () => {
    const fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{
        snippet: { title: 'Test video', channelTitle: 'Creator', publishedAt: '2024-01-01T00:00:00Z', thumbnails: { high: { url: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg' } } },
        statistics: { viewCount: '1200', likeCount: '72' },
        contentDetails: { duration: 'PT30S' },
      }] }),
    });
    const result = await analyzeContentUrl('https://www.youtube.com/watch?v=abc123', { youtubeApiKey: 'test-only', fetch });
    const [requestUrl, options] = fetch.mock.calls[0];
    expect(requestUrl.origin).toBe('https://youtube.googleapis.com');
    expect(requestUrl.pathname).toBe('/youtube/v3/videos');
    expect(options.redirect).toBe('error');
    expect(result.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Views', value: 1200, classification: 'publicly_observed' }),
      expect.objectContaining({ name: 'Likes', value: 72 }),
    ]));
    expect(result.metrics.some((metric) => /retention|revenue|reach/i.test(metric.name))).toBe(false);
    expect(result.content.title).toBe('Test video');
  });

  test('does not fetch arbitrary Instagram destinations', async () => {
    const fetch = jest.fn();
    const result = await analyzeContentUrl('https://www.instagram.com/reel/ABC123/', { youtubeApiKey: 'test', fetch });
    expect(fetch).not.toHaveBeenCalled();
    expect(result.capabilities.privateAnalytics).toBe('needs_owner_authorization');
    expect(result.metrics).toEqual([]);
  });
});
