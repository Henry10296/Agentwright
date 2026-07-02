# AgentWright Trace Report

## Run Summary

- Run: run_v004_website_nonprofit_campaign
- Schema: 0.0.4
- Agent: agentwright-website-demo-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

## Artifacts

- index.html (html, model) at docs/experiments/v004-five-websites/artifacts/nonprofit-campaign/index.html; sha256=8518a0fe9a8c747e122b31c195de9a6c629418b32e1a7308d53b394bdaacaf87; size=7488

## Validation Results

- html.syntax on artifact:artifact_nonprofit-campaign -> passed; evidence=evidence_validation_nonprofit-campaign_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_script on artifact:artifact_nonprofit-campaign -> passed; evidence=evidence_validation_nonprofit-campaign_script; HTML contains a script element.
- website.semantic_sections on artifact:artifact_nonprofit-campaign -> passed; evidence=evidence_validation_nonprofit-campaign_sections; Clean Water Field Lab contains the required title, CTA, and 4 sections.

## Evidence Bundles

- Website brief inspected (manual_note): Clean Water Field Lab brief inspected for donors and volunteers.
- html.syntax (validation_result); targets=validation:validation_nonprofit-campaign_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_script (validation_result); targets=validation:validation_nonprofit-campaign_script: HTML contains a script element.
- website.semantic_sections (validation_result); targets=validation:validation_nonprofit-campaign_sections: Clean Water Field Lab contains the required title, CTA, and 4 sections.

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

- website_contract_nonprofit_campaign (0.0.4) -> satisfied; intent=Create a website for Clean Water Field Lab.; checkpoints=3; gates=1; violations=0

## Checkpoints

- inspect_website_brief [inspect] -> satisfied; evidence=evidence_nonprofit-campaign_brief; targetEvents=event_5_3; requires=understand audience, sections, and CTA
- build_site_artifact [act] -> satisfied; evidence=evidence_validation_nonprofit-campaign_syntax, evidence_validation_nonprofit-campaign_script, evidence_validation_nonprofit-campaign_sections; targetEvents=event_5_5, event_5_9, event_5_13, event_5_17; requires=write a static HTML artifact
- verify_site_quality [verify] -> satisfied; evidence=evidence_validation_nonprofit-campaign_sections; targetEvents=event_5_17; requires=validate syntax, script, and required sections

## Gates

- pre_commit_contract_gate before=commit -> passed; violations=none; targetEvents=event_5_18, event_5_19; website artifact passed syntax, script, and section validations

## Contract Violations

- None

## Final Decision

- final_answer:decision_nonprofit-campaign -> proposed

## Open Blockers

- None

