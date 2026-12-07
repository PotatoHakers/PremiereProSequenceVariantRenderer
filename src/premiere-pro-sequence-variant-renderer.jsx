#target premierepro

/*
    Premiere Pro Sequence Variant Renderer
    Build all orderings of 3 or 4 selected Nest sequences and queue them in AME.

    Each selected Nest is treated as one intact clip. Its internal edit remains
    untouched. Generated parent sequences are saved before AME submission.

    Premiere Pro 2024 / ExtendScript (Windows and macOS).
*/

(function () {
    var MIN_SEGMENTS = 3;
    var MAX_SEGMENTS = 4;
    var BIN_NAME = "AUTO_Permutations";
    var OUTPUT_PREFIX = "Sequence_Permutations_";
    var OUTPUT_EXTENSION = "mp4";
    var SETTINGS_FILE_NAME = "PremiereProSequenceVariantRenderer.settings";

    function pad(number, width) {
        var value = String(number);
        while (value.length < width) value = "0" + value;
        return value;
    }

    function makeRunTag() {
        var date = new Date();
        return String(date.getFullYear()) +
            pad(date.getMonth() + 1, 2) +
            pad(date.getDate(), 2) + "_" +
            pad(date.getHours(), 2) +
            pad(date.getMinutes(), 2) +
            pad(date.getSeconds(), 2);
    }

    function makePermutations(items, prefix, output) {
        var i;
        if (items.length === 0) {
            output.push(prefix);
            return;
        }
        for (i = 0; i < items.length; i++) {
            var remaining = items.slice(0);
            var selected = remaining.splice(i, 1)[0];
            var nextPrefix = prefix.slice(0);
            nextPrefix.push(selected);
            makePermutations(remaining, nextPrefix, output);
        }
    }

    function getErrorText(errorObject) {
        try {
            var message = errorObject.toString();
            if (errorObject.line) message += " (line " + errorObject.line + ")";
            return message;
        } catch (ignored) {
            return "Unknown error";
        }
    }

    function getCollectionCount(collection) {
        if (!collection) return 0;
        if (typeof collection.numItems === "number") return collection.numItems;
        if (typeof collection.numSequences === "number") return collection.numSequences;
        if (typeof collection.numTracks === "number") return collection.numTracks;
        if (typeof collection.length === "number") return collection.length;
        return 0;
    }

    function getSettingsFile() {
        try {
            var userData = Folder.userData;
            if (userData && userData.exists) {
                return new File(userData.fsName + "/" + SETTINGS_FILE_NAME);
            }
        } catch (ignored) {}
        return null;
    }

    function loadSavedPresetPath() {
        var file = getSettingsFile();
        if (!file || !file.exists) return "";
        try {
            if (!file.open("r")) return "";
            var path = file.read();
            file.close();
            return String(path).replace(/[\r\n]+$/g, "");
        } catch (errorObject) {
            try { file.close(); } catch (ignored) {}
            return "";
        }
    }

    function savePresetPath(path) {
        var file = getSettingsFile();
        if (!file) return;
        try {
            if (file.open("w")) {
                file.writeln(path);
                file.close();
            }
        } catch (errorObject) {
            try { file.close(); } catch (ignored) {}
        }
    }

    function choosePresetFile() {
        var savedPath = loadSavedPresetPath();
        if (savedPath) {
            var savedFile = new File(savedPath);
            if (savedFile.exists) {
                if (confirm(
                    "Использовать ранее выбранный EPR-пресет?\n\n" + savedPath +
                    "\n\nНажми No, чтобы выбрать другой пресет.",
                    true,
                    "Render preset"
                )) {
                    return savedFile;
                }
            }
        }

        var selected = File.openDialog(
            "Один раз выбери EPR-пресет Adobe Media Encoder (например, H.264).",
            "*.epr"
        );
        if (selected) savePresetPath(selected.fsName);
        return selected;
    }

    function getOutputParentFolder() {
        // For a saved Premiere project, place output folders beside the .prproj.
        try {
            if (app.project.path) {
                var projectFile = new File(app.project.path);
                var projectFolder = projectFile.parent;
                if (projectFolder && projectFolder.exists) return projectFolder;
            }
        } catch (ignored) {}

        // Unsaved projects have no stable project folder, so ask once for this run.
        return Folder.selectDialog("Выбери папку для результатов рендеринга");
    }

    function makeSourceSignature(sourceItems) {
        var sourceText = "";
        var i;
        for (i = 0; i < sourceItems.length; i++) {
            sourceText += "|" + String(sourceItems[i].nodeId || sourceItems[i].name);
        }

        // Small deterministic hash; same source Nest items produce the same key.
        var hash = 0;
        for (i = 0; i < sourceText.length; i++) {
            hash = ((hash << 5) - hash + sourceText.charCodeAt(i)) | 0;
        }
        return (hash >>> 0).toString(16);
    }

    function findOrCreateOutputBin() {
        var children = app.project.rootItem.children;
        var count = getCollectionCount(children);
        var exactBin = null;
        var legacyBin = null;
        var legacyCount = -1;
        var i;

        for (i = 0; i < count; i++) {
            var child = children[i];
            if (!child || child.type !== "BIN") continue;

            if (child.name === BIN_NAME) {
                exactBin = child;
                break;
            }

            // Reuse a bin created by older timestamp-based versions.
            if (child.name.indexOf("AUTO_Permutations_") === 0) {
                var childCount = getCollectionCount(child.children);
                if (childCount > legacyCount) {
                    legacyBin = child;
                    legacyCount = childCount;
                }
            }
        }

        if (exactBin) return exactBin;

        if (legacyBin) {
            try { legacyBin.name = BIN_NAME; } catch (ignored) {}
            return legacyBin;
        }

        return app.project.rootItem.createBin(BIN_NAME);
    }

    function findSequenceByName(sequenceName) {
        var sequences = app.project.sequences;
        var count = getCollectionCount(sequences);
        var i;
        for (i = 0; i < count; i++) {
            var sequence = sequences[i];
            if (sequence && sequence.name === sequenceName) return sequence;
        }
        return null;
    }

    function writeManifestLine(file, line) {
        if (file.open("a")) {
            file.writeln(line);
            file.close();
        }
    }

    function sequenceMatchesOrderedItems(sequence, orderedProjectItems) {
        try {
            var videoTracks = sequence.videoTracks;
            if (getCollectionCount(videoTracks) < 1) return false;

            var firstVideoTrack = videoTracks[0];
            var clips = firstVideoTrack.clips;
            if (getCollectionCount(clips) !== orderedProjectItems.length) return false;

            var i;
            for (i = 0; i < orderedProjectItems.length; i++) {
                var clip = clips[i];
                if (!clip || !clip.projectItem) return false;

                var actualId = String(clip.projectItem.nodeId || "");
                var expectedId = String(orderedProjectItems[i].nodeId || "");
                if (!actualId || !expectedId || actualId !== expectedId) return false;
            }
            return true;
        } catch (errorObject) {
            return false;
        }
    }

    function findLegacyVariantSequence(variantNumber, orderDigits, orderedProjectItems) {
        var sequences = app.project.sequences;
        var count = getCollectionCount(sequences);
        var suffix = "_" + variantNumber + "_" + orderDigits;
        var i;

        for (i = 0; i < count; i++) {
            var candidate = sequences[i];
            if (!candidate || !candidate.name) continue;

            var candidateName = String(candidate.name);
            if (candidateName.indexOf("AUTO_") !== 0) continue;
            if (candidateName.length < suffix.length ||
                candidateName.substr(candidateName.length - suffix.length) !== suffix) {
                continue;
            }

            if (sequenceMatchesOrderedItems(candidate, orderedProjectItems)) {
                return candidate;
            }
        }
        return null;
    }

    function adoptLegacyVariant(sequence, newName, outputBin) {
        if (!sequence) return;
        try { sequence.name = newName; } catch (ignored) {}
        try {
            if (sequence.projectItem) {
                sequence.projectItem.name = newName;
                sequence.projectItem.moveBin(outputBin);
            }
        } catch (ignoredMove) {}
    }

    function isSuccessfulEncoderReturn(value) {
        // ExtendScript documentation says encodeSequence returns a job ID string
        // (or 0 on failure). Do not treat boolean true as a job ID.
        var valueType = typeof value;
        if (valueType !== "string" && valueType !== "number") return false;
        var text = String(value);
        return text.length > 0 && text !== "0";
    }

    try {
        if (typeof app === "undefined" || !app.project) {
            alert("Открой проект Premiere Pro и запусти скрипт ещё раз.");
            return;
        }

        var selectedItems = app.getCurrentProjectViewSelection();
        if (!selectedItems || selectedItems.length < MIN_SEGMENTS || selectedItems.length > MAX_SEGMENTS) {
            alert(
                "Выдели ровно 3 или 4 готовые Nest-секвенции в Project Panel.\n\n" +
                "Не выделяй мастер-секвенцию или исходные видеофайлы."
            );
            return;
        }

        var sourceItems = [];
        var i;
        for (i = 0; i < selectedItems.length; i++) {
            var item = selectedItems[i];
            if (!item || typeof item.isSequence !== "function" || !item.isSequence()) {
                alert(
                    "Элемент №" + (i + 1) + " не распознан как Nest-секвенция.\n\n" +
                    "Выдели только вложенные Sequence items в Project Panel."
                );
                return;
            }
            sourceItems.push(item);
        }

        sourceItems.sort(function (first, second) {
            var firstName = String(first.name || "").toLowerCase();
            var secondName = String(second.name || "").toLowerCase();
            if (firstName < secondName) return -1;
            if (firstName > secondName) return 1;
            return 0;
        });

        var permutations = [];
        makePermutations(sourceItems, [], permutations);

        var confirmation =
            "Будет создано вариантов: " + permutations.length + "\n\n" +
            "Nest-блоки будут переставлены в алфавитном порядке имён.\n" +
            "Существующие варианты с теми же исходными Nest будут повторно использованы,\n" +
            "а не созданы заново.\n\nПродолжить?";
        if (!confirm(confirmation, false, "Premiere Pro Sequence Variant Renderer")) return;

        var presetFile = choosePresetFile();
        if (!presetFile || !presetFile.exists) return;

        var parentFolder = getOutputParentFolder();
        if (!parentFolder || !parentFolder.exists) return;

        var runTag = makeRunTag();
        var outputFolder = new Folder(parentFolder.fsName + "/" + OUTPUT_PREFIX + runTag);
        if (!outputFolder.create()) {
            alert("Не удалось создать папку:\n" + outputFolder.fsName);
            return;
        }

        var outputBin = findOrCreateOutputBin();
        if (!outputBin) {
            alert("Не удалось найти или создать Bin для вариантов.");
            return;
        }

        var sourceSignature = makeSourceSignature(sourceItems);
        var manifest = new File(outputFolder.fsName + "/variants.txt");
        manifest.encoding = "UTF-8";
        if (!manifest.open("w")) {
            alert("Не удалось создать файл манифеста:\n" + manifest.fsName);
            return;
        }

        manifest.writeln("Premiere Pro Sequence Variant Renderer");
        manifest.writeln("Run: " + runTag);
        manifest.writeln("Source signature: " + sourceSignature);
        manifest.writeln("Output bin: " + BIN_NAME);
        manifest.writeln("Preset: " + presetFile.fsName);
        manifest.writeln("Source Nest sequences (alphabetical order):");
        for (i = 0; i < sourceItems.length; i++) {
            manifest.writeln((i + 1) + " = " + sourceItems[i].name);
        }
        manifest.writeln("");
        manifest.writeln("Variants:");

        var variantRecords = [];
        var createdCount = 0;
        var reusedCount = 0;
        var failedCount = 0;

        // First create/find every variant. No AME job is submitted in this loop.
        for (i = 0; i < permutations.length; i++) {
            var orderDigits = "";
            var orderedProjectItems = [];
            var j;

            for (j = 0; j < permutations[i].length; j++) {
                var sourceIndex = -1;
                var k;
                for (k = 0; k < sourceItems.length; k++) {
                    if (sourceItems[k] === permutations[i][j]) {
                        sourceIndex = k;
                        break;
                    }
                }
                if (sourceIndex < 0) {
                    orderDigits = "INVALID";
                    break;
                }
                orderDigits += String(sourceIndex + 1);
                orderedProjectItems.push(permutations[i][j]);
            }

            if (orderDigits === "INVALID") {
                failedCount++;
                writeManifestLine(manifest, "FAILED: source mapping");
                continue;
            }

            var variantNumber = pad(i + 1, 3);
            var sequenceName = "VAR_" + sourceSignature + "_" + variantNumber + "_" + orderDigits;
            var outputFile = new File(
                outputFolder.fsName + "/" + variantNumber + "_" + orderDigits + "." + OUTPUT_EXTENSION
            );

            var sequence = findSequenceByName(sequenceName);
            var isExisting = false;
            var migratedLegacy = false;

            if (!sequence) {
                // Migrate sequences created by earlier timestamp-based versions.
                // Reuse only when their actual nested clip ProjectItem IDs match this exact order.
                sequence = findLegacyVariantSequence(variantNumber, orderDigits, orderedProjectItems);
                if (sequence) {
                    migratedLegacy = true;
                    adoptLegacyVariant(sequence, sequenceName, outputBin);
                }
            }

            if (sequence) {
                isExisting = true;
                reusedCount++;
                if (migratedLegacy) {
                    writeManifestLine(
                        manifest,
                        variantNumber + "_" + orderDigits + " — REUSED LEGACY VARIANT"
                    );
                }
            } else {
                try {
                    sequence = app.project.createNewSequenceFromClips(
                        sequenceName,
                        orderedProjectItems,
                        outputBin
                    );
                } catch (createError) {
                    sequence = null;
                    writeManifestLine(
                        manifest,
                        variantNumber + "_" + orderDigits + " — CREATE FAILED: " + getErrorText(createError)
                    );
                }

                if (sequence) {
                    createdCount++;
                } else {
                    failedCount++;
                    continue;
                }
            }

            variantRecords.push({
                sequence: sequence,
                sequenceName: sequenceName,
                outputFile: outputFile,
                orderDigits: orderDigits,
                variantNumber: variantNumber,
                reused: isExisting
            });
        }

        // Save newly-created sequences before asking AME to load them from the project.
        var saveResult;
        try {
            saveResult = app.project.save();
        } catch (saveError) {
            alert(
                "Не удалось сохранить проект с вариантами.\n\n" +
                getErrorText(saveError) +
                "\n\nЗадания в Media Encoder не отправлялись."
            );
            return;
        }

        var encoderLaunchResult = null;
        var encoderReady = false;
        try {
            encoderLaunchResult = app.encoder.launchEncoder();
            encoderReady = (encoderLaunchResult === 0 || encoderLaunchResult === true);
        } catch (encoderLaunchError) {
            encoderReady = false;
            writeManifestLine(manifest, "AME LAUNCH ERROR: " + getErrorText(encoderLaunchError));
        }

        if (encoderReady) {
            // AME startup is asynchronous on some systems; give it time to initialize.
            try { $.sleep(2500); } catch (ignored) {}
        }

        var queueEventIds = [];
        var queueErrorEvents = [];
        var eventBindingReady = false;

        function onEncoderJobQueued(jobID) {
            queueEventIds.push(String(jobID));
            try { app.setSDKEventMessage("AME confirmed queued job: " + jobID, "info"); } catch (ignored) {}
        }

        function onEncoderJobError(jobID, errorMessage) {
            queueErrorEvents.push(String(jobID) + ": " + String(errorMessage));
            try { app.setSDKEventMessage("AME job error " + jobID + ": " + errorMessage, "error"); } catch (ignored) {}
        }

        try {
            app.encoder.bind("onEncoderJobQueued", onEncoderJobQueued);
            app.encoder.bind("onEncoderJobError", onEncoderJobError);
            eventBindingReady = true;
        } catch (bindError) {
            writeManifestLine(manifest, "AME EVENT BIND WARNING: " + getErrorText(bindError));
        }

        var jobIdCount = 0;
        var notQueuedCount = 0;
        var rawReturnValues = [];

        if (encoderReady) {
            for (i = 0; i < variantRecords.length; i++) {
                var record = variantRecords[i];
                var jobId = 0;
                var extension = OUTPUT_EXTENSION;

                try {
                    if (record.sequence.getExportFileExtension) {
                        var detectedExtension = record.sequence.getExportFileExtension(presetFile.fsName);
                        if (detectedExtension) extension = String(detectedExtension).replace(/^\./, "");
                    }
                } catch (extensionError) {}

                record.outputFile = new File(
                    outputFolder.fsName + "/" + record.variantNumber + "_" + record.orderDigits + "." + extension
                );

                try {
                    jobId = app.encoder.encodeSequence(
                        record.sequence,
                        record.outputFile.fsName,
                        presetFile.fsName,
                        0,
                        0
                    );
                } catch (encodeError) {
                    jobId = 0;
                    record.encodeError = getErrorText(encodeError);
                }

                rawReturnValues.push(
                    record.variantNumber + "_" + record.orderDigits +
                    ": value=" + String(jobId) + ", type=" + (typeof jobId)
                );

                if (isSuccessfulEncoderReturn(jobId)) {
                    record.jobId = String(jobId);
                    jobIdCount++;
                    writeManifestLine(
                        manifest,
                        record.variantNumber + "_" + record.orderDigits + " — JOB_ID " + record.jobId
                    );
                } else {
                    notQueuedCount++;
                    writeManifestLine(
                        manifest,
                        record.variantNumber + "_" + record.orderDigits +
                        " — NO JOB ID (value=" + String(jobId) + ", type=" + (typeof jobId) + ")" +
                        (record.encodeError ? ", error=" + record.encodeError : "")
                    );
                }
            }
        } else {
            notQueuedCount = variantRecords.length;
            writeManifestLine(
                manifest,
                "AME NOT READY; launchEncoder returned: " + String(encoderLaunchResult)
            );
        }

        var batchStarted = false;
        var batchResult = null;
        if (jobIdCount > 0) {
            try {
                batchResult = app.encoder.startBatch();
                batchStarted = (batchResult === 0 || batchResult === true);
            } catch (batchError) {
                writeManifestLine(manifest, "START BATCH ERROR: " + getErrorText(batchError));
            }
        }

        writeManifestLine(manifest, "");
        writeManifestLine(manifest, "Sequences created this run: " + createdCount);
        writeManifestLine(manifest, "Sequences reused from previous run: " + reusedCount);
        writeManifestLine(manifest, "Job IDs returned by encodeSequence: " + jobIdCount);
        writeManifestLine(manifest, "AME queue events observed during script: " + queueEventIds.length);
        writeManifestLine(manifest, "AME job error events observed: " + queueErrorEvents.length);
        writeManifestLine(manifest, "Jobs without a valid ID: " + notQueuedCount);
        writeManifestLine(manifest, "startBatch return: " + String(batchResult));
        writeManifestLine(manifest, "");
        writeManifestLine(manifest, "Raw encodeSequence returns:");
        for (i = 0; i < rawReturnValues.length; i++) writeManifestLine(manifest, rawReturnValues[i]);
        for (i = 0; i < queueErrorEvents.length; i++) writeManifestLine(manifest, "AME ERROR EVENT: " + queueErrorEvents[i]);

        var summary =
            "Готово.\n\n" +
            "Всего вариантов: " + permutations.length + "\n" +
            "Новых секвенций создано: " + createdCount + "\n" +
            "Существующих секвенций повторно использовано: " + reusedCount + "\n" +
            "AME вернул корректные Job ID: " + jobIdCount + "\n" +
            "Событий добавления в очередь получено: " + queueEventIds.length + "\n" +
            "Без подтверждённого Job ID: " + notQueuedCount + "\n\n" +
            "Папка экспорта: " + outputFolder.fsName + "\n" +
            "Bin проекта: " + BIN_NAME + "\n\n";

        if (jobIdCount > 0 && queueEventIds.length > 0) {
            summary += "AME сообщил о добавлении заданий в очередь.";
        } else if (jobIdCount > 0) {
            summary +=
                "API вернул Job ID, но событие добавления в очередь не получено.\n" +
                "Проверь панель Queue в AME. Не запускай скрипт повторно, пока не проверим очередь.";
        } else {
            summary +=
                "Media Encoder не подтвердил ни одного задания.\n" +
                "Открой файл variants.txt — в нём сохранены фактические типы и значения ответов API.";
        }

        if (!eventBindingReady) summary += "\nПодписка на события AME недоступна.";
        if (jobIdCount > 0 && !batchStarted) summary += "\nАвтозапуск очереди не подтвердился (startBatch: " + String(batchResult) + ").";
        if (failedCount > 0) summary += "\nОшибок создания секвенций: " + failedCount + ".";

        alert(summary);

    } catch (fatalError) {
        alert("Критическая ошибка скрипта:\n" + getErrorText(fatalError));
    }
})();
