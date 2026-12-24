const MODEL_CAPABILITIES = Object.freeze({
  'gpt-4o-mini': { provider: 'openai', tools: true, vision: true, json: true },
  'gpt-4o': { provider: 'openai', tools: true, vision: true, json: true },
  'claude-3-5-sonnet-latest': { provider: 'anthropic', tools: false, vision: true, json: false },
  'gemini-2.0-flash': { provider: 'gemini', tools: false, vision: true, json: true },
});

function configuredProvider() {
  const provider = (process.env.CREATOROS_AI_PROVIDER || (process.env.OPENAI_API_KEY ? 'openai' : '')).toLowerCase();
  const keyNames = { openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', openrouter: 'OPENROUTER_API_KEY', ollama: '' };
  const key = keyNames[provider] ? process.env[keyNames[provider]] : null;
  if (!provider || (provider !== 'ollama' && !key)) return null;
  return { provider, key };
}

function getStatus() {
  const configured = configuredProvider();
  const model = process.env.CREATOROS_AI_MODEL || null;
  return { configured: Boolean(configured && model), providerConfigured: Boolean(configured), modelConfigured: Boolean(model), provider: configured?.provider || null, model, gatewayFeatures: { structuredJson: true, nativeToolCalling: false, streaming: false, multimodalInput: false } };
}

async function completeJson({ messages, maxTokens = 1200, timeoutMs = 30000 }) {
  const config = configuredProvider();
  if (!config) {
    const error = new Error('No AI provider is configured. Add a server-side provider key to enable agent responses.');
    error.code = 'AI_PROVIDER_UNAVAILABLE'; error.status = 503; throw error;
  }
  const model = process.env.CREATOROS_AI_MODEL;
  if (!model) { const error = new Error('Set CREATOROS_AI_MODEL for the selected provider.'); error.code = 'AI_MODEL_REQUIRED'; error.status = 503; throw error; }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    if (['openai', 'openrouter', 'ollama'].includes(config.provider)) {
      const baseURL = config.provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : config.provider === 'ollama' ? (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434/v1') : process.env.OPENAI_BASE_URL;
      const { OpenAI } = require('openai');
      const client = new OpenAI({ apiKey: config.key || 'ollama-local', baseURL, timeout: timeoutMs, maxRetries: 1 });
      const response = await client.chat.completions.create({ model, messages, temperature: 0.2, max_tokens: maxTokens, response_format: { type: 'json_object' } }, { signal: controller.signal });
      return { content: response.choices?.[0]?.message?.content || '', usage: response.usage || null, provider: config.provider, model };
    }
    if (config.provider === 'anthropic') {
      const response = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json', 'x-api-key': config.key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: maxTokens, system: messages.find(item => item.role === 'system')?.content || '', messages: messages.filter(item => item.role !== 'system').map(item => ({ role: item.role === 'assistant' ? 'assistant' : 'user', content: item.content })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || `AI provider returned ${response.status}`);
      return { content: data.content?.map(part => part.text || '').join('') || '', usage: data.usage || null, provider: config.provider, model };
    }
    if (config.provider === 'gemini') {
      const prompt = messages.map(item => `${item.role.toUpperCase()}: ${item.content}`).join('\n\n');
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': config.key }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: maxTokens, temperature: 0.2 } }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || `AI provider returned ${response.status}`);
      return { content: data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('') || '', usage: data.usageMetadata || null, provider: config.provider, model };
    }
    const error = new Error(`Unsupported configured AI provider: ${config.provider}`); error.status = 503; throw error;
  } catch (error) {
    if (error.name === 'AbortError') { error.code = 'AI_PROVIDER_TIMEOUT'; error.status = 504; error.message = 'AI provider request timed out.'; }
    throw error;
  } finally { clearTimeout(timer); }
}

module.exports = { MODEL_CAPABILITIES, getStatus, completeJson };
