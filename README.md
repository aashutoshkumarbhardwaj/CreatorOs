<p align="center">
  <a href="https://officialcreatoros.vercel.app/"><img src="docs/readme/cover.jpg" width="100%" alt="CreatorOS — Publish your work. See what clicks. Sky Ticket and Aurora Smart Bio previews."></a>
</p>

<p align="center">
  <a href="https://officialcreatoros.vercel.app/"><strong>Open&nbsp;CreatorOS&nbsp;↗</strong></a> &nbsp; · &nbsp;
  <a href="#quick-start">Quick&nbsp;start</a> &nbsp; · &nbsp;
  <a href="docs/readme/gallery.md">48&nbsp;templates</a> &nbsp; · &nbsp;
  <a href="#connect-an-ai-agent">MCP</a> &nbsp; · &nbsp;
  <a href="#contribute">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/aashutoshkumarbhardwaj/CreatorOs/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/aashutoshkumarbhardwaj/CreatorOs?style=flat-square&amp;color=ffda72&amp;labelColor=171717"></a>
  <a href="https://github.com/aashutoshkumarbhardwaj/CreatorOs/forks"><img alt="GitHub forks" src="https://img.shields.io/github/forks/aashutoshkumarbhardwaj/CreatorOs?style=flat-square&amp;color=37d6c8&amp;labelColor=171717"></a>
  <a href="https://github.com/aashutoshkumarbhardwaj/CreatorOs/graphs/contributors"><img alt="GitHub contributors" src="https://img.shields.io/github/contributors/aashutoshkumarbhardwaj/CreatorOs?style=flat-square&amp;color=c5b4ff&amp;labelColor=171717"></a>
  <a href="https://github.com/aashutoshkumarbhardwaj/CreatorOs/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/aashutoshkumarbhardwaj/CreatorOs?style=flat-square&amp;color=ffac98&amp;labelColor=171717"></a>
</p>

# CreatorOS

CreatorOS is an India-first workspace for independent creators, freelancers and small teams. Publish a link in bio, share a guide through a short link or QR code, and see which links readers click. You can also plan content, track brand deals and prepare Instagram replies from the same account.

