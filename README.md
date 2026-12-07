# Premiere Pro Sequence Variant Renderer

**Generate every possible ordering of selected Premiere Pro sequences and queue each variant for Adobe Media Encoder rendering.**

[Русская версия](README.ru.md)

> Independent community project. Not affiliated with or endorsed by Adobe.

## What it does

Select 3 or 4 sequence items in the Premiere Pro Project panel. The script creates every unique ordering:

| Selected segments | Variants |
| ---: | ---: |
| 3 | 6 |
| 4 | 24 |

For each ordering, it creates a new Premiere Pro sequence, places it in a generated project bin, and submits it to Adobe Media Encoder (AME). It also creates an output folder and a variants.txt manifest mapping numeric IDs to source sequence names.

## Requirements

- Adobe Premiere Pro with ExtendScript scripting support
- Adobe Media Encoder installed
- Visual Studio Code
- Adobe ExtendScript Debugger extension for VS Code
- An AME .epr export preset for H.264/MP4

The current implementation is an ExtendScript JSX script. Adobe has moved new third-party extensibility toward UXP, while its scripting guide states that ExtendScript integrations remain supported. A UXP panel is a possible future direction, not part of this release.

## Prepare your Premiere project

1. Make each segment a separate Premiere Pro sequence. Keep that segment's video, audio, titles, effects, and layers inside its sequence.
2. Name the source sequences so they sort in the intended order. Numeric prefixes are recommended: 01_Intro, 02_Product, 03_Demo, 04_Outro.
3. In the Project panel, select only those 3 or 4 sequence items. Do not select the media files inside them.
4. Save a backup copy of your Premiere project before the first run.

The script sorts selected sequences alphabetically by name. It does not split a single long timeline into segments automatically.

## Run the script

1. Install Visual Studio Code and the Adobe ExtendScript Debugger extension.
2. Open this repository folder in VS Code.
3. Open your Premiere Pro project and leave Premiere running.
4. In VS Code, open Run and Debug and choose Attach to Premiere Pro.
5. Attach to the running Premiere Pro host.
6. Open src/premiere-pro-sequence-variant-renderer.jsx.
7. Run ExtendScript: Evaluate Script In Attached Host from the Command Palette (or use the extension's Eval in Host App action).
8. Confirm the number of variants, choose an .epr preset, and choose the parent output folder.

The script creates a timestamped output folder and a project bin. It queues every generated sequence in AME and attempts to start the batch.

## Output

A run creates files such as 001_123.mp4, 002_132.mp4, and so on, plus variants.txt. It also creates a bin in the Premiere project named AUTO_Permutations_<timestamp> containing the generated sequences.

The output extension is currently .mp4; use an H.264/MP4 preset. Other output formats are not configurable yet.

## Current scope and limitations

- Supports exactly 3 or 4 selected sequence items.
- Each segment must already be a separate sequence.
- Order is determined by an alphabetical sort of sequence names.
- Every permutation is unique; source segments are not repeated within a variant.
- Rendering is handed off to Adobe Media Encoder. The script does not monitor render completion or verify the resulting media files.
- A failed render submission may leave the generated sequence in the project for inspection.
- Runtime behavior can vary by Premiere Pro / Media Encoder version and operating system.

## Safety / first test

Run this first on a duplicate project with three short test sequences and a low-resolution H.264 preset. Confirm that the generated order, sequence settings, audio, titles, effects, and exports are correct before using it on a production project.

The source code has been syntax-checked, but this version has not yet been runtime-tested in Premiere Pro and Adobe Media Encoder. Please report your Premiere version, operating system, and error details when opening an issue.

## Contributing

Bug reports, tested compatibility notes, and pull requests are welcome. See CONTRIBUTING.md.

## License

MIT. See LICENSE.
