const { MAX_PAGE_WORDS, documentWords } = require('./limits');
const MAX_CONTENT_CHARS = 200000;
const BLOCK_TYPES = new Set(["doc", "paragraph", "codeBlock", "text", "heading", "bulletList", "orderedList", "listItem", "blockquote", "horizontalRule", "hardBreak", "image", "youtube", "table", "tableRow", "tableCell", "tableHeader", "taskList", "taskItem"]);

function normalizeDocument(value, wordLimit = MAX_PAGE_WORDS) {
  if (!value || typeof value !== "object" || JSON.stringify(value).length > MAX_CONTENT_CHARS) {
    const error = new Error("Page content is missing or too large."); error.status = 400; throw error;
  }
  function clean(node, depth = 0) {
    if (depth > 20 || !node || typeof node !== "object" || !BLOCK_TYPES.has(node.type)) return null;
    const out = { type: node.type };
    if (node.type === "text") {
      out.text = String(node.text || "");
      if (out.text.length > 10000) {
        throw Object.assign(new Error("Split long text into sections of at most 10,000 characters."), { status: 400 });
      }
      if (Array.isArray(node.marks)) out.marks = node.marks.filter(mark => ["bold", "italic", "strike", "code", "link", "highlight", "underline"].includes(mark?.type)).slice(0, 15).map(mark => ({ type: mark.type, ...(mark.type === "link" && /^https?:\/\//i.test(mark.attrs?.href || "") ? { attrs: { href: String(mark.attrs.href).slice(0, 1000) } } : {}) }));
    }
    if (node.type === "orderedList") out.attrs = { start: Math.max(1, Math.min(10000, Number(node.attrs?.start) || 1)) };
    if (node.type === "heading") out.attrs = { level: [1, 2, 3].includes(Number(node.attrs?.level)) ? Number(node.attrs.level) : 2 };
    if (node.type === "image") {
      const src = safeUrl(node.attrs?.src);
      if (!src) return null;
      out.attrs = { src, alt: String(node.attrs?.alt || "").slice(0, 300), title: String(node.attrs?.title || "").slice(0, 200) };
    }
    if (node.type === "youtube") {
      const src = String(node.attrs?.src || "");
      const videoId = src.match(/(?:(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i)?.[1];
      if (!videoId) return null;
      out.attrs = { src: `https://www.youtube-nocookie.com/embed/${videoId}`, width: 640, height: 360 };
    }
    if (["tableCell", "tableHeader"].includes(node.type)) out.attrs = { colspan: Math.max(1, Math.min(10, Number(node.attrs?.colspan) || 1)), rowspan: Math.max(1, Math.min(20, Number(node.attrs?.rowspan) || 1)), colwidth: null };
    if (node.type === "taskItem") out.attrs = { checked: Boolean(node.attrs?.checked) };
    if (Array.isArray(node.content)) {
      if (node.content.length > 500) {
        throw Object.assign(new Error("Use at most 500 blocks per section."), { status: 400 });
      }
      out.content = node.content.map(child => clean(child, depth + 1)).filter(Boolean);
    }
    return out;
  }
  const document = clean(value);
  if (!document || document.type !== "doc") { const error = new Error("Page content format is invalid."); error.status = 400; throw error; }
  if (documentWords(document) > wordLimit) {
    throw Object.assign(new Error(`Page content must be ${wordLimit} words or fewer. Older long drafts may be shortened without growing them.`), { status: 400 });
  }
  return document;
}


function safeUrl(input) {
  const value = String(input || "").trim();
  if (!value) return "";
  if (/^\/resources\/files\/[A-Za-z0-9_-]{20,80}$/.test(value)) return value;
  try { const parsed = new URL(value); return parsed.protocol === "https:" ? value.slice(0, 500) : ""; } catch { return ""; }
}


module.exports = {normalizeDocument, safeUrl};