The [local demo](#quick-start) includes sample profiles and analytics. [Check feature availability](docs/QUALITY_SCORE.md) before connecting a live account.

## Choose a look

Smart Bio and Creator Pages share **48 templates**. Try a design with sample content, preview it with your own links, then publish when you’re ready. Later edits stay in your draft until you publish again.

[![Four Smart Bio styles with sample profiles, from left to right — Pink Pop, Pop Art, Neo Brutalism and Pixel Club](docs/readme/set-5.jpg)](docs/readme/gallery.md#bold-colour)

**[Browse all 48 designs →](docs/readme/gallery.md)** &nbsp; [Music and audio](docs/readme/gallery.md#music-and-audio) · [Cover designs](docs/readme/gallery.md#cover-picks) · [Portfolio](docs/readme/gallery.md#at-the-studio) · [After dark](docs/readme/gallery.md#after-dark)

## Share a guide with your audience

Imagine you teach balcony gardening. You’ve made a planting calendar and want to share it in your bio, at a workshop and in replies to a Reel.

1. **Write the guide in Creator Pages.** Add a checklist, highlight the planting dates and paste a link to the calendar. Check the live preview, publish the page and add it to Smart Bio.
2. **Make a workshop QR in Titli.** Shorten the page URL, add campaign tags and download a QR code. Standard codes export as PNG or SVG. Photo QR blends an image into a PNG in your browser. Test it on a phone before printing.
3. **Prepare an Instagram reply.** Choose the Reel, match a keyword like `garden` and preview the message. Save a draft, then review the exact version before activation. Try the simulator without sending anything.

[![A Botanical Creator Page for a balcony garden, beside a flower Photo QR that opens this GitHub repository](docs/readme/publish.png)](https://github.com/aashutoshkumarbhardwaj/CreatorOs)

<details>
<summary><strong>See the AutoDM editor and delivery controls</strong></summary>

Choose posts, Reels, incoming DMs, Story replies or mentions, Live comments, or a shared post. Set keyword exclusions, rotate public acknowledgements, add buttons and schedule follow-ups. You can ask for a follow or an email address. The recipient can skip the prompt. A STOP reply suppresses future delivery.

![AutoDM draft with a 30-second delay, private planting calendar link and a public acknowledgement](docs/readme/autodm.png)

Live delivery requires a professional Instagram account, Meta permissions and review, signed webhooks, Redis and a running worker. Lead and comment review uses local rules. Hiding or restoring a comment requires approval. [Read the Instagram setup guide](docs/DM_AUTOMATION_SETUP.md).

</details>

## See what worked

Compare the last **7 or 30 days** with the previous period. Switch the daily chart between link clicks, page views, bio views and bio clicks. Follow a card’s arrow to investigate the underlying activity.

![Creator dashboard with four period comparisons, daily activity, two enabled DM rules and follower changes from sample data](docs/readme/dashboard.png)

A QR visit and a direct visit to the same short link contribute to its click total. Follower growth compares dated account snapshots. It cannot tell you which message caused someone to follow. [How analytics works](docs/CREATOR_ANALYTICS_2.md)

## More in the workspace

| Tool | What you can do |
| --- | --- |
| **Titli and Link Library** | Edit destinations, protect links with a password, set expiry dates and search your links. Try keyword, number and emoji aliases in beta. |
| **Pages & Files** | Draft resources, add social links and reuse public files. Production file uploads need configured storage. |
| **Creator CRM** | Track contacts, deals, invoices, recorded payments and follow-ups. Estimate sponsorship rates in INR and save a rate card. |
| **Content OS** | Move ideas through a board, draft scripts and captions, and organize a calendar. Scheduling a calendar item does not publish it to social media. |
| **Inbox and planning** | Search saved messages, mark important conversations, track tasks and review bookings. Some tools are grouped under **Coming Soon** as previews. |
| **CreatorOS Assistant** | Ask for draft edits or suggestions, inspect the proposed changes and decide what to apply. AI features require a [configured provider](docs/AI_AGENT_SETUP.md). |

See the [feature inventory](docs/FEATURE_INVENTORY.md) for individual screens and the [roadmap](ROADMAP.md) for planned work.

## Quick start

Use **Node.js 24**, npm and a local `mongod` binary. The demo starts an isolated MongoDB instance with sample accounts. You can try it without connecting Google, Instagram or an AI provider.

```sh
git clone https://github.com/aashutoshkumarbhardwaj/CreatorOs.git
cd CreatorOs
npm ci
npm run build
export MONGOMS_SYSTEM_BINARY="$(command -v mongod)"
node tests/e2e/bio-server.js
```

Open [the local sign-in page](http://127.0.0.1:3087/login). For the sample dashboard, use `dashboard@bio.test` and `BioBrowserTest123!`. These credentials belong only to the [disposable demo](tests/e2e/bio-server.js). Press Ctrl+C to stop it. Restarting clears the demo data.

<details>
<summary><strong>Keep your work in a local development database</strong></summary>

Start MongoDB separately. In a fresh checkout, copy the example configuration once.

```sh
cp .env.example .env.local
```

Set `MONGODB_URI` to a development database, set `APP_URL=http://localhost:3000` and replace the placeholder secrets. Generate a different value for each secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Leave unused provider and Redis settings empty. Keep your environment files private.

Run `npm run dev` and open [localhost:3000](http://localhost:3000). See [email verification](docs/EMAIL_VERIFICATION.md) for account setup. The demo accounts only exist on port 3087 in the isolated server.

For the development containers, review [the Compose file](docker-compose.dev.yml) and use `npm run docker:dev`. Stop the stack with `npm run docker:dev:down`. Check [deployment readiness](docs/DEPLOYMENT_READINESS.md) before hosting a public instance.

</details>

## Connect an AI agent

The **Model Context Protocol (MCP) beta** lets Codex, Claude Code and Hermes Agent work with a creator’s personal workspace. The [catalog](services/mcp/catalog.js) covers **71 actions** across **27 permission choices**. Each client sees only the tools its permissions and your configuration allow.

> Find my three most-clicked links this month. Put them at the top of my Smart Bio draft and show me the preview. Wait for my approval before publishing.

1. For a local trial, stop the demo first and run `TEST_CREATOROS_MCP=1 node tests/e2e/bio-server.js` in the same shell.
2. Open the [local sign-in page](http://127.0.0.1:3087/login), choose Google and select **Sign in as test creator** in the simulator. Open **Integrations** and follow the instructions for your client.
3. Grant only the access you need. Review sensitive actions in the browser and revoke access from Integrations.

MCP is disabled by default. Hosted use needs its own OAuth configuration. The beta does not grant direct DM sending or billing access. [Preview Integrations](docs/readme/integrations.png) · [Client setup, permissions and supported actions →](docs/MCP.md)

## Build and test

The web app uses **Express 5, EJS, Tailwind CSS 4 and Mongoose**. Redis and BullMQ handle queued work. Run tests in a clean shell with `MONGODB_URI` unset so Jest starts a disposable database. Stop the demo before browser tests use port 3087.

| Command | Purpose |
| --- | --- |
| `npm run build` | Build styles, the page editor and Photo QR, then check runtime JavaScript syntax. |
| `npm run test:bio` | Check draft and published Smart Bio journeys. |
| `npm run test:mcp` | Check agent authorization, permissions and approvals. |
| `npm test -- --runInBand` | Run the Jest suites sequentially. |
| `npx playwright install chromium` | Install the browser for local end-to-end tests. |
| `npm run test:bio:e2e -- tests/e2e/dm-automation.spec.js` | Exercise the simulator and guided Instagram editor. |

[Architecture](ARCHITECTURE.md) · [Route inventory](docs/ROUTE_INVENTORY.md) · [Testing guide](docs/TESTING.md) · [Performance](docs/PERFORMANCE_ENGINEERING.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Agent guide](AGENTS.md)

## Contribute

A good first contribution is to try one template on a small screen, check an editor with a keyboard or improve a setup step that slowed you down.

1. [Find an open issue](https://github.com/aashutoshkumarbhardwaj/CreatorOs/issues) and comment before starting. Discuss large changes first.
2. Fork the repository, create a focused branch and add a test for the behavior you change.
3. Open a pull request with the problem, your solution and the checks you ran. Include desktop and mobile screenshots for visual changes. Use example data and remove credentials.

[Contribution guide](CONTRIBUTING.md) · [Report a bug](https://github.com/aashutoshkumarbhardwaj/CreatorOs/issues/new?template=bug_report.md) · [Suggest a feature](https://github.com/aashutoshkumarbhardwaj/CreatorOs/issues/new?template=feature_request.md) · [Ask a question](https://github.com/aashutoshkumarbhardwaj/CreatorOs/issues/new?template=question.md)

**Security reports** belong in the repository’s private reporting channel. Follow the [security policy](SECURITY.md) and keep sensitive details out of public issues.

### Contributors

Thanks to our GSSoC 2026 contributors and everyone who has improved CreatorOS through code, testing, design and documentation.

<a href="https://github.com/aashutoshkumarbhardwaj/CreatorOs/graphs/contributors"><img alt="A selection of CreatorOS contributors. Open the full contributor list on GitHub." src="https://contrib.rocks/image?repo=aashutoshkumarbhardwaj/CreatorOs&amp;max=32&amp;columns=8" width="530"></a>

[View all contributors](https://github.com/aashutoshkumarbhardwaj/CreatorOs/graphs/contributors) · [Recent pull requests](https://github.com/aashutoshkumarbhardwaj/CreatorOs/pulls)

### Star history

[![Cumulative GitHub stars by month based on the public stargazer list](docs/readme/stars.svg)](https://github.com/aashutoshkumarbhardwaj/CreatorOs/stargazers)

This snapshot groups current stargazers by the month they starred the project. It excludes removed stars. [Live stargazers](https://github.com/aashutoshkumarbhardwaj/CreatorOs/stargazers) · [Refresh the chart](docs/readme/stars.cjs)

## License

The [package metadata](package.json) lists ISC. Earlier documentation listed MIT. This checkout has no standalone license file. Please confirm the intended terms with the maintainers before redistributing.

[Back to top ↑](#creatoros)
