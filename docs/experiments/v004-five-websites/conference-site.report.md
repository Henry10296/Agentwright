# AgentWright Trace Report

## Run Summary

- Run: run_v004_website_conference_site
- Schema: 0.0.4
- Agent: agentwright-website-demo-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

## Artifacts

- index.html (html, model) at docs/experiments/v004-five-websites/artifacts/conference-site/index.html; sha256=24f940dbf8ac01aa5407079952387d966536f2a4e92697e5d00eac84e637a2f4; size=8047

## Validation Results

- html.syntax on artifact:artifact_conference-site -> passed; evidence=evidence_validation_conference-site_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_script on artifact:artifact_conference-site -> passed; evidence=evidence_validation_conference-site_script; HTML contains a script element.
- website.semantic_sections on artifact:artifact_conference-site -> passed; evidence=evidence_validation_conference-site_sections; Agent Systems Forum contains the required title, CTA, and 4 sections.

## Evidence Bundles

- Website brief inspected (manual_note): Agent Systems Forum brief inspected for engineers attending an AI systems conference.
- html.syntax (validation_result); targets=validation:validation_conference-site_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_script (validation_result); targets=validation:validation_conference-site_script: HTML contains a script element.
- website.semantic_sections (validation_result); targets=validation:validation_conference-site_sections: Agent Systems Forum contains the required title, CTA, and 4 sections.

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

- website_contract_conference_site (0.0.4) -> satisfied; intent=Create a website for Agent Systems Forum.; checkpoints=3; gates=1; violations=0

## Checkpoints

- inspect_website_brief [inspect] -> satisfied; evidence=evidence_conference-site_brief; targetEvents=event_4_3; requires=understand audience, sections, and CTA
- build_site_artifact [act] -> satisfied; evidence=evidence_validation_conference-site_syntax, evidence_validation_conference-site_script, evidence_validation_conference-site_sections; targetEvents=event_4_5, event_4_9, event_4_13, event_4_17; requires=write a static HTML artifact
- verify_site_quality [verify] -> satisfied; evidence=evidence_validation_conference-site_sections; targetEvents=event_4_17; requires=validate syntax, script, and required sections

## Gates

- pre_commit_contract_gate before=commit -> passed; violations=none; targetEvents=event_4_18, event_4_19; website artifact passed syntax, script, and section validations

## Contract Violations

- None

## Final Decision

- final_answer:decision_conference-site -> proposed

## Open Blockers

- None

