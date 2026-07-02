# AgentWright Trace Report

## Run Summary

- Run: run_v004_website_studio_portfolio
- Schema: 0.0.4
- Agent: agentwright-website-demo-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

## Artifacts

- index.html (html, model) at docs/experiments/v004-five-websites/artifacts/studio-portfolio/index.html; sha256=d4b05d00e0aea819ae486927f2ceca7b2ce3324d36b30233fa4a4d9d14a2614d; size=7594

## Validation Results

- html.syntax on artifact:artifact_studio-portfolio -> passed; evidence=evidence_validation_studio-portfolio_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_script on artifact:artifact_studio-portfolio -> passed; evidence=evidence_validation_studio-portfolio_script; HTML contains a script element.
- website.semantic_sections on artifact:artifact_studio-portfolio -> passed; evidence=evidence_validation_studio-portfolio_sections; Northline Studio contains the required title, CTA, and 4 sections.

## Evidence Bundles

- Website brief inspected (manual_note): Northline Studio brief inspected for independent design studio clients.
- html.syntax (validation_result); targets=validation:validation_studio-portfolio_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_script (validation_result); targets=validation:validation_studio-portfolio_script: HTML contains a script element.
- website.semantic_sections (validation_result); targets=validation:validation_studio-portfolio_sections: Northline Studio contains the required title, CTA, and 4 sections.

## Feedback Lifecycle

- None

## Regression Tests

- None

## Intent Alignment

### Intents

- None

### Constraints

- None

### Success Criteria

- None

### Plans

- None

## Trajectory Quality

- None

### Step Quality

- None

## Trajectory Findings

- None

## Contract

- website_contract_studio_portfolio (0.0.4) -> satisfied; intent=Create a website for Northline Studio.; checkpoints=3; gates=1; violations=0

## Checkpoints

- inspect_website_brief [inspect] -> satisfied; evidence=evidence_studio-portfolio_brief; targetEvents=event_1_3; requires=understand audience, sections, and CTA
- build_site_artifact [act] -> satisfied; evidence=evidence_validation_studio-portfolio_syntax, evidence_validation_studio-portfolio_script, evidence_validation_studio-portfolio_sections; targetEvents=event_1_5, event_1_9, event_1_13, event_1_17; requires=write a static HTML artifact
- verify_site_quality [verify] -> satisfied; evidence=evidence_validation_studio-portfolio_sections; targetEvents=event_1_17; requires=validate syntax, script, and required sections

## Gates

- pre_commit_contract_gate before=commit -> passed; violations=none; targetEvents=event_1_18, event_1_19; website artifact passed syntax, script, and section validations

## Contract Violations

- None

## Final Decision

- final_answer:decision_studio-portfolio -> proposed

## Open Blockers

- None

