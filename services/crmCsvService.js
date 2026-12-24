const MAX_CSV_BYTES = 1024 * 1024;
const MAX_CONTACT_ROWS = 500;
const IMPORT_FIELDS = ["name", "email", "phone", "jobTitle", "website", "industry", "niche", "leadSource", "tags"];

function parseCsv(input) {
  if (typeof input !== "string" || Buffer.byteLength(input, "utf8") > MAX_CSV_BYTES) {
    const error = new Error("CSV must be text under 1 MB."); error.status = 413; throw error;
  }
  const text = input.replace(/^\uFEFF/, "");
  const rows = [];
  let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field); field = "";
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
    } else field += char;
  }
  if (quoted) { const error = new Error("CSV contains an unclosed quoted field."); error.status = 400; throw error; }
  row.push(field);
  if (row.some(value => value.trim())) rows.push(row);
  if (!rows.length) { const error = new Error("CSV is empty."); error.status = 400; throw error; }

  const headers = rows.shift().map(value => value.trim());
  if (!headers.includes("name")) { const error = new Error("CSV needs a name column."); error.status = 400; throw error; }
  if (new Set(headers).size !== headers.length || headers.some(header => !IMPORT_FIELDS.includes(header))) {
    const error = new Error(`Use only these columns: ${IMPORT_FIELDS.join(", ")}.`); error.status = 400; throw error;
  }
  if (rows.length > MAX_CONTACT_ROWS) { const error = new Error(`Import up to ${MAX_CONTACT_ROWS} contacts at a time.`); error.status = 413; throw error; }
  return rows.map((values, index) => ({
    row: index + 2,
    data: Object.fromEntries(headers.map((header, column) => [header, values[column] || ""])) ,
  }));
}

function csvCell(value) {
  let cell = value == null ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+@\-]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

function stringifyContacts(contacts) {
  const headers = ["name", "email", "phone", "jobTitle", "companyName", "website", "industry", "niche", "tags", "leadSource", "consentStatus"];
  const rows = contacts.map(contact => [
    contact.name, contact.email, contact.phone, contact.jobTitle, contact.companyId?.companyName,
    contact.website, contact.industry, contact.niche, (contact.tags || []).join("|"), contact.leadSource,
    contact.consent?.status,
  ]);
  return [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
}

module.exports = { parseCsv, stringifyContacts, IMPORT_FIELDS, MAX_CONTACT_ROWS, MAX_CSV_BYTES };
