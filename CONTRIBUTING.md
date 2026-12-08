# Contributing

Thanks for helping improve Premiere Pro Sequence Variant Renderer.

## Before opening an issue

Please check whether the issue has already been reported. For a bug report, include:

- Premiere Pro version and build number.
- Adobe Media Encoder version and build number.
- Operating system and version.
- Number and names of selected Nest sequences (3 or 4).
- The base name entered in the naming prompt.
- The exact steps that reproduce the problem.
- The full error text and, when possible, a screenshot.
- The generated `variants.txt` file, after checking it contains no private paths or client information.

Do not upload client footage, project files, credentials, or other private material. A minimal sample project with synthetic or freely licensed media is preferred.

## Pull requests

1. Create a feature branch from `main`.
2. Keep changes focused and explain the reason for the change.
3. Preserve ExtendScript compatibility; avoid modern JavaScript syntax unsupported by the host.
4. Test on a duplicate Premiere project, never on the only copy of an important project.
5. Include the Premiere Pro / AME versions and operating system used for testing.
6. Update the README or changelog when behavior or setup steps change.

## Manual test checklist

- [ ] 3 selected Nest sequences create 6 unique orderings.
- [ ] 4 selected Nest sequences create 24 unique orderings.
- [ ] Nest sequences are sorted alphabetically before assigning segment numbers.
- [ ] The base-name prompt creates matching Premiere sequence and MP4 names (for example, `mix0854_132`).
- [ ] Existing generated sequences are reused only when their nested clip order matches.
- [ ] A same-name sequence with different contents is reported as a collision.
- [ ] The EPR preset is copied to the user settings folder and reused on later runs.
- [ ] The output folder picker appears on every run.
- [ ] The Premiere project is saved before AME submission.
- [ ] The AME queue reports valid Job IDs and non-queued jobs accurately.
- [ ] A test export completes and contains the expected segment order.
- [ ] Canceling a dialog or declining the confirmation does not create output.

The repository does not include an automated Premiere Pro integration test suite. Manual host testing is required for changes to the ExtendScript workflow.
