# AgentWright Trace Report

## Run Summary

- Run: run_v004_website_analytics_saas
- Schema: 0.0.4
- Agent: agentwright-website-demo-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

## Artifacts

- index.html (html, model) at docs/experiments/v004-five-websites/artifacts/analytics-saas/index.html; sha256=8d832a29d400f1edd993569b23b1bc60bf078e2bbcafd77ff57f51a1495abd81; size=7770

## Validation Results

- html.syntax on artifact:artifact_analytics-saas -> passed; evidence=evidence_validation_analytics-saas_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_script on artifact:artifact_analytics-saas -> passed; evidence=evidence_validation_analytics-saas_script; HTML contains a script element.
- website.semantic_sections on artifact:artifact_analytics-saas -> passed; evidence=evidence_validation_analytics-saas_sections; SignalOps contains the required title, CTA, and 4 sections.

## Evidence Bundles

- Website brief inspected (manual_note): SignalOps brief inspected for operations teams tracking service health.
- html.syntax (validation_result); targets=validation:validation_analytics-saas_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_script (validation_result); targets=validation:validation_analytics-saas_script: HTML contains a script element.
- website.semantic_sections (validation_result); targets=validation:validation_analytics-saas_sections: SignalOps contains the required title, CTA, and 4 sections.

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

- website_contract_analytics_saas (0.0.4) -> satisfied; intent=Create a website for SignalOps.; checkpoints=3; gates=1; violations=0

## Checkpoints

- inspect_website_brief [inspect] -> satisfied; evidence=evidence_analytics-saas_brief; targetEvents=event_3_3; requires=understand audience, sections, and CTA
- build_site_artifact [act] -> satisfied; evidence=evidence_validation_analytics-saas_syntax, evidence_validation_analytics-saas_script, evidence_validation_analytics-saas_sections; targetEvents=event_3_5, event_3_9, event_3_13, event_3_17; requires=write a static HTML artifact
- verify_site_quality [verify] -> satisfied; evidence=evidence_validation_analytics-saas_sections; targetEvents=event_3_17; requires=validate syntax, script, and required sections

## Gates

- pre_commit_contract_gate before=commit -> passed; violations=none; targetEvents=event_3_18, event_3_19; website artifact passed syntax, script, and section validations

## Contract Violations

- None

## Final Decision

- final_answer:decision_analytics-saas -> proposed

## Open Blockers

- None

