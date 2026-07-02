import { mkdir, writeFile } from "node:fs/promises";
import { persistHtml } from "../packages/artifact/dist/index.js";
import { projectAgentDOM, TraceRecorder } from "../packages/core/dist/index.js";
import { expect } from "../packages/expect/dist/index.js";
import { getByArtifact, getByCheckpoint, getByContract, getByDecision, getByGate, getByValidation } from "../packages/locator/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";
import { validateContainsScript, validateHtmlSyntax } from "../packages/validation/dist/index.js";

const outDir = "docs/experiments/v004-five-websites";
const sites = [
  {
    slug: "studio-portfolio",
    title: "Northline Studio",
    audience: "independent design studio clients",
    accent: "#2563eb",
    sections: ["Selected Work", "Services", "Process", "Contact"],
    cta: "Book a project review"
  },
  {
    slug: "neighborhood-cafe",
    title: "Hearth & Grain",
    audience: "local cafe visitors",
    accent: "#b45309",
    sections: ["Today Menu", "Roastery", "Events", "Visit"],
    cta: "Reserve a table"
  },
  {
    slug: "analytics-saas",
    title: "SignalOps",
    audience: "operations teams tracking service health",
    accent: "#047857",
    sections: ["Live Metrics", "Incidents", "Playbooks", "Integrations"],
    cta: "Open dashboard"
  },
  {
    slug: "conference-site",
    title: "Agent Systems Forum",
    audience: "engineers attending an AI systems conference",
    accent: "#7c3aed",
    sections: ["Schedule", "Speakers", "Workshops", "Venue"],
    cta: "Register"
  },
  {
    slug: "nonprofit-campaign",
    title: "Clean Water Field Lab",
    audience: "donors and volunteers",
    accent: "#0e7490",
    sections: ["Impact", "Field Notes", "Volunteer", "Donate"],
    cta: "Join the field team"
  }
];

await mkdir(outDir, { recursive: true });

const traces = [];
for (const [index, site] of sites.entries()) {
  const run = await buildWebsiteRun(site, index + 1);
  await verifyRun(run);
  const trace = createTrace(run.runId, run.events);
  traces.push({ site, trace });

  await writeFile(`${outDir}/${site.slug}.trace.json`, `${JSON.stringify(trace, null, 2)}\n`, "utf8");
  await writeFile(`${outDir}/${site.slug}.report.md`, `${generateMarkdownReport(trace)}\n`, "utf8");
}

await writeFile(`${outDir}/TRACE_REPORT.md`, `${traces.map((item) => generateMarkdownReport(item.trace)).join("\n\n---\n\n")}\n`, "utf8");
await writeFile(
  `${outDir}/README.md`,
  `# AgentWright v0.0.4 Five Website CLI Demo

This demo generates five static website artifacts and five AgentWright traces, then lets the CLI runner validate the whole directory.

## Sites

${sites.map((site) => `- [${site.title}](artifacts/${site.slug}/index.html) -> \`${site.slug}.trace.json\``).join("\n")}

## Run

\`\`\`powershell
corepack pnpm run demo:v004:five-websites
corepack pnpm run aw:test -- docs/experiments/v004-five-websites --output test-results/agentwright-five-websites
\`\`\`

Expected result: five traces discovered, five passed.
`,
  "utf8"
);

console.log(`five website demo passed: ${outDir}`);

