# Official rules excerpt — #BuildHybridAI 2026
Source: https://firebasehybridaihackathon.devpost.com/rules — read in the user's real Chrome on 2026-11-25 (automated fetch returned HTTP 403). Quoted sentences are verbatim from that read. Re-check before submitting for amendments.

## Dates
- "The Contest begins at 1:30 P.M. Pacific Time (PT) Zone in the United States on Nov 11, 2026 and ends at 2:00 P.M. PT on Nov 30, 2026". (= 23:00 WAT, 30 Nov.)
- Judging: Dec 10–16, 2026; winners on or around Dec 21, 2026.

## On-device model required for the Web entry
- "Web (Chrome): Integrating with Gemini Nano 4 via Firebase AI Logic; The build must support Web applications or Chrome extensions"
- "All required tools, including Firebase AI Logic and Gemini Nano 4, can be used at no cost through the free tier."
- Not stated: how to verify the "4"; whether cloud-only Web entries pass Stage One. See discrepancy in evidence/01-hardware-feasibility.md.

## How hybrid use is judged
- Stage One (pass/fail): "the Submission includes all Submission requirements, reasonably addresses a Challenge, and reasonably applies the requirements."
- Stage Two, equal weight, 1–5 each: "Technological Implementation: How well is the project built, and how effectively does it use Firebase AI Logic hybrid inference as part of the solution?" · "Design: Does the project deliver a complete, coherent product experience, not just a technical proof of concept?" · "Potential Impact: ..." · "Quality of the Idea: Is this a creative, non-obvious use of Firebase AI Logic..."

## App Check
- "* Firebase AI Logic requires App Check; debug tokens are accepted in submissions."
- "Build a Gen AI application using Firebase AI Logic along with supported firebase products such as: AppCheck, RemoteConfig, Firestore and Authentication."

## Repository and licence
- "Provide a URL to your code repository for judging and testing on either GitHub or GitLab. The repository must contain all necessary source code, assets, and instructions required for the project to be functional, detail the value proposition, and must demonstrate the use of Firebase AI Logic at runtime in your code — imported and actually called..."
- "Must have an open source license." / "The repository must be public and open source by including an open source license file. This license should be detectable and visible at the top of the repository page (in the About section). Although Apache is preferred, any open source license can be used."

## Video
- "It should not be longer than 3 minutes. If it is longer than 3 minutes, only the first 3 minutes may be evaluated."
- "...uploaded to and made publicly visible on YouTube and a link to the video must be provided on the Submission form..."
- "It must be in English or include English subtitles." "Should include footage that shows the Project functioning on the platform(s) for which it was built."

## Working test link
- "Access should be provided to an Entrant's working Project for judging and testing by providing a link to a website, functioning demo, or a test build." Hosted project "highly encouraged" (not required). Free of charge and unrestricted until judging ends.

## Keys / PII
- "Entrants must not include production API keys, live Google Cloud project secrets, confidential commercial data, or personally identifiable information (PII) within their repository, submission form, or testing instructions."

## Other requirements to remember
Disclose pre-existing work and "a summary of what you built during the submission period"; text description must cover how Firebase AI Logic is used, features, value proposition; English materials; eligibility excludes residents of Brazil, Quebec, Crimea, Russia, Italy, Syria, Sudan, Belarus, Cuba, Iran, North Korea; sprint quota form final request deadline Nov 25 10am PT.

## Conflicts with the working prompt
None found that change the plan. Notes: (1) rules require "Gemini Nano 4" while Chrome's manifest shows v3Nano; (2) rules accept debug tokens in submissions, but our policy (no debug token in NEXT_PUBLIC_*/bundle/repo) is stricter and stays.
