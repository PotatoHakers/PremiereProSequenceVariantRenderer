# Premiere Pro Sequence Variant Renderer

**Generate every unique ordering of 3 or 4 selected Premiere Pro Nest sequences, create matching Premiere sequences, and queue them for Adobe Media Encoder rendering.**

[Русская версия](README.ru.md)

> Independent community project. Not affiliated with or endorsed by Adobe.

## Features

- Treats each selected Nest sequence as one intact segment; clips inside the Nest are not unpacked.
- Generates all permutations: 6 variants for 3 segments, 24 for 4.
- Prompts for a shared base name and uses the same name for the Premiere sequence and rendered MP4 (for example, `mix0854_132`).
- Selects 3 or 4 Nest sequences from the Project panel.
- Creates or reuses generated sequences in one project bin named `AUTO_Permutations`.
- Checks existing sequence contents before reusing a name; it does not silently reuse a different sequence.
- Remembers an exported AME preset as `epr.epr` in the user's application data folder.
- Prompts for the output folder on every run and creates a timestamped subfolder.
- Saves the Premiere project before submitting jobs to Adobe Media Encoder.
- Writes `variants.txt` with generated names, sequence actions, queue job IDs, and errors.

## Compatibility

The current script targets **Adobe Premiere Pro 2024 and Adobe Media Encoder on Windows 11**. The owner has tested the core workflow in this environment. Other Premiere Pro / AME versions and macOS have not yet been verified.

The implementation is an ExtendScript (`.jsx`) script. A UXP panel may be considered as a future enhancement; it is not included in this release.

## Requirements

- Adobe Premiere Pro 2024
- Adobe Media Encoder
- Windows 11
- Visual Studio Code
- Adobe ExtendScript Debugger extension for VS Code
- An Adobe Media Encoder `.epr` export preset (H.264/MP4 recommended)

## Prepare your Premiere project

1. Edit each location or segment.
2. Select the clips that belong to that segment and use **Nest** so the whole segment becomes one Nest sequence.
3. Give the Nest sequences names that sort in the desired order. Numeric prefixes are recommended:
   - `01_LOCATION`
   - `02_LOCATION`
   - `03_LOCATION`
   - `04_LOCATION`
4. In the Project panel, select only the 3 or 4 Nest sequence items. Do not select the master sequence, source media, or clips on the timeline.
5. Save a backup copy of your Premiere project before the first run.

The script sorts selected Nest sequence names alphabetically. The first item becomes segment 1, the second becomes segment 2, and so on. The exact Nest names are otherwise up to you.

## Run the script

1. Open the Premiere project and keep Premiere Pro running.
2. In VS Code, open this repository folder.
3. Install and enable **Adobe ExtendScript Debugger**.
4. Open **Run and Debug**, choose **Attach to Premiere Pro**, and attach to the running Premiere host.
5. Open `src/premiere-pro-sequence-variant-renderer.jsx`.
6. Select 3 or 4 Nest sequences in Premiere's Project panel.
7. Run **ExtendScript: Evaluate Script In Attached Host** from the VS Code Command Palette.
8. Enter a base name, for example `mix0854`.
9. On the first run, choose an exported `.epr` preset. The script copies it to:
   `%APPDATA%/PremiereProSequenceVariantRenderer/epr.epr`
   Later runs reuse this saved preset automatically.
10. Choose the output folder for this run.

The script creates a timestamped subfolder named `Sequence_Permutations_YYYYMMDD_HHMMSS` inside the chosen output folder.

## Naming

The base name is combined with the order of the selected Nest sequences. The same name is used for the generated Premiere sequence and the output file.

For three Nest sequences and base name `mix0854`:

- `mix0854_123.mp4`
- `mix0854_132.mp4`
- `mix0854_213.mp4`
- `mix0854_231.mp4`
- `mix0854_312.mp4`
- `mix0854_321.mp4`

The generated Premiere sequences use those same names. Spaces in the base name become underscores; characters invalid in Windows filenames are replaced with underscores.

## Output and reuse behavior

- All generated sequences are stored in the persistent `AUTO_Permutations` bin.
- Existing sequences with the same generated name are reused only when their nested clip order matches the selected Nest items.
- A name collision with different contents is reported rather than overwritten.
- The script does not delete source or generated sequences.
- The output folder is selected on every run; each run creates a new timestamped subfolder.
- The selected EPR preset can be changed by deleting `%APPDATA%/PremiereProSequenceVariantRenderer/epr.epr`. The next run will ask for a new preset.

## Adobe Media Encoder

The script creates and saves the generated Premiere sequences first. It then calls `app.encoder.launchEncoder()`, waits for AME to initialize, submits each sequence with `encodeSequence()`, and calls `startBatch()` when at least one valid job ID is returned.

The final dialog and `variants.txt` report how many jobs returned a valid AME Job ID and how many did not. A returned job ID confirms queue submission through the API; it does not prove that the render later completed successfully. Check the AME queue and the resulting files.

## First test

Use a duplicate Premiere project with three short Nest sequences and a low-resolution H.264 preset. Confirm the generated order, sequence names, sound, effects, titles, queue entries, and exported MP4 files before using the script on a production project.

The repository does not include an automated Premiere Pro integration test suite. Runtime compatibility outside the tested Windows 11 / Premiere Pro 2024 setup remains unverified.

## Contributing

Bug reports, tested compatibility notes, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