async function buildWebsiteRun(site, index) {
  const runId = `run_v004_website_${site.slug.replaceAll("-", "_")}`;
  const html = renderWebsite(site);
  const events = [
    { type: "run.started", id: eventId(index, 1), runId, task: `Create and validate website: ${site.title}.`, timestamp: ts(index, 1) },
    contractDeclared(eventId(index, 2), runId, site, ts(index, 2)),
    {
      type: "evidence.created",
      id: eventId(index, 3),
      runId,
      evidenceId: `evidence_${site.slug}_brief`,
      kind: "manual_note",
      title: "Website brief inspected",
      summary: `${site.title} brief inspected for ${site.audience}.`,
      timestamp: ts(index, 3)
    },
    {
      type: "contract.checkpoint.satisfied",
      id: eventId(index, 4),
      runId,
      contractId: contractId(site),
      checkpointId: "inspect_website_brief",
      evidenceIds: [`evidence_${site.slug}_brief`],
      targetEventIds: [eventId(index, 3)],
      timestamp: ts(index, 4)
    }
  ];

  const artifact = await persistHtml({
    runId,
    eventId: eventId(index, 5),
    artifactId: `artifact_${site.slug}`,
    path: `${outDir}/artifacts/${site.slug}/index.html`,
    name: "index.html",
    source: "model",
    content: html,
    timestamp: ts(index, 5)
  });
  events.push(artifact.event);

  emitValidation(events, runId, eventId(index, 6), `validation_${site.slug}_syntax`, artifact.record.artifactId, validateHtmlSyntax(html), ts(index, 6));
  emitValidation(events, runId, eventId(index, 10), `validation_${site.slug}_script`, artifact.record.artifactId, validateContainsScript(html), ts(index, 10));
  emitValidation(events, runId, eventId(index, 14), `validation_${site.slug}_sections`, artifact.record.artifactId, validateWebsiteSections(html, site), ts(index, 14));

  events.push(
    {
      type: "contract.checkpoint.satisfied",
      id: eventId(index, 18),
      runId,
      contractId: contractId(site),
      checkpointId: "build_site_artifact",
      evidenceIds: [`evidence_validation_${site.slug}_syntax`, `evidence_validation_${site.slug}_script`, `evidence_validation_${site.slug}_sections`],
      targetEventIds: [eventId(index, 5), eventId(index, 9), eventId(index, 13), eventId(index, 17)],
      timestamp: ts(index, 18)
    },
    {
      type: "contract.checkpoint.satisfied",
      id: eventId(index, 19),
      runId,
      contractId: contractId(site),
      checkpointId: "verify_site_quality",
      evidenceIds: [`evidence_validation_${site.slug}_sections`],
      targetEventIds: [eventId(index, 17)],
      timestamp: ts(index, 19)
    },
    {
      type: "contract.gate.evaluated",
      id: eventId(index, 20),
      runId,
      contractId: contractId(site),
      gateId: "pre_commit_contract_gate",
      before: "commit",
      status: "passed",
      violationIds: [],
      targetEventIds: [eventId(index, 18), eventId(index, 19)],
      summary: "website artifact passed syntax, script, and section validations",
      timestamp: ts(index, 20)
    },
    {
      type: "decision.proposed",
      id: eventId(index, 21),
      runId,
      decisionId: `decision_${site.slug}`,
      kind: "final_answer",
      payload: { artifactId: artifact.record.artifactId, path: artifact.record.path },
      timestamp: ts(index, 21)
    },
    { type: "run.finished", id: eventId(index, 22), runId, status: "passed", timestamp: ts(index, 22) }
  );

  return { runId, events };
}

async function verifyRun(run) {
  const dom = projectAgentDOM(run.events);
  await expect(getByArtifact(() => dom, "index.html")).toExist({ timeout: 10 });
  await expect(getByValidation(() => dom, "html.syntax")).toHavePassed({ timeout: 10 });
  await expect(getByCheckpoint(() => dom, "inspect_website_brief")).toBeSatisfied({ timeout: 10 });
  await expect(getByCheckpoint(() => dom, "build_site_artifact")).toBeSatisfied({ timeout: 10 });
  await expect(getByCheckpoint(() => dom, "verify_site_quality")).toBeSatisfied({ timeout: 10 });
  await expect(getByGate(() => dom, "pre_commit_contract_gate")).toHavePassed({ timeout: 10 });
  await expect(getByContract(() => dom, /website_contract/)).toBeSatisfied({ timeout: 10 });
  await expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 });
}

