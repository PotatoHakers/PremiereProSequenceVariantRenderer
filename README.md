# Premiere Pro Sequence Variant Renderer

**Generate every possible ordering of selected Premiere Pro sequences and queue each variant for Adobe Media Encoder rendering.**

[Русская версия](README.ru.md)

> Independent community project. Not affiliated with or endorsed by Adobe.

## What it does

Select 3 or 4 **Nest sequences** in the Premiere Pro Project panel. Each Nest can contain any number of video, audio, title, and effect layers; the script treats each Nest as one intact block and creates every unique ordering:

| Selected segments | Variants |
| ---: | ---: |
| 3 | 6 |
| 4 | 24 |

For each ordering, it creates a new parent Premiere Pro sequence and inserts the selected Nests as nested clips in that order. The original Nests and the original master edit are left untouched. Generated sequences are placed in a project bin and submitted to Adobe Media Encoder (AME). It also creates an output folder and a variants.txt manifest mapping numeric IDs to source sequence names.

## Requirements

- Adobe Premiere Pro with ExtendScript scripting support
- Adobe Media Encoder installed
- Visual Studio Code
- Adobe ExtendScript Debugger extension for VS Code
- An AME .epr export preset for H.264/MP4

The current implementation is an ExtendScript JSX script. Adobe has moved new third-party extensibility toward UXP, while its scripting guide states that ExtendScript integrations remain supported. A UXP panel is a possible future direction, not part of this release.

## Prepare your Premiere project

1. Edit each location/segment, then use Premiere Pro's **Nest** command to turn that group into one Nest sequence. Keep the segment's footage, audio, titles, and internal effects inside the Nest.
2. Make sure the Nest sequences are visible in the Project panel. For the first test, place them in one bin if they are currently scattered across bins.
3. Name the Nest sequences so they sort in the intended order. Numeric prefixes are recommended: 01_Intro, 02_Product, 03_Demo, 04_Outro.
4. In the Project panel, select **only the 3 or 4 Nest sequences**. Do not select the parent/master sequence, source media, or clips on the Timeline.
5. Save a backup copy of your Premiere project before the first run.

The script sorts selected Nest sequences alphabetically by name. It does not unpack or move the clips inside a Nest: each Nest is inserted into the new sequence as one nested block. The script does not automatically create Nests from markers or cuts on one long timeline.

## Run the script

1. Install Visual Studio Code and the Adobe ExtendScript Debugger extension.
2. Open this repository folder in VS Code.
3. Open your Premiere Pro project and leave Premiere running.
4. In VS Code, open Run and Debug and choose Attach to Premiere Pro.
5. Attach to the running Premiere Pro host.
6. Open src/premiere-pro-sequence-variant-renderer.jsx.
7. Run ExtendScript: Evaluate Script In Attached Host from the Command Palette (or use the extension's Eval in Host App action).
8. Confirm the number of variants. On the first run, choose an `.epr` preset; the script copies it to a stable `epr.epr` file in the user settings folder and reuses it automatically on later runs. Choose the output folder for finished videos on every run.

The script creates a timestamped subfolder inside the output folder you selected and uses one persistent project bin named `AUTO_Permutations`. Existing variants for the same set of source Nest sequences are reused instead of duplicated. Variants created by older timestamp-based releases can also be adopted: their nested clip order is checked by `ProjectItem.nodeId` before they are renamed and moved into the persistent bin. The project is saved before AME submission. The script first calls `app.encoder.launchEncoder()` and, if the result is not recognized as success, searches for and launches the installed `Adobe Media Encoder.exe` (preferring the version matching Premiere). If the API returns no Job IDs, the script makes a second direct launch attempt, waits, and retries only variants that still have no Job ID. The manifest records raw AME API return values, job IDs, and queue events.

## Output

A run creates files such as 001_123.mp4, 002_132.mp4, and so on, plus variants.txt. It also creates a bin in the Premiere project named AUTO_Permutations_<timestamp> containing the generated sequences.

The output extension is currently .mp4; use an H.264/MP4 preset. Other output formats are not configurable yet.

## Current scope and limitations

- Supports exactly 3 or 4 selected Nest sequences (Project panel items of Sequence type).
- Each segment must already be assembled as a separate Nest sequence.
- Order is determined by an alphabetical sort of sequence names.
- Every permutation is unique; source segments are not repeated within a variant.
- Rendering is handed off to Adobe Media Encoder. The script distinguishes a returned Job ID from the `onEncoderJobQueued` event; a boolean `true` alone is not treated as confirmation that a job entered the queue. The final dialog separately reports valid Job IDs and jobs without a Job ID. The script does not monitor render completion or verify the resulting media files.
- A failed render submission may leave the generated sequence in the project for inspection.
- Runtime behavior can vary by Premiere Pro / Media Encoder version and operating system.

## Safety / first test

Run this first on a duplicate project with three short test Nest sequences and a low-resolution H.264 preset. Confirm that the generated order, sequence settings, audio, titles, effects, and exports are correct before using it on a production project.

The source code has been syntax-checked, but this version has not yet been runtime-tested in Premiere Pro and Adobe Media Encoder. Please report your Premiere version, operating system, and error details when opening an issue.

## Contributing

Bug reports, tested compatibility notes, and pull requests are welcome. See CONTRIBUTING.md.

## License

MIT. See LICENSE.
