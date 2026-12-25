const request = require("supertest");
const express = require("express");
const {
  sanitizePrompt,
  extractKeywords,
  generateHashtagMatrix,
  analyzeContentSeo,
  predictContentPerformance,
  generateConversationalResponse,
  generateCreatorInsights,
} = require("../services/aiAssistantService");

describe("AI Creator Assistant Service Unit Tests", () => {
  test("sanitizePrompt should strip sensitive API keys, tokens, emails, and credit cards", () => {
    const raw = "My key is sk-1234567890abcdef1234567890abcdef and email user@example.com with Bearer token_secret_12345";
    const sanitized = sanitizePrompt(raw);
    expect(sanitized).not.toContain("sk-1234567890abcdef1234567890abcdef");
    expect(sanitized).not.toContain("user@example.com");
    expect(sanitized).not.toContain("Bearer token_secret_12345");
    expect(sanitized).toContain("[REDACTED_API_KEY]");
    expect(sanitized).toContain("[REDACTED_EMAIL]");
    expect(sanitized).toContain("[REDACTED_TOKEN]");
  });

  test("extractKeywords should extract relevant non-stopwords", () => {
    const text = "Discover how to double your Instagram content engagement and audience growth strategies";
    const keywords = extractKeywords(text, 4);
    expect(Array.isArray(keywords)).toBe(true);
    expect(keywords.length).toBeGreaterThan(0);
    expect(keywords).toContain("instagram");
    expect(keywords).not.toContain("the");
    expect(keywords).not.toContain("and");
  });

  test("generateHashtagMatrix should categorize topic-inferred tags without popularity claims", () => {
    const topic = "YouTube Shorts editing secrets";
    const matrix = generateHashtagMatrix(topic, "youtube");
    expect(matrix).toHaveProperty("broad");
    expect(matrix).toHaveProperty("niche");
    expect(matrix).toHaveProperty("micro");
    expect(Array.isArray(matrix.broad)).toBe(true);
    expect(matrix.broad[0]).toContain("#");
    expect(matrix.provenance).toContain("popularity");
  });

  test("analyzeContentSeo should return text checks without implying search-ranking access", () => {
    const text = "5 proven secrets to boost your YouTube video click-through rate and subscriber growth!";
    const seo = analyzeContentSeo(text, "youtube");
    expect(seo).toHaveProperty("seoScore");
    expect(seo.seoScore).toBeNull();
    expect(seo.metricStatus).toBe("unavailable");
    expect(seo.checks.wordCount).toBeGreaterThan(0);
    expect(Array.isArray(seo.titleSuggestions)).toBe(true);
    expect(seo.titleSuggestions.length).toBeGreaterThan(0);
  });

  test("predictContentPerformance should not fabricate performance or posting-time metrics", () => {
    const text = "Stop making this huge mistake when launching your digital products online!";
    const prediction = predictContentPerformance(text, "instagram");
    expect(prediction.performanceStatus).toBe("unavailable");
    expect(prediction).not.toHaveProperty("viralityScore");
    expect(prediction.checks).toHaveProperty("wordCount");
    expect(prediction).not.toHaveProperty("recommendedPostingTime");
    expect(prediction.checks).toHaveProperty("wordCount");
  });

  test("generateConversationalResponse fails closed without an AI provider", async () => {
    const names = ['CREATOROS_AI_PROVIDER', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY'];
    const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
    names.forEach(name => { delete process.env[name]; });
    try {
      await expect(generateConversationalResponse({ prompt: "Give me 3 video hooks for tech review", platform: "youtube", tone: "energetic" })).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE', status: 503 });
    } finally {
      names.forEach(name => { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; });
    }
  });

  test("generateCreatorInsights should yield 3 category growth insights", () => {
    const insights = generateCreatorInsights({ niche: "Tech Creator" });
    expect(Array.isArray(insights)).toBe(true);
    expect(insights.length).toBe(3);
    expect(insights[0]).toHaveProperty("category");
    expect(insights[0]).toHaveProperty("tip");
    expect(insights[0].impactScore).toBeNull();
  });
});
