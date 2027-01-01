const { split, markup } = require('../public/js/creator-reader-pages');
const { render } = require('../public/js/pages/creator-resource-public');
const { documentWords } = require('../src/creator-pages/limits');
const { pageWordLimit } = require('../services/creatorPageEntitlements');
const paragraph = (n, extra = {}) => ({ type: 'paragraph', content: [{ type: 'text', text: Array.from({ length:n }, (_, i) => 'word' + i).join(' '), ...extra }] });
const document = (...content) => ({ type: 'doc', content });
const text = node => node.type === 'text' ? node.text : (node.content || []).map(text).join('');
describe('Creator Page body limits and rich-document pages', () => {
  test.each([0, 99, 100, 101, 300, 500])('%i words retain their order and marks', n => {
    const doc = document(paragraph(n, { marks:[{type:'bold'},{type:'link',attrs:{href:'https://example.org/guide'}}] }));
    const pages = split(doc);
    expect(pages).toHaveLength(Math.max(1, Math.ceil(n / 100)));
    expect(pages.map(text).join('')).toBe(text(doc));
    expect(pages.reduce((total, p) => total + documentWords(p), 0)).toBe(n);
    for (const page of pages) for (const p of page.content) for (const t of p.content) expect(t.marks).toEqual(doc.content[0].content[0].marks);
    expect(markup(doc, render).includes('aria-label="Content pages"')).toBe(n > 100);
  });
  test('word fragments with different marks and hard breaks are never lost or double counted', () => {
    const doc = document({ type:'paragraph',content:[{ type:'text',text:'one '.repeat(99)+'hel' },{ type:'text',text:'lo',marks:[{type:'italic'}] },{type:'hardBreak'},{type:'text',text:'next'}] });
    const pages = split(doc);
    expect(pages).toHaveLength(2);
    expect(documentWords(pages[0])).toBe(100);
    expect(pages.map(text).join('')).toBe(text(doc));
    expect(pages[0].content[0].content.some(c=>c.type==='hardBreak')).toBe(true);
  });
  test('ordered lists continue numbering, task state and tables retain structure', () => {
    const list = {type:'orderedList',attrs:{start:7},content:[1,2,3].map(()=>({type:'listItem',content:[paragraph(100)]}))};
    const pages = split(document(list));
    expect(pages.map(p=>p.content[0].attrs.start)).toEqual([7,8,9]);
    expect(render(pages[1])).toContain('<ol start="8">');
    const longItem = {type:'orderedList',attrs:{start:7},content:[{type:'listItem',content:[paragraph(150)]}]};
    expect(split(document(longItem))).toEqual([document(longItem)]);
    const table = {type:'table',content:[{type:'tableRow',content:[{type:'tableCell',content:[paragraph(150)]}]}]};
    const task = {type:'taskList',content:[{type:'taskItem',attrs:{checked:true},content:[paragraph(20)]}]};
    const richPages = split(document(table,task));
    expect(richPages[0].content[0]).toEqual(table);
    expect(richPages[1].content[0]).toEqual(task);
  });
  test('headings stay with the following short paragraph without an empty page', () => {
    const heading = {type:'heading',attrs:{level:2},content:[{type:'text',text:'Next chapter'}]};
    const pages=split(document(paragraph(97),heading,paragraph(10)));
    expect(pages).toHaveLength(2);expect(pages[1].content[0]).toEqual(heading);
  });
  test('long linked prose remains readable prose rather than a giant action button', () => {
    const doc=document(paragraph(100,{marks:[{type:'link',attrs:{href:'https://example.org/guide'}}]}));
    expect(render(doc)).toContain('href="https://example.org/guide"');
    expect(render(doc)).not.toContain('class="page-button"');
  });
  test('only current paid subscriptions receive500 words', () => {
    expect(pageWordLimit()).toBe(100);
    for (const planId of ['creator_pro','agency_scale']) {
      for (const status of ['active','trialing']) expect(pageWordLimit({planId,status})).toBe(500);
      for (const status of ['free','inactive','past_due','canceled','paused','unpaid','incomplete','incomplete_expired']) expect(pageWordLimit({planId,status})).toBe(100);
    }
    expect(pageWordLimit({planId:'starter',status:'active',priceMonthly:1000})).toBe(100);
    expect(pageWordLimit({planId:'creator_pro',status:'active',currentPeriodEnd:new Date(0)})).toBe(100);
    expect(pageWordLimit({planId:'creator_pro',status:'active',nextInvoiceDate:'invalid'})).toBe(100);
  });
});
