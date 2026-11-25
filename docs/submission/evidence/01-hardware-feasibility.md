# Hardware / on-device feasibility — this PC
Captured: 2026-11-25T16:10:51+01:00 (commands run by the implementer; raw values below).

| Item | Observed |
|---|---|
| OS | Windows 11 Pro 10.0.26300 |
| Chrome (installed, Program Files) | 157.0.8103.79 (docs require desktop Chrome >= 139) |
| Chrome as driven by the browser tool | UA: Chrome/157.0.0.0, desktop Windows, secure context (localhost) |
| RAM | 31.3 GB (navigator.deviceMemory reports 32) |
| CPU | AMD Ryzen 7 5800U, 8 cores / 16 logical |
| GPU | AMD Radeon(TM) Graphics (integrated); Chrome Local State: vram_mb 16032, performance_class 4, gpu_id 1002:1638 D3D12 |
| Free space, C: (Chrome profile volume) | 50.8 GB (Chrome documents >= 22 GB) |
| Chrome flags (Local State enabled_labs_experiments) | none set (empty list) |
| Model folder on disk | OptGuideOnDeviceModel/2025.8.8.1141, weights.bin ~4,072 MB |
| Model manifest (verbatim fields) | name "Optimization Guide On Device Model", version "2025.8.8.1141", BaseModelSpec.name "v3Nano", BaseModelSpec.version "2025.06.30.1229" |
| Local State on_device | last_version 157.0.8103.79, model_crash_count 0, model_validation_result.result 2 |
| `LanguageModel` global present | true |
| `await LanguageModel.availability({expectedInputs/Outputs en})` | **"available"** |
| Direct Prompt API smoke test (not via Firebase) | create 7,533 ms; prompt 10,787 ms; schema-constrained JSON returned |
| chrome://on-device-internals | **NOT captured**: the browser tool refuses chrome:// URLs. Owner: open it, screenshot the status/model info, save here. |

## Smoke-test output (verbatim)
Prompt: extract tasks from a 2-sentence notice (fee + receipt upload) with responseConstraint.
Output: {"tasks": [{"action": "pay registration fee", "quote": "Students must pay the registration fee of ₦25,000 at the bursary before they can register."}]}
Observation: the local model **omitted the receipt-upload task**. This is a real quality limitation and is exactly what the omission check is for.

## Discrepancy to report
The rules text says Web entries must integrate "Gemini Nano 4"; Chrome's installed model manifest on this PC says BaseModelSpec.name "v3Nano". We cannot show from Chrome that the model is "Nano 4". The rules do not tell entrants how to verify the version. Claim wording must be "Chrome's built-in Gemini Nano model (manifest: v3Nano 2025.06.30.1229) via Firebase AI Logic", and the owner should ask the organisers whether this satisfies the Web requirement.
