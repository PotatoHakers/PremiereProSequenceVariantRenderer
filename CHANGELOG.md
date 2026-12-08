# Changelog

## 1.0.0 - 2026-12-08

- Add custom base-name prompt for generated variants (for example, `mix0854_132`).
- Use the same generated name for the Premiere sequence and its exported MP4 file.
- Support 3 or 4 selected Nest sequences and generate every unique permutation.
- Keep each Nest intact as one nested clip in the generated sequence.
- Reuse existing generated sequences only when their nested clip order matches the selected inputs.
- Detect name collisions with different sequence contents instead of silently reusing them.
- Store the selected EPR preset as `epr.epr` and reuse it on subsequent runs.
- Ask for an output folder on every run and create a timestamped subfolder.
- Save the Premiere project before AME queue submission.
- Report created/reused sequences, valid AME Job IDs, failed submissions, and diagnostic details in `variants.txt`.

### Compatibility

The primary workflow has been tested by the project owner with Adobe Premiere Pro 2024, Adobe Media Encoder, and Windows 11. Other versions and operating systems have not yet been verified.

> This is the first public release. Please test on a duplicate Premiere project before using it on production work.
