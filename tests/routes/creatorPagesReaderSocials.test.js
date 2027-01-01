const fs = require("fs");
const path = require("path");
const resourceReader = require("../../public/js/pages/creator-resource-public");

describe("Creator Pages Reader — Clickable Social Icons & Minimalist Bio Toggle", () => {
  test("renders clickable social icons for https, http, and protocol-less URLs", () => {
    const html = resourceReader.socials([
      "https://instagram.com/ashu",
      "linkedin.com/in/aashutoshkumar",
      "http://github.com/aashutoshkumarbhardwaj",
      "https://portfolioo-phi-neon.vercel.app",
    ]);

    expect(html).toContain('href="https://instagram.com/ashu"');
    expect(html).toContain('href="https://linkedin.com/in/aashutoshkumar"');
    expect(html).toContain('href="http://github.com/aashutoshkumarbhardwaj"');
    expect(html).toContain('href="https://portfolioo-phi-neon.vercel.app/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("<svg");
  });

  test("resource-reader.ejs keeps creator name outside bio toggle and places social icons below @username", () => {
    const tpl = fs.readFileSync(
      path.join(__dirname, "../../view/partials/resource-reader.ejs"),
      "utf8",
    );
    expect(tpl).toContain("<strong><%= creator.name || 'Creator' %></strong>");
    expect(tpl.indexOf("<strong>")).toBeLessThan(tpl.indexOf("author-bio-toggle"));
    expect(tpl.indexOf("creator.username")).toBeLessThan(tpl.indexOf("resource-profile-links"));
    expect(tpl).not.toContain('class="toggle-label">About');
  });

  test("Link Library selection triggers instant preview sync and draft save", () => {
    const libraryJs = fs.readFileSync(
      path.join(__dirname, "../../public/js/shared-profile-library.js"),
      "utf8",
    );
    const enhJs = fs.readFileSync(
      path.join(__dirname, "../../public/js/pages/creator-page-enhancements.js"),
      "utf8",
    );
    expect(libraryJs).toContain("creatoros:social-profiles-applied");
    const accountsJs = fs.readFileSync(path.join(__dirname, '../../src/creator-pages/accounts.js'), 'utf8');
    expect(accountsJs).toContain('onApply(urls,state)');
    expect(accountsJs).toContain('refresh()');
    expect(enhJs).not.toContain('persistSelectedSocials');
    expect(enhJs).not.toContain('fetch(');
  });

  test("creator-reader.css increases frosted card opacity to 81% and keeps toggle borderless inside #creator-editor", () => {
    const css = fs.readFileSync(
      path.join(__dirname, "../../public/css/creator-reader.css"),
      "utf8",
    );
    expect(css).toContain("color-mix(in srgb,var(--sheet) 81%,transparent)");
    expect(css).toContain("#creator-editor .reader .author-bio-toggle");
    expect(css).toContain("background:transparent");
  });
});
