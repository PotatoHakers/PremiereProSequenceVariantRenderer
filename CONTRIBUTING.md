# Contributing

Thanks for helping improve Premiere Pro Sequence Variant Renderer.

## Before opening an issue

Please check whether the issue has already been reported. For a bug report, include:

- Premiere Pro version and build number.
- Adobe Media Encoder version and build number.
- Operating system and version.
- Number of selected source sequences (3 or 4).
- The exact steps that reproduce the problem.
- The full error text and, when possible, a screenshot.
- Whether the generated sequences were created successfully and whether AME received any jobs.

Do not upload client footage, project files, credentials, or other private material. A minimal sample project with synthetic or freely licensed media is preferred.

## Pull requests

1. Create a feature branch from `main`.
2. Keep changes focused and explain the reason for the change.
3. Preserve ExtendScript compatibility; avoid modern JavaScript syntax unsupported by the host.
4. Test on a duplicate Premiere project, never on the only copy of an important project.
5. Include the Premiere Pro / AME versions and operating system used for testing.
6. Update the README or changelog when behavior or setup steps change.

## Testing checklist

- [ ] 3 source sequences create 6 unique variants.
- [ ] 4 source sequences create 24 unique variants.
- [ ] Sequence order matches the alphabetical source-name order.
- [ ] Generated sequences are stored in the generated project bin.
- [ ] Output names map to the correct source-sequence IDs.
- [ ] Jobs are added to Adobe Media Encoder.
- [ ] A test export completes and contains the expected sequence order.
- [ ] Canceling a dialog or declining the confirmation does not create output.

The repository currently has no automated Premiere Pro integration test suite. Manual host testing is required for changes to the ExtendScript workflow.
