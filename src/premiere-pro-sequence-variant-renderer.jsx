#target premierepro

/*
    Premiere Pro Sequence Variant Renderer - stable test build
    Target: Adobe Premiere Pro 2024 + Adobe Media Encoder, ExtendScript.

    Input:
      Select 3 or 4 Nest sequence items in the Project panel.
      Each Nest is inserted into a generated parent sequence as one clip.

    Workflow:
      1. Confirm the selection.
      2. Pick the output folder for this run.
      3. On first run, select an EPR preset. It is copied to epr.epr in user data.
      4. Create/reuse all generated sequences and save the Premiere project.
      5. Launch AME, wait, submit each sequence, and start the queue.

    Important:
      - This script never deletes source or generated sequences.
      - Existing generated sequences with the same stable names are reused.
      - A timestamped output subfolder is created inside the selected folder.
*/

(function () {
    var MIN_SEGMENTS = 3;
    var MAX_SEGMENTS = 4;
    var BIN_NAME = "AUTO_Permutations";
    var OUTPUT_PREFIX = "Sequence_Permutations_";
    var PRESET_FOLDER_NAME = "PremiereProSequenceVariantRenderer";
    var PRESET_FILE_NAME = "epr.epr";
    var OUTPUT_EXTENSION = "mp4";

    function pad(value, width) {
        var text = String(value);
        while (text.length < width) text = "0" + text;
        return text;
    }

    function makeRunTag() {
        var d = new Date();
        return String(d.getFullYear()) + pad(d.getMonth() + 1, 2) +
            pad(d.getDate(), 2) + "_" + pad(d.getHours(), 2) +
            pad(d.getMinutes(), 2) + pad(d.getSeconds(), 2);
    }

    function getErrorText(err) {
        try {
            var text = err.toString();
            if (err.line) text += " (line " + err.line + ")";
            return text;
        } catch (ignore) {
            return "Unknown error";
        }
    }

    function collectionCount(collection) {
        if (!collection) return 0;
        if (typeof collection.numItems === "number") return collection.numItems;
        if (typeof collection.numSequences === "number") return collection.numSequences;
        if (typeof collection.length === "number") return collection.length;
        return 0;
    }

    function makePermutations(items, prefix, result) {
        var i;
        if (items.length === 0) {
            result.push(prefix.slice(0));
            return;
        }
        for (i = 0; i < items.length; i++) {
            var rest = items.slice(0);
            var selected = rest.splice(i, 1)[0];
            var next = prefix.slice(0);
            next.push(selected);
            makePermutations(rest, next, result);
        }
    }

    function findOrCreateBin(name) {
        var children = app.project.rootItem.children;
        var count = collectionCount(children);
        var i;
        for (i = 0; i < count; i++) {
            var child = children[i];
            if (child && child.name === name) return child;
        }
        return app.project.rootItem.createBin(name);
    }

    function findSequenceByName(name) {
        var sequences = app.project.sequences;
        var count = collectionCount(sequences);
        var i;
        for (i = 0; i < count; i++) {
            if (sequences[i] && sequences[i].name === name) return sequences[i];
        }
        return null;
    }

    function sanitizeBaseName(value) {
        var name = String(value || "").replace(/^\s+|\s+$/g, "");
        // Remove/replace characters that are invalid in Windows filenames.
        name = name.replace(/[\\\/:*?"<>|]/g, "_");
        name = name.replace(/\s+/g, "_");
        name = name.replace(/[. ]+$/g, "");
        name = name.replace(/^_+|_+$/g, "");
        return name;
    }

    function sequenceMatchesOrderedItems(sequence, orderedItems) {
        try {
            var videoTracks = sequence.videoTracks;
            if (!videoTracks || collectionCount(videoTracks) < 1) return false;

            var clips = videoTracks[0].clips;
            if (!clips || collectionCount(clips) !== orderedItems.length) return false;

            var i;
            for (i = 0; i < orderedItems.length; i++) {
                var clip = clips[i];
                if (!clip || !clip.projectItem) return false;

                var actualId = String(clip.projectItem.nodeId || "");
                var expectedId = String(orderedItems[i].nodeId || "");
                if (!actualId || !expectedId || actualId !== expectedId) return false;
            }
            return true;
        } catch (ignore) {
            return false;
        }
    }

    function renameGeneratedSequence(sequence, newName, outputBin) {
        if (!sequence) return false;
        try {
            if (sequence.projectItem) {
                sequence.projectItem.name = newName;
                try { sequence.projectItem.moveBin(outputBin); } catch (moveError) {}
            }
        } catch (renameItemError) {}
        try { sequence.name = newName; } catch (renameSequenceError) {}

        return String(sequence.name || "") === newName ||
            (sequence.projectItem && String(sequence.projectItem.name || "") === newName);
    }

    function makeSignature(items) {
        var source = "";
        var i;
        for (i = 0; i < items.length; i++) {
            source += "|" + String(items[i].nodeId || items[i].name);
        }
        var hash = 0;
        for (i = 0; i < source.length; i++) {
            hash = ((hash << 5) - hash + source.charCodeAt(i)) | 0;
        }
        return (hash >>> 0).toString(16).toUpperCase();
    }

    function getPresetFile() {
        var userData = Folder.userData;
        if (!userData || !userData.exists) return null;

        var presetFolder = new Folder(userData.fsName + "/" + PRESET_FOLDER_NAME);
        if (!presetFolder.exists && !presetFolder.create()) return null;
        return new File(presetFolder.fsName + "/" + PRESET_FILE_NAME);
    }

    function chooseOrReusePreset() {
        var savedPreset = getPresetFile();

        // Reuse the previously saved preset automatically. Stable filename: epr.epr.
        if (savedPreset && savedPreset.exists && savedPreset.length > 0) {
            return savedPreset;
        }

        // Windows ExtendScript needs a named filter expression (label:pattern).
        // A bare "*.epr" is not a valid Windows filter and can leave the picker empty.
        var presetFilter = "EPR preset files:*.epr";
        if (Folder.fs !== "Windows") {
            presetFilter = function (entry) {
                return (entry instanceof Folder) || /\.epr$/i.test(entry.name);
            };
        }

        var selectedPreset = File.openDialog(
            "Выбери файл пресета Adobe Media Encoder с расширением .epr. Он будет скопирован как epr.epr.",
            presetFilter,
            false
        );
        if (!selectedPreset) return null;

        if (!selectedPreset.exists || !/\.epr$/i.test(selectedPreset.name)) {
            alert("Нужен именно файл пресета с расширением .epr. Выбранный файл не подходит.");
            return null;
        }

        if (savedPreset) {
            try {
                if (selectedPreset.copy(savedPreset.fsName) && savedPreset.exists && savedPreset.length > 0) {
                    return savedPreset;
                }
            } catch (copyError) {}
        }

        alert(
            "Не удалось сохранить копию пресета под именем epr.epr.\n" +
            "В этом запуске будет использован исходный файл:\n" + selectedPreset.fsName
        );
        return selectedPreset;
    }

    function writeLine(file, text) {
        if (file.open("a")) {
            file.writeln(text);
            file.close();
        }
    }

    function isValidJobId(value) {
        // encodeSequence() returns the AME job ID as a string; 0 means failure.
        if (typeof value !== "string") return false;
        return value.length > 0 && value !== "0";
    }

    function chooseOutputFolder() {
        return Folder.selectDialog("Выбери папку, куда сохранить готовые видео");
    }

    try {
        if (typeof app === "undefined" || !app.project) {
            alert("Сначала открой проект Premiere Pro.");
            return;
        }

        // 1. Read and validate selected Nest sequences.
        var selected = app.getCurrentProjectViewSelection();
        if (!selected || selected.length < MIN_SEGMENTS || selected.length > MAX_SEGMENTS) {
            alert("Выдели в Project Panel ровно 3 или 4 Nest-секвенции.\nНе выделяй мастер-секвенцию или исходные файлы.");
            return;
        }

        var sourceItems = [];
        var i;
        for (i = 0; i < selected.length; i++) {
            if (!selected[i] || typeof selected[i].isSequence !== "function" || !selected[i].isSequence()) {
                alert("Выбранный элемент №" + (i + 1) + " не является Sequence. Выдели только Nest-секвенции в Project Panel.");
                return;
            }
            sourceItems.push(selected[i]);
        }

        sourceItems.sort(function (a, b) {
            var an = String(a.name || "").toLowerCase();
            var bn = String(b.name || "").toLowerCase();
            if (an < bn) return -1;
            if (an > bn) return 1;
            return 0;
        });

        var permutations = [];
        makePermutations(sourceItems, [], permutations);

        // Ask for the user-defined prefix used by both generated Premiere sequences and MP4 files.
        var enteredBaseName = prompt(
            "Введи общее название вариантов.\n\n" +
            "Пример: mix0854\n" +
            "Результаты получатся: mix0854_123, mix0854_132 и т.д.",
            "mix0854",
            "Название вариантов"
        );
        if (enteredBaseName === null) return;

        var baseName = sanitizeBaseName(enteredBaseName);
        if (!baseName) {
            alert("Название пустое или содержит только недопустимые символы. Запусти скрипт ещё раз и введи название, например mix0854.");
            return;
        }

        if (!confirm(
            "Будет подготовлено вариантов: " + permutations.length +
            "\nНазвание: " + baseName + "_[порядок]" +
            "\nНапример: " + baseName + "_132" +
            "\n\nСкрипт будет использовать выбранные Nest как цельные блоки.\nПродолжить?",
            false,
            "Sequence Variant Renderer"
        )) return;

        // 2. Choose or reuse the EPR preset BEFORE making output folders.
        // If the user cancels, no empty output folder or generated sequence is left behind.
        var presetFile = chooseOrReusePreset();
        if (!presetFile || !presetFile.exists) {
            alert(
                "EPR-пресет не выбран. Никакие папки и секвенции не создавались.\n\n" +
                "Нужен файл .epr. Экспортируй его из Adobe Media Encoder через Preset > Export."
            );
            return;
        }

        // 3. Choose output folder on EVERY run.
        var outputParent = chooseOutputFolder();
        if (!outputParent || !outputParent.exists) return;

        var runTag = makeRunTag();
        var outputFolder = new Folder(outputParent.fsName + "/" + OUTPUT_PREFIX + runTag);
        if (!outputFolder.create()) {
            alert("Не удалось создать папку экспорта:\n" + outputFolder.fsName);
            return;
        }

        // 4. Create/reuse one persistent project bin.
        var outputBin = null;
        try {
            outputBin = findOrCreateBin(BIN_NAME);
        } catch (binError) {
            alert("Не удалось создать или найти Bin '" + BIN_NAME + "':\n" + getErrorText(binError));
            return;
        }
        if (!outputBin) {
            alert("Premiere не вернул Project Bin '" + BIN_NAME + "'. Секвенции не создавались.");
            return;
        }

        var signature = makeSignature(sourceItems);
        var manifest = new File(outputFolder.fsName + "/variants.txt");
        manifest.encoding = "UTF-8";
        if (!manifest.open("w")) {
            alert("Не удалось создать variants.txt в:\n" + outputFolder.fsName);
            return;
        }
        manifest.writeln("Premiere Pro Sequence Variant Renderer");
        manifest.writeln("Run: " + runTag);
        manifest.writeln("Source signature: " + signature);
        manifest.writeln("Base name: " + baseName);
        manifest.writeln("Naming format: " + baseName + "_[permutation]");
        manifest.writeln("Preset: " + presetFile.fsName);
        manifest.writeln("Output folder: " + outputFolder.fsName);
        manifest.writeln("Source Nest sequences:");
        for (i = 0; i < sourceItems.length; i++) {
            manifest.writeln((i + 1) + " = " + sourceItems[i].name + " [" + String(sourceItems[i].nodeId || "no-node-id") + "]");
        }
        manifest.writeln("");
        manifest.writeln("Variants:");
        manifest.close();

        // 5. Create all sequences FIRST. AME is not called until after the project is saved.
        var records = [];
        var createdCount = 0;
        var reusedCount = 0;
        var createFailedCount = 0;
        var createErrors = [];

        for (i = 0; i < permutations.length; i++) {
            var order = "";
            var orderedItems = [];
            var j;
            for (j = 0; j < permutations[i].length; j++) {
                var index = -1;
                var k;
                for (k = 0; k < sourceItems.length; k++) {
                    if (sourceItems[k] === permutations[i][j]) {
                        index = k;
                        break;
                    }
                }
                if (index < 0) break;
                order += String(index + 1);
                orderedItems.push(permutations[i][j]);
            }

            if (order.length !== sourceItems.length) {
                createFailedCount++;
                writeLine(manifest, "FAILED mapping for permutation " + (i + 1));
                continue;
            }

            var variantNumber = pad(i + 1, 3);
            // User-facing name is identical in the Premiere Project panel and the rendered file.
            var sequenceName = baseName + "_" + order;
            var legacySequenceName = "VAR_" + signature + "_" + variantNumber + "_" + order;
            var outputFile = new File(outputFolder.fsName + "/" + sequenceName + "." + OUTPUT_EXTENSION);
            var sequence = findSequenceByName(sequenceName);
            var wasReused = false;

            if (sequence) {
                // Never silently reuse a same-named sequence with different contents.
                if (!sequenceMatchesOrderedItems(sequence, orderedItems)) {
                    createFailedCount++;
                    createErrors.push(
                        sequenceName + ": имя уже занято другой секвенцией. Выбери другое общее название."
                    );
                    writeLine(manifest, sequenceName + " — NAME COLLISION (different contents)");
                    continue;
                }
                wasReused = true;
                reusedCount++;
            } else {
                // Adopt a generated sequence from the previous build where possible.
                var legacySequence = findSequenceByName(legacySequenceName);
                if (legacySequence && sequenceMatchesOrderedItems(legacySequence, orderedItems)) {
                    if (renameGeneratedSequence(legacySequence, sequenceName, outputBin)) {
                        sequence = legacySequence;
                        wasReused = true;
                        reusedCount++;
                        writeLine(manifest, sequenceName + " — RENAMED/REUSED FROM PREVIOUS BUILD");
                    }
                }

                if (!sequence) {
                    try {
                        sequence = app.project.createNewSequenceFromClips(
                            sequenceName,
                            orderedItems,
                            outputBin
                        );
                    } catch (sequenceError) {
                        sequence = null;
                        createErrors.push(sequenceName + ": " + getErrorText(sequenceError));
                    }

                    if (sequence && sequence !== 0) {
                        createdCount++;
                    } else {
                        createFailedCount++;
                        writeLine(manifest, sequenceName + " — CREATE FAILED");
                        continue;
                    }
                }
            }

            records.push({
                sequence: sequence,
                name: sequenceName,
                number: variantNumber,
                order: order,
                outputFile: outputFile,
                reused: wasReused
            });
            writeLine(manifest, sequenceName + (wasReused ? " — REUSED" : " — CREATED"));
        }

        // Always save after sequence creation, before opening AME.
        try {
            app.project.save();
        } catch (saveError) {
            writeLine(manifest, "PROJECT SAVE ERROR: " + getErrorText(saveError));
            alert(
                "Секвенции подготовлены, но Premiere не смог сохранить проект.\n" +
                "Рендер в AME не запускался.\n\n" + getErrorText(saveError) +
                "\n\nПапка: " + outputFolder.fsName
            );
            return;
        }

        if (records.length === 0) {
            alert(
                "Не удалось подготовить ни одной секвенции.\n" +
                "Создано: " + createdCount + "\n" +
                "Повторно использовано: " + reusedCount + "\n" +
                "Ошибок создания: " + createFailedCount + "\n\n" +
                createErrors.join("\n") +
                "\n\nПроверь variants.txt в папке:\n" + outputFolder.fsName
            );
            return;
        }

        // 6. Only now launch AME, after the output folder and Premiere sequences exist.
        var launchResult = null;
        var launchErrorText = "";
        try {
            launchResult = app.encoder.launchEncoder();
        } catch (launchError) {
            launchErrorText = getErrorText(launchError);
        }

        // Give AME time to start even if it was already running.
        try { $.sleep(6000); } catch (sleepError) {}

        // 7. Submit each sequence. encodeSequence returns a string Job ID or 0 on failure.
        var queuedCount = 0;
        var notQueuedCount = 0;
        var queueErrors = [];
        var rawResults = [];

        for (i = 0; i < records.length; i++) {
            var record = records[i];
            var jobId = 0;
            try {
                jobId = app.encoder.encodeSequence(
                    record.sequence,
                    record.outputFile.fsName,
                    presetFile.fsName,
                    0,
                    0
                );
            } catch (encodeError) {
                queueErrors.push(record.name + ": " + getErrorText(encodeError));
            }

            rawResults.push(record.number + "_" + record.order + " => " + String(jobId) + " [" + (typeof jobId) + "]");
            if (typeof jobId === "string" && jobId.length > 0 && jobId !== "0") {
                queuedCount++;
                writeLine(manifest, record.number + "_" + record.order + " — QUEUED, JOB ID: " + jobId);
            } else {
                notQueuedCount++;
                writeLine(manifest, record.number + "_" + record.order + " — NOT QUEUED, RETURN: " + String(jobId));
            }
        }

        // Start AME queue only if at least one valid job ID was returned.
        var batchResult = "not called";
        var batchErrorText = "";
        if (queuedCount > 0) {
            try {
                batchResult = app.encoder.startBatch();
            } catch (batchError) {
                batchErrorText = getErrorText(batchError);
            }
        }

        writeLine(manifest, "");
        writeLine(manifest, "SUMMARY");
        writeLine(manifest, "Variants expected: " + permutations.length);
        writeLine(manifest, "Sequences created: " + createdCount);
        writeLine(manifest, "Sequences reused: " + reusedCount);
        writeLine(manifest, "Sequence creation failures: " + createFailedCount);
        writeLine(manifest, "AME launch result: " + String(launchResult));
        writeLine(manifest, "AME launch error: " + launchErrorText);
        writeLine(manifest, "Jobs queued (valid Job ID): " + queuedCount);
        writeLine(manifest, "Jobs not queued: " + notQueuedCount);
        writeLine(manifest, "startBatch result: " + String(batchResult));
        writeLine(manifest, "startBatch error: " + batchErrorText);
        for (i = 0; i < rawResults.length; i++) writeLine(manifest, rawResults[i]);
        for (i = 0; i < createErrors.length; i++) writeLine(manifest, "CREATE ERROR: " + createErrors[i]);
        for (i = 0; i < queueErrors.length; i++) writeLine(manifest, "QUEUE ERROR: " + queueErrors[i]);

        var summary =
            "ЗАВЕРШЕНО\n\n" +
            "Общее название: " + baseName + "\n" +
            "Формат: " + baseName + "_[порядок]\n" +
            "Всего вариантов: " + permutations.length + "\n" +
            "Новых секвенций создано: " + createdCount + "\n" +
            "Секвенций повторно использовано: " + reusedCount + "\n" +
            "Ошибок создания секвенций: " + createFailedCount + "\n\n" +
            "Добавлено в AME (получен Job ID): " + queuedCount + "\n" +
            "Не добавлено в очередь: " + notQueuedCount + "\n\n" +
            "AME launchEncoder(): " + String(launchResult) + "\n" +
            "AME startBatch(): " + String(batchResult) + "\n" +
            "EPR-пресет: " + presetFile.fsName + "\n" +
            "Папка экспорта:\n" + outputFolder.fsName + "\n\n" +
            "Подробности: variants.txt";

        if (launchErrorText) summary += "\n\nОшибка запуска AME: " + launchErrorText;
        if (batchErrorText) summary += "\n\nОшибка запуска очереди: " + batchErrorText;
        if (queueErrors.length > 0) summary += "\n\nОшибки encodeSequence:\n" + queueErrors.join("\n");
        if (createErrors.length > 0) summary += "\n\nОшибки создания:\n" + createErrors.join("\n");

        alert(summary);

    } catch (fatalError) {
        alert("Критическая ошибка скрипта:\n" + getErrorText(fatalError));
    }
})();
