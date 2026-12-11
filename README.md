# Premiere Pro Sequence Variant Renderer

**Generate every unique ordering of selected Premiere Pro Nest sequences, create a Premiere sequence for each ordering, and send the variants to Adobe Media Encoder for rendering.**

[Русская версия](README.ru.md)

> Independent community project. Not affiliated with or endorsed by Adobe.

## What it does

The script treats each selected **Nest sequence as one complete segment**. It does not unpack or rearrange the footage, tracks, effects, or audio inside a Nest. It creates a new parent sequence for every possible ordering of the selected Nests.

| Selected Nest sequences | Generated variants |
| ---: | ---: |
| 3 | 6 |
| 4 | 24 |

For example, with three Nests and the base name `mix0854`, the generated sequences and output files are named:

```text
mix0854_123
mix0854_132
mix0854_213
mix0854_231
mix0854_312
mix0854_321
```

The Premiere sequence name and the exported video filename use the same name.

## Features

- Uses 3 or 4 selected Nest sequences as intact blocks.
- Generates every unique permutation (6 variants for 3 Nests, 24 for 4).
- Lets you enter a base name for the variants, such as `mix0854`.
- Names generated Premiere sequences and rendered files using the `baseName_order` pattern.
- Stores generated sequences in a persistent Project panel bin named `AUTO_Permutations`.
- Reuses an existing generated sequence only when its nested clip order matches the selected Nests.
- Reports a name collision instead of silently overwriting or reusing a different sequence.
- Remembers the selected Adobe Media Encoder export preset as `epr.epr`.
- Asks for the output folder on every run and creates a timestamped subfolder inside it.
- Saves the Premiere project before sending jobs to Adobe Media Encoder.
- Shows a summary of created/reused sequences and AME jobs accepted or not accepted.
- Writes a `variants.txt` manifest with the run details and diagnostic information.

## Requirements and compatibility

The current version is intended for:

- Adobe Premiere Pro 2024
- Adobe Media Encoder
- Windows 11

The main workflow has been tested by the project owner in this environment. Other Premiere Pro / Media Encoder versions and macOS have not yet been verified.

The script is written in ExtendScript (`.jsx`). It is an independent community project and is not an official Adobe product.

## Prepare your Premiere project

1. Edit each location or segment as usual.
2. Select all clips that belong to one segment and use **Nest** to turn them into one Nest sequence.
3. Repeat for each segment. Each location should appear as one separate Nest sequence in the Project panel.
4. Give the Nests names that sort in the order you want. Numeric prefixes are recommended:

   - `01_LOCATION`
   - `02_LOCATION`
   - `03_LOCATION`
   - `04_LOCATION`

5. In the Project panel, select only the 3 or 4 Nest sequence items. Do not select the master sequence, source media files, or timeline clips.
6. Save a backup copy of your Premiere project before the first run.

**How the order is assigned:** selected Nests are sorted alphabetically by their names. The first one becomes segment `1`, the second becomes segment `2`, and so on. The Nest names can be anything, as long as their alphabetical order is the order you want.

## Run the script

### Option A — Run from Visual Studio Code

1. Open the Premiere project and keep Premiere Pro running.
2. Open this repository folder in Visual Studio Code.
3. Install and enable the **Adobe ExtendScript Debugger** extension.
4. Open **Run and Debug**, select **Attach to Premiere Pro**, and attach to the running Premiere Pro host.
5. Open `src/premiere-pro-sequence-variant-renderer.jsx`.
6. Select 3 or 4 Nest sequences in Premiere's Project panel.
7. Open the VS Code Command Palette and run **ExtendScript: Evaluate Script In Attached Host**.

### Option B — Run from Premiere Pro with Rorohiko Script Runner

If you have installed the third-party Rorohiko Script Runner panel:

1. Copy the `.jsx` file directly into:

   `%USERPROFILE%\\Documents\\Adobe Scripts\\Premiere Pro\\`

2. Make sure the file is directly in that folder (not inside another subfolder).
3. Open or refresh **Window → Extensions → Rorohiko Script Runner**.
4. Select the script from the list and click **Run**.

Rorohiko Script Runner is a separate third-party extension and is not included in this repository.

## Script prompts and output

During a run, the script:

1. Asks for a base name, for example `mix0854`.
2. On the first run, asks you to choose an exported Adobe Media Encoder `.epr` preset. It saves a copy as:

   `%APPDATA%\\PremiereProSequenceVariantRenderer\\epr.epr`

   Later runs reuse this saved preset automatically. To choose a different preset, remove that file and run the script again.

3. Asks you to choose the output folder **on every run**.
4. Creates a timestamped subfolder inside the selected folder:

   `Sequence_Permutations_YYYYMMDD_HHMMSS`

5. Creates or reuses the generated Premiere sequences in the `AUTO_Permutations` bin.
6. Saves the Premiere project, opens Adobe Media Encoder, submits the sequences to its queue, and calls the queue start command.

For the first test, use an exported H.264/MP4 preset.

## Naming example

If you select `01_LOCATION`, `02_LOCATION`, and `03_LOCATION`, then enter `mix0854`, you should get:

| Premiere sequence | Rendered file |
| --- | --- |
| `mix0854_123` | `mix0854_123.mp4` |
| `mix0854_132` | `mix0854_132.mp4` |
| `mix0854_213` | `mix0854_213.mp4` |
| `mix0854_231` | `mix0854_231.mp4` |
| `mix0854_312` | `mix0854_312.mp4` |
| `mix0854_321` | `mix0854_321.mp4` |

The digits refer to the positions of the selected Nests after alphabetical sorting. For example, `132` means Nest 1, then Nest 3, then Nest 2.

## Existing sequences and safety

- The script uses one persistent Project panel bin: `AUTO_Permutations`.
- If a sequence with the requested output name already exists, the script checks its nested clip order before reusing it.
- If the name belongs to a sequence with different contents, the script reports a collision. It does not intentionally overwrite that sequence.
- The script does not delete source sequences or generated sequences.
- Each run creates a new timestamped output folder, so prior rendered files are not overwritten by a later run.

Always test on a duplicate Premiere project before using the script on important production work.

## Adobe Media Encoder and troubleshooting

The script creates the generated sequences and saves the Premiere project before submitting render jobs to Adobe Media Encoder.

The final dialog reports how many jobs returned a valid AME Job ID and how many did not. A returned Job ID indicates that the submission API accepted a job; it does not guarantee that the render finished successfully. Check the AME queue and verify the exported files.

If no jobs appear in AME:

1. Confirm that Adobe Media Encoder is installed and opens normally.
2. Confirm that the selected `.epr` preset is valid and exported from AME.
3. Check the `variants.txt` file in the output folder.
4. Include the Premiere Pro version, AME version, Windows version, final dialog screenshot, and `variants.txt` contents (remove any private paths or client information) when opening an issue.

## Known limitations

- Exactly 3 or 4 selected Nest sequences are supported.
- Nests are ordered alphabetically by their Project panel names; custom drag-and-drop ordering is not implemented.
- The script does not automatically create Nests from a master timeline.
- The script does not monitor AME until all exports are complete or validate the contents of the finished MP4 files.
- Compatibility outside Premiere Pro 2024 / AME on Windows 11 has not yet been verified.
- There is no automated Premiere Pro integration test suite.

## Contributing

Bug reports, tested compatibility notes, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