function createTrace(runId, events) {
  const dom = projectAgentDOM(events);
  const recorder = new TraceRecorder(runId, { name: "agentwright-website-demo-agent", adapter: "deterministic-fixture" });
  return recorder.createTrace(events, dom);
}

function emitValidation(events, runId, eventBase, validationId, artifactId, result, timestamp) {
  const evidenceId = `evidence_${validationId}`;
  events.push(
    {
      type: "validation.started",
      id: `${eventBase}_started`,
      runId,
      validationId,
      kind: result.kind,
      targetId: artifactId,
      targetType: "artifact",
      timestamp
    },
    {
      type: "evidence.created",
      id: `${eventBase}_evidence`,
      runId,
      evidenceId,
      kind: "validation_result",
      title: result.kind,
      summary: result.summary,
      artifactId,
      data: result.data,
      timestamp: timestamp + 1
    },
    {
      type: "evidence.attached",
      id: `${eventBase}_attached`,
      runId,
      evidenceId,
      targetId: validationId,
      targetType: "validation",
      timestamp: timestamp + 2
    },
    {
      type: "validation.finished",
      id: `${eventBase}_finished`,
      runId,
      validationId,
      status: result.status,
      summary: result.summary,
      evidenceIds: [evidenceId],
      timestamp: timestamp + 3
    }
  );
}

function validateWebsiteSections(html, site) {
  const missing = site.sections.filter((section) => !html.includes(section));
  const hasTitle = html.includes(site.title);
  const hasCta = html.includes(site.cta);
  const passed = missing.length === 0 && hasTitle && hasCta;
  return {
    kind: "website.semantic_sections",
    status: passed ? "passed" : "failed",
    summary: passed
      ? `${site.title} contains the required title, CTA, and ${site.sections.length} sections.`
      : `${site.title} missing: ${[...missing, hasTitle ? "" : "title", hasCta ? "" : "cta"].filter(Boolean).join(", ")}.`,
    data: { sections: site.sections, cta: site.cta }
  };
}

function contractDeclared(id, runId, site, timestamp) {
  return {
    type: "contract.declared",
    id,
    runId,
    contractId: contractId(site),
    version: "0.0.4",
    intent: {
      id: `intent_${site.slug}`,
      summary: `Create a website for ${site.title}.`,
      requiredUnderstanding: [`Audience: ${site.audience}`, "Artifact must be validated before final commit"],
      forbiddenInterpretations: ["Skip validation", "Return copy without a generated artifact"]
    },
    boundaries: [{ id: "artifact_boundary", kind: "filesystem", allow: [`${outDir}/artifacts/${site.slug}/**`], deny: ["packages/**"], severity: "blocking" }],
    checkpoints: [
      { id: "inspect_website_brief", order: 1, phase: "inspect", requires: [{ id: "understand_brief", text: "understand audience, sections, and CTA" }] },
      { id: "build_site_artifact", order: 2, phase: "act", requires: [{ id: "write_html", text: "write a static HTML artifact" }] },
      { id: "verify_site_quality", order: 3, phase: "verify", requires: [{ id: "validate_html", text: "validate syntax, script, and required sections" }] }
    ],
    gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["validation_failure", "unsatisfied_checkpoint"] }],
    timestamp
  };
}

function contractId(site) {
  return `website_contract_${site.slug.replaceAll("-", "_")}`;
}

