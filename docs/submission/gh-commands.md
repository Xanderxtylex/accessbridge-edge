# GitHub commands for the owner (run these yourself; nothing here has been run)

There is no git remote yet. Run these from the repository folder in PowerShell. Replace `<YOUR-GITHUB-USER>` with your account.

```powershell
gh auth status                                   # signed in as you?
git status                                       # expect: nothing to commit, on main
npm run scan:secrets                             # expect: "no findings" (scans the build output and the full history)

# 1) Create the repository PRIVATE first and push main and the tags
gh repo create accessbridge-edge --private --source . --remote origin --push --description "Notices you can hear, and trust. On-device first hybrid AI (Firebase AI Logic) for blind and low-vision users."
git push origin --tags

# 2) Look at it on GitHub (README, LICENSE detected as Apache-2.0, no .env files), then make it public
gh repo view --web
gh api repos/<YOUR-GITHUB-USER>/accessbridge-edge/license --jq .license.spdx_id   # expect: Apache-2.0
gh repo edit <YOUR-GITHUB-USER>/accessbridge-edge --visibility public --accept-visibility-change-consequences

# 3) Optional: topics, and the live site as the homepage
gh repo edit <YOUR-GITHUB-USER>/accessbridge-edge --add-topic accessibility --add-topic firebase --add-topic gemini --add-topic chrome-ai --add-topic hybrid-ai --homepage https://accessbridge-ai-rho.vercel.app
```

**Before making it public:**
- `.env.local` is git-ignored and was never committed (checked 29 Nov: `git log --all --name-only` shows no `.env` or credential files).
- The secret scan of the working tree and all 66 commits found no secrets. The only matches are the scanner's own test patterns.
- The Firebase web API key in the client bundle is public by design (it identifies the project). App Check (reCAPTCHA Enterprise) and API-key restrictions protect it.
