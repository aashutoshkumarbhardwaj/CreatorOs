const fs = require('fs');
const path = require('path');

describe('CSP nonce Helmet ordering', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');

    test('generates nonce before Helmet and uses Helmet CSP directives', () => {
        const nonceIdx = source.indexOf('res.locals.nonce = crypto.randomBytes');
        const helmetIdx = source.indexOf('helmet({');
        const cspFalseIdx = source.indexOf('contentSecurityPolicy: false');
        const scopedCspHelperIdx = source.indexOf("function allowCsrfProtectedPasswordForm(res)");

        expect(nonceIdx).toBeGreaterThan(-1);
        expect(helmetIdx).toBeGreaterThan(-1);
        expect(nonceIdx).toBeLessThan(helmetIdx);
        expect(cspFalseIdx).toBe(-1);
        expect(scopedCspHelperIdx).toBeGreaterThan(helmetIdx);
        expect(source.match(/allowCsrfProtectedPasswordForm\(res\)/g)).toHaveLength(3);
        expect(source).toContain("policy.replace(/;\\s*form-action\\s+[^;]+/i, \"\")");
        expect(source).toContain("(req, res) => `'nonce-${res.locals.nonce}'`");
    });
});