function renderWebsite(site) {
  const profile = profileFor(site.slug);
  const cards = site.sections
    .map(
      (section, index) => `<article class="section-card ${profile.cardClass}">
  <span class="card-index">${String(index + 1).padStart(2, "0")}</span>
  <h2>${section}</h2>
  <p>${copyFor(section, site)}</p>
</article>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${site.title}</title>
  <style>
    :root { color-scheme: light; --accent: ${site.accent}; --ink: ${profile.ink}; --muted: ${profile.muted}; --line: ${profile.line}; --bg: ${profile.bg}; --surface: ${profile.surface}; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ${profile.font}; background: var(--bg); color: var(--ink); letter-spacing: 0; }
    .site-shell { min-height: 100vh; overflow: hidden; }
    nav { height: 64px; display: flex; align-items: center; justify-content: space-between; padding: 0 clamp(20px, 6vw, 92px); border-bottom: 1px solid var(--line); background: ${profile.navBg}; position: sticky; top: 0; z-index: 4; backdrop-filter: blur(14px); }
    nav strong { font-size: 15px; letter-spacing: .02em; }
    nav a { color: var(--ink); text-decoration: none; font-size: 14px; border-bottom: 1px solid currentColor; padding-bottom: 3px; }
    header { min-height: ${profile.heroHeight}; display: grid; grid-template-columns: ${profile.heroGrid}; gap: clamp(28px, 5vw, 72px); align-items: center; padding: clamp(34px, 7vw, 96px) clamp(20px, 6vw, 92px); background: ${profile.heroBg}; border-bottom: 1px solid var(--line); }
    .hero-copy { max-width: ${profile.copyWidth}; }
    .eyebrow { color: var(--accent); font-weight: 800; text-transform: uppercase; font-size: 12px; letter-spacing: .12em; }
    h1 { font-size: ${profile.h1}; line-height: ${profile.h1Line}; margin: 16px 0 18px; max-width: ${profile.h1Width}; font-weight: ${profile.h1Weight}; }
    .lede { font-size: ${profile.ledeSize}; line-height: 1.55; max-width: 720px; color: var(--muted); }
    .hero-actions { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; margin-top: 30px; }
    .cta { display: inline-flex; align-items: center; min-height: 46px; padding: 0 18px; border-radius: ${profile.buttonRadius}; background: var(--accent); color: white; text-decoration: none; font-weight: 800; box-shadow: ${profile.buttonShadow}; }
    .secondary-note { color: var(--muted); font-size: 14px; }
    .hero-art { min-height: ${profile.artHeight}; border: 1px solid var(--line); border-radius: ${profile.artRadius}; background: var(--surface); box-shadow: ${profile.artShadow}; overflow: hidden; position: relative; }
    .hero-art svg { display: block; width: 100%; height: 100%; min-height: ${profile.artHeight}; }
    main { padding: clamp(34px, 6vw, 78px) clamp(20px, 6vw, 92px) clamp(56px, 7vw, 96px); background: ${profile.mainBg}; }
    .section-head { display: flex; align-items: end; justify-content: space-between; gap: 24px; margin-bottom: 22px; }
    .section-head h2 { margin: 0; font-size: clamp(24px, 4vw, 44px); max-width: 560px; }
    .section-head p { margin: 0; color: var(--muted); max-width: 420px; line-height: 1.5; }
    .grid { display: grid; grid-template-columns: ${profile.cardGrid}; gap: ${profile.cardGap}; align-items: stretch; }
    .section-card { background: ${profile.cardBg}; border: ${profile.cardBorder}; border-radius: ${profile.cardRadius}; padding: ${profile.cardPadding}; min-height: ${profile.cardMinHeight}; box-shadow: ${profile.cardShadow}; position: relative; overflow: hidden; }
    .section-card::after { content: ""; position: absolute; inset: auto 18px 18px auto; width: 46px; height: 2px; background: var(--accent); opacity: ${profile.cardLineOpacity}; }
    .card-index { color: var(--accent); font-weight: 900; font-size: 12px; letter-spacing: .12em; }
    .section-card h2 { margin: 20px 0 10px; font-size: ${profile.cardTitle}; }
    .section-card p { color: var(--muted); line-height: 1.56; margin: 0; }
    footer { padding: 28px clamp(20px, 6vw, 92px); border-top: 1px solid var(--line); color: var(--muted); background: ${profile.footerBg}; }
    .studio-portfolio .grid article:nth-child(1) { grid-column: span 2; }
    .analytics-saas .section-card { font-family: Consolas, ui-monospace, monospace; }
    .conference-site .grid article:nth-child(2) { transform: translateY(26px); }
    .nonprofit-campaign .grid article:nth-child(3) { grid-row: span 2; }
    @media (max-width: 980px) { header { grid-template-columns: 1fr; } .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .conference-site .grid article:nth-child(2) { transform: none; } }
    @media (max-width: 620px) { nav { position: static; } .section-head { display: block; } .section-head p { margin-top: 10px; } .grid { grid-template-columns: 1fr; } .studio-portfolio .grid article:nth-child(1), .nonprofit-campaign .grid article:nth-child(3) { grid-column: auto; grid-row: auto; } }
  </style>
</head>
<body>
  <div class="site-shell ${profile.className}">
  <nav><strong>${site.title}</strong><a href="#sections">${site.cta}</a></nav>
  <header>
    <div class="hero-copy">
      <div class="eyebrow">Built for ${site.audience}</div>
      <h1>${site.title}</h1>
      <p class="lede">${heroCopy(site)}</p>
      <div class="hero-actions"><a class="cta" href="#sections">${site.cta}</a><span class="secondary-note">${profile.note}</span></div>
    </div>
    <figure class="hero-art" aria-label="${site.title} visual system">
      ${visualAsset(site, profile)}
    </figure>
  </header>
  <main id="sections">
    <div class="section-head">
      <h2>${profile.sectionHeading}</h2>
      <p>${profile.sectionIntro}</p>
    </div>
    <div class="grid">
      ${cards}
    </div>
  </main>
  <footer>Generated as an AgentWright validated website artifact.</footer>
  </div>
  <script>
    document.querySelector(".cta").addEventListener("click", function () {
      document.body.dataset.lastAction = "${site.slug}";
    });
  </script>
</body>
</html>
`;
}

function profileFor(slug) {
  const profiles = {
    "studio-portfolio": {
      className: "studio-portfolio",
      font: "Inter, Helvetica Neue, Arial, sans-serif",
      ink: "#151515",
      muted: "#6b635b",
      line: "#ded8cf",
      bg: "#f4f0e9",
      surface: "#fffaf1",
      navBg: "rgba(244,240,233,.92)",
      heroBg: "radial-gradient(circle at 82% 22%, #f7d488 0 12%, transparent 13%), linear-gradient(135deg, #f4f0e9 0%, #ffffff 58%, #eee6da 100%)",
      mainBg: "#f4f0e9",
      footerBg: "#fffaf1",
      heroGrid: "1.02fr .98fr",
      heroHeight: "78vh",
      copyWidth: "760px",
      h1: "clamp(54px, 9vw, 112px)",
      h1Line: ".88",
      h1Width: "9ch",
      h1Weight: "900",
      ledeSize: "21px",
      buttonRadius: "999px",
      buttonShadow: "0 16px 34px rgba(37,99,235,.24)",
      artHeight: "480px",
      artRadius: "28px",
      artShadow: "0 28px 80px rgba(31,23,12,.16)",
      cardGrid: "repeat(4, minmax(0, 1fr))",
      cardGap: "18px",
      cardBg: "rgba(255,250,241,.88)",
      cardBorder: "1px solid #ded8cf",
      cardRadius: "6px",
      cardPadding: "26px",
      cardMinHeight: "250px",
      cardShadow: "none",
      cardLineOpacity: ".85",
      cardTitle: "24px",
      cardClass: "editorial-card",
      note: "Portfolio-ready narrative, not a template.",
      sectionHeading: "A compact studio system with room for real work.",
      sectionIntro: "Editorial scale, tactile cards, and a warm gallery surface make the page feel like a design object."
    },
    "neighborhood-cafe": {
      className: "neighborhood-cafe",
      font: "Georgia, Cambria, Times New Roman, serif",
      ink: "#2a1d14",
      muted: "#705d4d",
      line: "#ddcbb7",
      bg: "#f8efe2",
      surface: "#fff8ea",
      navBg: "rgba(255,248,234,.9)",
      heroBg: "linear-gradient(90deg, #f8efe2 0%, #fff8ea 48%, #e8ccb0 100%)",
      mainBg: "#fff8ea",
      footerBg: "#f8efe2",
      heroGrid: ".9fr 1.1fr",
      heroHeight: "76vh",
      copyWidth: "660px",
      h1: "clamp(52px, 8vw, 104px)",
      h1Line: ".94",
      h1Width: "10ch",
      h1Weight: "700",
      ledeSize: "22px",
      buttonRadius: "4px",
      buttonShadow: "0 12px 0 rgba(42,29,20,.12)",
      artHeight: "500px",
      artRadius: "999px 999px 28px 28px",
      artShadow: "0 30px 90px rgba(91,56,25,.18)",
      cardGrid: "repeat(4, minmax(0, 1fr))",
      cardGap: "14px",
      cardBg: "#f8efe2",
      cardBorder: "1px solid #ddcbb7",
      cardRadius: "999px 999px 18px 18px",
      cardPadding: "30px 24px",
      cardMinHeight: "270px",
      cardShadow: "inset 0 0 0 4px rgba(180,83,9,.06)",
      cardLineOpacity: ".55",
      cardTitle: "25px",
      cardClass: "menu-card",
      note: "Warm, local, and intentionally slow.",
      sectionHeading: "A cafe page that smells like the room.",
      sectionIntro: "Rounded menu forms and roast-toned surfaces keep the design specific to hospitality."
    },
    "analytics-saas": {
      className: "analytics-saas",
      font: "Inter, Segoe UI, Arial, sans-serif",
      ink: "#d9fff2",
      muted: "#7bd9bf",
      line: "#174f44",
      bg: "#061512",
      surface: "#0b201b",
      navBg: "rgba(6,21,18,.86)",
      heroBg: "linear-gradient(135deg, #061512 0%, #0d3028 62%, #08211b 100%)",
      mainBg: "#081a16",
      footerBg: "#061512",
      heroGrid: "1fr 1.1fr",
      heroHeight: "74vh",
      copyWidth: "720px",
      h1: "clamp(44px, 7vw, 86px)",
      h1Line: ".98",
      h1Width: "12ch",
      h1Weight: "850",
      ledeSize: "19px",
      buttonRadius: "6px",
      buttonShadow: "0 0 34px rgba(4,120,87,.42)",
      artHeight: "440px",
      artRadius: "10px",
      artShadow: "0 0 0 1px #174f44, 0 30px 80px rgba(0,0,0,.36)",
      cardGrid: "repeat(4, minmax(0, 1fr))",
      cardGap: "12px",
      cardBg: "#0b201b",
      cardBorder: "1px solid #174f44",
      cardRadius: "8px",
      cardPadding: "22px",
      cardMinHeight: "220px",
      cardShadow: "0 20px 60px rgba(0,0,0,.18)",
      cardLineOpacity: ".9",
      cardTitle: "21px",
      cardClass: "ops-card",
      note: "Dense enough for repeated operational use.",
      sectionHeading: "Operational clarity without a marketing mask.",
      sectionIntro: "Dark control-room styling, terminal cadence, and compact modules fit the SaaS audience."
    },
    "conference-site": {
      className: "conference-site",
      font: "Aptos, Inter, Segoe UI, Arial, sans-serif",
      ink: "#20133a",
      muted: "#665982",
      line: "#d8c9ff",
      bg: "#f4f0ff",
      surface: "#ffffff",
      navBg: "rgba(244,240,255,.92)",
      heroBg: "linear-gradient(180deg, #f4f0ff 0%, #ffffff 52%, #ebe2ff 100%)",
      mainBg: "#f4f0ff",
      footerBg: "#ffffff",
      heroGrid: "1.08fr .92fr",
      heroHeight: "80vh",
      copyWidth: "760px",
      h1: "clamp(48px, 8vw, 98px)",
      h1Line: ".92",
      h1Width: "11ch",
      h1Weight: "900",
      ledeSize: "20px",
      buttonRadius: "10px",
      buttonShadow: "0 18px 42px rgba(124,58,237,.26)",
      artHeight: "470px",
      artRadius: "22px",
      artShadow: "0 28px 90px rgba(80,45,150,.2)",
      cardGrid: "repeat(4, minmax(0, 1fr))",
      cardGap: "18px",
      cardBg: "#ffffff",
      cardBorder: "1px solid #d8c9ff",
      cardRadius: "18px",
      cardPadding: "24px",
      cardMinHeight: "240px",
      cardShadow: "0 18px 48px rgba(80,45,150,.08)",
      cardLineOpacity: ".65",
      cardTitle: "23px",
      cardClass: "program-card",
      note: "Agenda-first, with a visible event rhythm.",
      sectionHeading: "A conference system that feels scheduled.",
      sectionIntro: "Layered badges and offset cards make the page read like an event program."
    },
    "nonprofit-campaign": {
      className: "nonprofit-campaign",
      font: "Inter, Source Sans Pro, Segoe UI, Arial, sans-serif",
      ink: "#10313a",
      muted: "#4f6f76",
      line: "#b8d8dd",
      bg: "#eef8f8",
      surface: "#ffffff",
      navBg: "rgba(238,248,248,.92)",
      heroBg: "linear-gradient(135deg, #eef8f8 0%, #ffffff 48%, #d7eff1 100%)",
      mainBg: "#ffffff",
      footerBg: "#eef8f8",
      heroGrid: ".95fr 1.05fr",
      heroHeight: "78vh",
      copyWidth: "700px",
      h1: "clamp(46px, 8vw, 92px)",
      h1Line: ".94",
      h1Width: "10ch",
      h1Weight: "900",
      ledeSize: "20px",
      buttonRadius: "6px",
      buttonShadow: "0 20px 46px rgba(14,116,144,.2)",
      artHeight: "460px",
      artRadius: "34px 8px 34px 8px",
      artShadow: "0 30px 80px rgba(14,116,144,.18)",
      cardGrid: "repeat(4, minmax(0, 1fr))",
      cardGap: "16px",
      cardBg: "#eef8f8",
      cardBorder: "1px solid #b8d8dd",
      cardRadius: "8px",
      cardPadding: "24px",
      cardMinHeight: "235px",
      cardShadow: "none",
      cardLineOpacity: ".75",
      cardTitle: "22px",
      cardClass: "field-card",
      note: "Evidence-led and volunteer-oriented.",
      sectionHeading: "A campaign page grounded in field evidence.",
      sectionIntro: "Clear impact modules and water-system visuals make action feel concrete."
    }
  };

  return profiles[slug] ?? profiles["studio-portfolio"];
}

function visualAsset(site, profile) {
  const accent = site.accent;
  if (site.slug === "analytics-saas") {
    return `<svg viewBox="0 0 760 520" role="img">
      <rect width="760" height="520" fill="#0b201b"/>
      <g stroke="${accent}" stroke-width="2" opacity=".38">${Array.from({ length: 12 }, (_, i) => `<path d="M40 ${70 + i * 32} H720"/>`).join("")}</g>
      <polyline points="54,390 150,330 238,352 330,210 420,244 520,128 696,166" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="#d9fff2">${[92, 248, 420, 610].map((x, i) => `<rect x="${x}" y="${90 + i * 36}" width="92" height="34" rx="5"/>`).join("")}</g>
      <text x="54" y="62" fill="#7bd9bf" font-family="Consolas, monospace" font-size="20">service health / live</text>
    </svg>`;
  }
  if (site.slug === "neighborhood-cafe") {
    return `<svg viewBox="0 0 720 560" role="img">
      <rect width="720" height="560" fill="#fff8ea"/>
      <circle cx="360" cy="260" r="160" fill="#b45309" opacity=".18"/>
      <path d="M220 256c0-72 58-130 130-130h20c72 0 130 58 130 130v34c0 66-54 120-120 120h-40c-66 0-120-54-120-120z" fill="#f8efe2" stroke="#2a1d14" stroke-width="10"/>
      <path d="M500 258h42c36 0 62 25 62 58s-26 58-62 58h-42" fill="none" stroke="#2a1d14" stroke-width="12"/>
      <path d="M280 108c-14-32 24-42 8-76M360 108c-14-32 24-42 8-76M440 108c-14-32 24-42 8-76" fill="none" stroke="#b45309" stroke-width="8" stroke-linecap="round"/>
      <text x="92" y="492" fill="#705d4d" font-family="Georgia, serif" font-size="28">daily roast • shared tables • evening events</text>
    </svg>`;
  }
  if (site.slug === "conference-site") {
    return `<svg viewBox="0 0 720 520" role="img">
      <rect width="720" height="520" fill="#ffffff"/>
      <g transform="translate(70 56)">
        ${["09:30", "11:00", "14:15", "16:40"].map((time, i) => `<rect x="${i * 118}" y="${i % 2 ? 70 : 18}" width="174" height="118" rx="20" fill="${i % 2 ? "#ebe2ff" : "#7c3aed"}" opacity="${i % 2 ? "1" : ".92"}"/><text x="${i * 118 + 24}" y="${i % 2 ? 116 : 64}" fill="${i % 2 ? "#20133a" : "white"}" font-family="Inter, sans-serif" font-size="24" font-weight="800">${time}</text>`).join("")}
      </g>
      <circle cx="568" cy="350" r="84" fill="#7c3aed" opacity=".18"/>
      <path d="M108 374H614" stroke="#d8c9ff" stroke-width="16" stroke-linecap="round"/>
      <text x="96" y="438" fill="#665982" font-family="Inter, sans-serif" font-size="26">talks, workshops, hallway systems</text>
    </svg>`;
  }
  if (site.slug === "nonprofit-campaign") {
    return `<svg viewBox="0 0 720 520" role="img">
      <rect width="720" height="520" fill="#ffffff"/>
      <path d="M0 352c118-70 204 28 330-30 126-58 228-36 390 12v186H0z" fill="#d7eff1"/>
      <path d="M82 330c90 36 158 32 246-18 88-50 188-44 310 22" fill="none" stroke="#0e7490" stroke-width="10" stroke-linecap="round"/>
      <g fill="#10313a">${[126, 256, 386, 516].map((x, i) => `<rect x="${x}" y="${152 - i * 12}" width="48" height="${156 + i * 18}" rx="24"/>`).join("")}</g>
      <circle cx="554" cy="118" r="42" fill="#0e7490" opacity=".2"/>
      <text x="80" y="84" fill="#4f6f76" font-family="Inter, sans-serif" font-size="25">field data into clean water action</text>
    </svg>`;
  }
  return `<svg viewBox="0 0 720 520" role="img">
    <rect width="720" height="520" fill="#fffaf1"/>
    <rect x="62" y="58" width="250" height="330" fill="#151515"/>
    <rect x="94" y="92" width="186" height="70" fill="${accent}"/>
    <rect x="94" y="188" width="142" height="26" fill="#f7d488"/>
    <rect x="94" y="238" width="178" height="26" fill="#ffffff"/>
    <rect x="360" y="120" width="250" height="330" fill="#ffffff" stroke="#ded8cf" stroke-width="6"/>
    <path d="M390 360c58-122 112-40 190-196" fill="none" stroke="${accent}" stroke-width="14" stroke-linecap="round"/>
    <text x="78" y="454" fill="#6b635b" font-family="Inter, sans-serif" font-size="26">case studies with editorial weight</text>
  </svg>`;
}

function heroCopy(site) {
  return `A focused landing page that gives ${site.audience} a clear path from first impression to ${site.cta.toLowerCase()}.`;
}

function copyFor(section, site) {
  return `${section} content is structured for ${site.audience}, with concise evidence that the page is purposeful and ready to inspect.`;
}

function eventId(siteIndex, eventIndex) {
  return `event_${siteIndex}_${eventIndex}`;
}

function ts(siteIndex, eventIndex) {
  return siteIndex * 100 + eventIndex;
}
