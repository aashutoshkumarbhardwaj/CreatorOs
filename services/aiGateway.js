const { fetchWithTimeout } = require("../utils/httpClient");

const MODEL_CAPABILITIES = Object.freeze({
  "gpt-4o-mini": { provider: "openai", tools: true, vision: true, json: true },
  "gpt-4o": { provider: "openai", tools: true, vision: true, json: true },
  "claude-3-5-sonnet-latest": { provider: "anthropic", tools: false, vision: true, json: false },
  "gemini-2.0-flash": { provider: "gemini", tools: false, vision: true, json: true },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { provider: "cloudflare", tools: true, vision: false, json: true },
  "@cf/meta/llama-3.1-8b-instruct": { provider: "cloudflare", tools: false, vision: false, json: true },
});

function getCloudflareGatewayConfig(env = process.env) {
  const accountId = (env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const gatewayId = (env.CLOUDFLARE_AI_GATEWAY_ID || "").trim();
  const gatewayToken = (env.CLOUDFLARE_AI_GATEWAY_TOKEN || "").trim();
  if (!accountId || !gatewayId) return null;
  return {
    accountId,
    gatewayId,
    gatewayToken,
    baseUrl: `https://gateway.ai.cloudflare.com/v1/${encodeURIComponent(accountId)}/${encodeURIComponent(gatewayId)}`,
  };
}

function resolveProviderBaseUrl(provider, env = process.env) {
  const gateway = getCloudflareGatewayConfig(env);
  if (gateway) {
    if (provider === "openai") return `${gateway.baseUrl}/openai`;
    if (provider === "openrouter") return `${gateway.baseUrl}/openrouter`;
    if (provider === "anthropic") return `${gateway.baseUrl}/anthropic`;
    if (provider === "gemini") return `${gateway.baseUrl}/google-ai-studio`;
    if (provider === "cloudflare") return `${gateway.baseUrl}/workers-ai/v1`;
  }
  if (provider === "openrouter") return "https://openrouter.ai/api/v1";
  if (provider === "ollama") return env.OLLAMA_BASE_URL || "http://127.0.0.1:11434/v1";
  if (provider === "cloudflare") {
    const accountId = (env.CLOUDFLARE_ACCOUNT_ID || "").trim();
    return accountId
      ? `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1`
      : null;
  }
  if (provider === "anthropic") return "https://api.anthropic.com";
  if (provider === "gemini") return "https://generativelanguage.googleapis.com";
  return env.OPENAI_BASE_URL || undefined;
}

function configuredProvider(env = process.env) {
  const explicit = (env.CREATOROS_AI_PROVIDER || "").toLowerCase();
  const hasWorkersAi = Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
  const provider = explicit || (env.OPENAI_API_KEY ? "openai" : hasWorkersAi ? "cloudflare" : "");
  const keyNames = {
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    gemini: "GEMINI_API_KEY",
    openrouter: "OPENROUTER_API_KEY",
    cloudflare: "CLOUDFLARE_API_TOKEN",
    ollama: "",
    huggingface: "HF_INFERENCE_TOKEN",
  };
  const key = keyNames[provider] ? env[keyNames[provider]] : null;
  if (!provider) return null;
  if (provider === "cloudflare" && !hasWorkersAi) return null;
  if (provider !== "ollama" && !key) return null;
  if (provider === 'huggingface' && !approvedHuggingFaceModel(env)) return null;
  return { provider, key, accountId: (env.CLOUDFLARE_ACCOUNT_ID || "").trim() || null };
}

// Exact operator-approved model/provider pairs only. Never auto-route or reuse
// the separate dataset-upload token. No model or endpoint comes from a browser.
function approvedHuggingFaceModel(env = process.env) {
  const model = (env.CREATOROS_AI_MODEL || '').trim();
  const allowed = (env.HF_INFERENCE_ALLOWED_MODELS || '').split(',').map(value=>value.trim()).filter(Boolean);
  const provider = model.split(':')[1];
  return /^[\w.-]+\/[\w.-]+:[a-z0-9-]+$/.test(model)
    && !['auto','fastest','cheapest','preferred'].includes(provider) && allowed.includes(model);
}

function getGatewayHeaders(env = process.env) {
  const gateway = getCloudflareGatewayConfig(env);
  if (gateway && gateway.gatewayToken) {
    return { "cf-aig-authorization": `Bearer ${gateway.gatewayToken}` };
  }
  return {};
}

function getStatus() {
  const configured = configuredProvider();
  const model = process.env.CREATOROS_AI_MODEL || null;
  const gateway = getCloudflareGatewayConfig();
  return {
    configured: Boolean(configured && model),
    providerConfigured: Boolean(configured),
    modelConfigured: Boolean(model),
    provider: configured?.provider || null,
    model,
    cloudflareGatewayEnabled: Boolean(gateway),
    gatewayFeatures: {
      structuredJson: true,
      nativeToolCalling: Boolean(model && MODEL_CAPABILITIES[model]?.tools),
      streaming: false,
      multimodalInput: Boolean(model && MODEL_CAPABILITIES[model]?.vision),
      edgeCaching: Boolean(gateway),
    },
  };
}

async function completeJson({ messages, maxTokens = 1200, timeoutMs = 30000 }) {
  const config = configuredProvider();
  if (!config) {
    const error = new Error(
      "No AI provider is configured. Add a server-side provider key (or Cloudflare Workers AI credentials) to enable agent responses.",
    );
    error.code = "AI_PROVIDER_UNAVAILABLE";
    error.status = 503;
    throw error;
  }
  const model = process.env.CREATOROS_AI_MODEL;
  if (!model) {
    const error = new Error("Set CREATOROS_AI_MODEL for the selected provider.");
    error.code = "AI_MODEL_REQUIRED";
    error.status = 503;
    throw error;
  }

  const gatewayHeaders = getGatewayHeaders();
  const baseUrl = resolveProviderBaseUrl(config.provider);

  try {
    if (config.provider === 'huggingface') {
      const response = await fetchWithTimeout('https://router.huggingface.co/v1/chat/completions', {
        method:'POST',timeoutMs,breakerName:'ai-huggingface',
        headers:{'content-type':'application/json',Authorization:`Bearer ${config.key}`},
        body:JSON.stringify({model:model.trim(),messages,max_tokens:maxTokens,temperature:0.4,response_format:{type:'json_object'}}),
      });
      if (!response.ok) throw Object.assign(new Error('The approved Hugging Face model is unavailable. Check its provider and server configuration.'),{status:503,code:'AI_PROVIDER_ERROR'});
      const data = await response.json();
      return {content:data.choices?.[0]?.message?.content || '',usage:data.usage || null,provider:'huggingface',model};
    }
    if (config.provider === "cloudflare") {
      if (!baseUrl) {
        const error = new Error("CLOUDFLARE_ACCOUNT_ID is required for Cloudflare Workers AI.");
        error.code = "AI_PROVIDER_UNAVAILABLE";
        error.status = 503;
        throw error;
      }
      const response = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
        method: "POST",
        timeoutMs,
        breakerName: "cloudflare-workers-ai",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${config.key}`,
          ...gatewayHeaders,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.2,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.errors?.[0]?.message || data.error?.message || `Cloudflare AI returned ${response.status}`);
      }
      return {
        content: data.choices?.[0]?.message?.content || data.result?.response || "",
        usage: data.usage || null,
        provider: "cloudflare",
        model,
      };
    }

    if (["openai", "openrouter", "ollama"].includes(config.provider)) {
      const { OpenAI } = require("openai");
      const client = new OpenAI({
        apiKey: config.key || "ollama-local",
        baseURL: baseUrl,
        defaultHeaders: gatewayHeaders,
        timeout: timeoutMs,
        maxRetries: 1,
      });
      const response = await client.chat.completions.create({
        model,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
      });
      return {
        content: response.choices?.[0]?.message?.content || "",
        usage: response.usage || null,
        provider: config.provider,
        model,
      };
    }

    if (config.provider === "anthropic") {
      const response = await fetchWithTimeout(`${baseUrl}/v1/messages`, {
        method: "POST",
        timeoutMs,
        breakerName: "ai-anthropic",
        headers: {
          "content-type": "application/json",
          "x-api-key": config.key,
          "anthropic-version": "2023-06-01",
          ...gatewayHeaders,
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          system: messages.find((item) => item.role === "system")?.content || "",
          messages: messages
            .filter((item) => item.role !== "system")
            .map((item) => ({ role: item.role === "assistant" ? "assistant" : "user", content: item.content })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || `AI provider returned ${response.status}`);
      return {
        content: data.content?.map((part) => part.text || "").join("") || "",
        usage: data.usage || null,
        provider: config.provider,
        model,
      };
    }

    if (config.provider === "gemini") {
      const prompt = messages.map((item) => `${item.role.toUpperCase()}: ${item.content}`).join("\n\n");
      const response = await fetchWithTimeout(
        `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          timeoutMs,
          breakerName: "ai-gemini",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": config.key,
            ...gatewayHeaders,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens, temperature: 0.2 },
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || `AI provider returned ${response.status}`);
      return {
        content: data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "",
        usage: data.usageMetadata || null,
        provider: config.provider,
        model,
      };
    }

    const error = new Error(`Unsupported configured AI provider: ${config.provider}`);
    error.status = 503;
    throw error;
  } catch (error) {
    if (error.name === "AbortError" || error.name === "TimeoutError") {
      error.code = "AI_PROVIDER_TIMEOUT";
      error.status = 504;
      error.message = "AI provider request timed out.";
    }
    throw error;
  }
}

module.exports = {
  MODEL_CAPABILITIES,
  getCloudflareGatewayConfig,
  resolveProviderBaseUrl,
  getGatewayHeaders,
  getStatus,
  completeJson,
  approvedHuggingFaceModel,
};
