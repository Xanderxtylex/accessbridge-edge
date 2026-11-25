# Review contract

Principle: evidence determines readiness; confidence does not. Implemented is not tested; tested locally is not verified in production.

## Evidence levels
- E0: none.
- E1: code inspected only.
- E2: fresh automated tests plus local execution.
- E3: integration or deployed execution, failure testing and review.

Feature status in the ledger (Planned, Implemented, Locally Tested, Integration Tested, Deployment Verified) must cite the evidence file or command output.

## Critical gates (all must pass for release)
- Core workflow genuinely operational.
- Mandatory competition requirements met, including a demonstrated on-device inference result for the Web entry.
- No unresolved critical security defect.
- Required external integrations work.
- No fabricated claims about features or user results.
- Deployment and demo accessible.
- Trust-critical logic verified by deterministic tests.
- Submission assets and permissions complete.

A high score never overrides a failed gate.

## Severity
- P0: release blocker (failed mandatory requirement, security-critical defect, inoperable core workflow, unsupported consequential claim).
- P1: major defect on an essential journey.
- P2: improvement.

All P0 resolved before release; P1 resolved if it affects essential journeys or acceptance criteria, otherwise documented.

## Per-milestone review (concise)
Gates plus P0/P1/P2 only, no score.

## Release assessment (before deployment or submission)
Weighted internal score, with categories: Functional correctness 20, AI reliability/domain correctness 15, UX and accessibility 15, Security and privacy 10, Architecture and maintainability 10, Testing and reproducibility 10, Integration and deployment 10, Competition readiness 10. Each is rated 0-4 by evidence strength. These are internal weights, not any hackathon's judging weights. Internal target 95/100. Print NOT ASSESSABLE when the critical evidence is missing. Never award points for tests assumed to pass or features not inspected.

## Method
1. Developer review against actual code, tests and deployments.
2. Adversarial review that tries to disprove readiness: correctness, architecture, security including untrusted AI output, reliability under network failure and timeouts, UX for the intended blind and low-vision user, AI trust, deployment parity, competition-rule risk.
3. Reconcile every finding (resolved, shown incorrect, or recorded as open risk).
4. Verdict: PASS, CONDITIONAL PASS or NO-GO.

## Verdict format
Verdict; score or NOT ASSESSABLE; evidence summary; open P0/P1; unsupported claims; competition compliance pass/fail against the current official rules; remaining work by release risk; release decision; confidence with reason. The implementing agent may not mark its own work approved.
