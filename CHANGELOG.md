# Changelog

## Unreleased

- Accept both boolean `true` and numeric `0` as successful `launchEncoder()` results across Premiere Pro versions.
- Fix the confirmation dialog call for Premiere Pro ExtendScript by passing all arguments explicitly.

## 0.1.0 - Initial public preview

- Add ExtendScript workflow for 3- and 4-sequence permutations.
- Create one Premiere Pro sequence per ordering.
- Queue generated sequences in Adobe Media Encoder.
- Write a manifest mapping source sequence numbers to names.
- Add a confirmation prompt before generating and queueing variants.
- Add English and Russian documentation, contribution guidelines, and MIT license.

> This is an early preview. The script has not yet been runtime-tested across Premiere Pro and Adobe Media Encoder versions.
