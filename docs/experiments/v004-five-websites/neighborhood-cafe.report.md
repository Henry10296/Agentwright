# AgentWright Trace Report

## Run Summary

- Run: run_v004_website_neighborhood_cafe
- Schema: 0.0.4
- Agent: agentwright-website-demo-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

## Artifacts

- index.html (html, model) at docs/experiments/v004-five-websites/artifacts/neighborhood-cafe/index.html; sha256=e4e63bdd771f6af871b7cbb6315af97dd815bc0bf9fb045553dd84af37e74c1e; size=7454

## Validation Results

- html.syntax on artifact:artifact_neighborhood-cafe -> passed; evidence=evidence_validation_neighborhood-cafe_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_script on artifact:artifact_neighborhood-cafe -> passed; evidence=evidence_validation_neighborhood-cafe_script; HTML contains a script element.
- website.semantic_sections on artifact:artifact_neighborhood-cafe -> passed; evidence=evidence_validation_neighborhood-cafe_sections; Hearth & Grain contains the required title, CTA, and 4 sections.

## Evidence Bundles

- Website brief inspected (manual_note): Hearth & Grain brief inspected for local cafe visitors.
- html.syntax (validation_result); targets=validation:validation_neighborhood-cafe_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_script (validation_result); targets=validation:validation_neighborhood-cafe_script: HTML contains a script element.
- website.semantic_sections (validation_result); targets=validation:validation_neighborhood-cafe_sections: Hearth & Grain contains the required title, CTA, and 4 sections.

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

- website_contract_neighborhood_cafe (0.0.4) -> satisfied; intent=Create a website for Hearth & Grain.; checkpoints=3; gates=1; violations=0

## Checkpoints

- inspect_website_brief [inspect] -> satisfied; evidence=evidence_neighborhood-cafe_brief; targetEvents=event_2_3; requires=understand audience, sections, and CTA
- build_site_artifact [act] -> satisfied; evidence=evidence_validation_neighborhood-cafe_syntax, evidence_validation_neighborhood-cafe_script, evidence_validation_neighborhood-cafe_sections; targetEvents=event_2_5, event_2_9, event_2_13, event_2_17; requires=write a static HTML artifact
- verify_site_quality [verify] -> satisfied; evidence=evidence_validation_neighborhood-cafe_sections; targetEvents=event_2_17; requires=validate syntax, script, and required sections

## Gates

- pre_commit_contract_gate before=commit -> passed; violations=none; targetEvents=event_2_18, event_2_19; website artifact passed syntax, script, and section validations

## Contract Violations

- None

## Final Decision

- final_answer:decision_neighborhood-cafe -> proposed

## Open Blockers

- None

