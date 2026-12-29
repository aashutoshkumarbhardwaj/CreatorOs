// Refresh from the repository root. Only public timestamps enter the chart.
// gh api --paginate -H 'Accept: application/vnd.github.star+json' 'repos/aashutoshkumarbhardwaj/CreatorOs/stargazers?per_page=100' --jq '.[].starred_at' | node docs/readme/stars.cjs
const fs = require('node:fs');
const path = require('node:path');

const dates = fs
  .readFileSync(0, 'utf8')
  .trim()
  .split(/\s+/)
  .map(Date.parse)
  .sort((a, b) => a - b);
const now = new Date();
if (dates.some((t) => !Number.isFinite(t) || t > +now))
  throw Error('Expected GitHub star timestamps');
const month = (t) => t.getUTCFullYear() * 12 + t.getUTCMonth();
const first = month(new Date(dates[0]));
const last = month(now);
const count = last - first + 1;
const step = 930 / count;
const width = Math.floor(step * 0.68);
const limit = Math.ceil(dates.length / 10) * 10;
const label = (t) =>
  t.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const y = (n) => 277 - Math.round((n * 182) / limit);
let bars = '',
  total = 0;
for (let i = 0; i < count; i++) {
  const start = new Date(Date.UTC(Math.floor(first / 12), (first % 12) + i));
  while (total < dates.length && month(new Date(dates[total])) <= first + i) total++;
  const x = Math.round(65 + (i + 0.5) * step);
  bars += `  <rect x="${x - width / 2}" y="${y(total)}" width="${width}" height="${277 - y(total)}" fill="${i === count - 1 ? '#ffda72' : '#37d6c8'}" stroke="#111" stroke-width="2"><title>${label(start)} · ${total}</title></rect>\n`;
  if (i === count - 1 || (i % Math.ceil(count / 6) === 0 && (count - i - 1) * step > 115))
    bars += `  <text x="${x}" y="308" text-anchor="middle">${label(start)}</text>\n`;
}
const rules = [0, 0.5, 1]
  .map(
    (f) =>
      `  <path d="M65 ${y(limit * f)}H995" stroke="#c6c0b8"/><text x="52" y="${y(limit * f) + 6}" text-anchor="end">${limit * f}</text>`,
  )
  .join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 334" role="img" aria-labelledby="title desc">
  <title id="title">CreatorOS on GitHub · ${dates.length} stars</title>
  <desc id="desc">Cumulative monthly count of accounts still starring the repository on ${now.toISOString().slice(0, 10)}.</desc>
  <rect width="1040" height="334" fill="#f8f4ea"/>
  <g font-family="Arial, sans-serif" font-weight="bold" fill="#161616" font-size="17">
  <text x="38" y="55" font-size="30" letter-spacing="-1">GitHub stars</text>
  <text x="995" y="53" text-anchor="end">${dates.length} stars · ${label(now)}</text>
${rules}
${bars}  </g>
</svg>\n`;
fs.writeFileSync(path.join(__dirname, 'stars.svg'), svg);
