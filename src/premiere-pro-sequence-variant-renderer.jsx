#target premierepro

/*
    Premiere Pro Sequence Variant Renderer
    Generate every ordering of 3 or 4 selected Nest sequences and
    queue each generated parent sequence in Adobe Media Encoder.
    Each Nest is inserted as one intact nested clip; its internal edit is not unpacked.

    Requirements:
    - An open Premiere Pro project.
    - 3 or 4 selected Nest sequence items in the Project panel.
    - Adobe Media Encoder installed.
    - An Adobe Media Encoder .epr preset for H.264/MP4 output.

    This script uses Premiere Pro's ExtendScript API. It is not an official
    Adobe product and has not yet been runtime-tested across Premiere versions.
*/

(function () {
    var MIN_SEGMENTS = 3;
    var MAX_SEGMENTS = 4;
    var OUTPUT_EXTENSION = "mp4";

    function pad(number, width) {
        var value = String(number);
        while (value.length < width) {
            value = "0" + value;
        }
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
            if (errorObject.line) {
                message += " (line " + errorObject.line + ")";
            }
            return message;
        } catch (ignored) {
            return "Unknown error";
        }
    }

    function writeManifestLine(manifestFile, line) {
        if (manifestFile.open("a")) {
            manifestFile.writeln(line);
            manifestFile.close();
        }
    }

    function getSourceIndex(sourceItem, sourceItems) {
        var index;
        for (index = 0; index < sourceItems.length; index++) {
            if (sourceItems[index] === sourceItem) {
                return index;
            }
        }
        return -1;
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

        // Use a predictable order: rename sequences with prefixes such as 01_, 02_, 03_.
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
            "Сегменты будут расположены в алфавитном порядке исходных имён.\n" +
            "Скрипт создаст новые секвенции, вставит Nest-блоки в указанном порядке и отправит их на экспорт в Adobe Media Encoder.\n\n" +
            "Продолжить?";
        if (!confirm(confirmation, false, "Premiere Pro Sequence Variant Renderer")) {
            return;
        }

        var presetFile = File.openDialog(
            "Выбери .epr preset Adobe Media Encoder для H.264/MP4.",
            "*.epr"
        );
        if (!presetFile) {
            return;
        }

        var parentFolder = Folder.selectDialog(
            "Выбери папку, внутри которой создать папку с результатами"
        );
        if (!parentFolder) {
            return;
        }

        var runTag = makeRunTag();
        var outputFolder = new Folder(parentFolder.fsName + "/Sequence_Permutations_" + runTag);
        if (!outputFolder.create()) {
            alert("Не удалось создать папку:\n" + outputFolder.fsName);
            return;
        }

        var outputBin = null;
        try {
            outputBin = app.project.rootItem.createBin("AUTO_Permutations_" + runTag);
        } catch (binError) {
            outputBin = null;
        }

        var manifest = new File(outputFolder.fsName + "/variants.txt");
        manifest.encoding = "UTF-8";
        if (!manifest.open("w")) {
            alert("Не удалось создать файл манифеста:\n" + manifest.fsName);
            return;
        }

        manifest.writeln("Premiere Pro Sequence Variant Renderer");
        manifest.writeln("Run: " + runTag);
        manifest.writeln("Source Nest sequences (sorted alphabetically by name):");
        for (i = 0; i < sourceItems.length; i++) {
            manifest.writeln((i + 1) + " = " + sourceItems[i].name);
        }
        manifest.writeln("");
        manifest.writeln("Variants:");
        manifest.close();

        var createdCount = 0;
        var queuedCount = 0;
        var failedCount = 0;
        var failedMessages = [];
        var encoderReady = false;

        try {
            var encoderLaunchResult = app.encoder.launchEncoder();
            if (encoderLaunchResult === true || encoderLaunchResult === 0) {
                encoderReady = true;
            } else {
                failedMessages.push(
                    "Adobe Media Encoder не подтвердил запуск (код: " + encoderLaunchResult + ")."
                );
            }
        } catch (encoderLaunchError) {
            failedMessages.push(
                "Не удалось запустить Adobe Media Encoder: " + getErrorText(encoderLaunchError)
            );
        }

        for (i = 0; i < permutations.length; i++) {
            var orderDigits = "";
            var orderedProjectItems = [];
            var j;

            for (j = 0; j < permutations[i].length; j++) {
                var sourceIndex = getSourceIndex(permutations[i][j], sourceItems);
                if (sourceIndex < 0) {
                    orderDigits = "INVALID";
                    break;
                }
                orderDigits += String(sourceIndex + 1);
                orderedProjectItems.push(permutations[i][j]);
            }

            var variantNumber = pad(i + 1, 3);
            if (orderDigits === "INVALID") {
                failedCount++;
                writeManifestLine(manifest, variantNumber + " — FAILED: source mapping");
                continue;
            }

            var sequenceName = "AUTO_" + runTag + "_" + variantNumber + "_" + orderDigits;
            var newSequence = null;

            try {
                if (outputBin) {
                    newSequence = app.project.createNewSequenceFromClips(
                        sequenceName,
                        orderedProjectItems,
                        outputBin
                    );
                } else {
                    newSequence = app.project.createNewSequenceFromClips(
                        sequenceName,
                        orderedProjectItems
                    );
                }
            } catch (createError) {
                failedMessages.push(
                    sequenceName + ": ошибка создания секвенции — " + getErrorText(createError)
                );
            }

            if (!newSequence) {
                failedCount++;
                writeManifestLine(
                    manifest,
                    variantNumber + "_" + orderDigits + " — FAILED: sequence creation"
                );
                continue;
            }

            createdCount++;
            var outputFile = new File(
                outputFolder.fsName + "/" + variantNumber + "_" + orderDigits + "." + OUTPUT_EXTENSION
            );
            var jobId = 0;

            if (encoderReady) {
                try {
                    // workArea=0 exports the entire sequence; removeUponCompletion=0 keeps the AME job.
                    jobId = app.encoder.encodeSequence(
                        newSequence,
                        outputFile.fsName,
                        presetFile.fsName,
                        0,
                        0
                    );
                } catch (encodeError) {
                    failedMessages.push(
                        sequenceName + ": ошибка добавления в очередь — " + getErrorText(encodeError)
                    );
                    jobId = 0;
                }
            }

            if (jobId && jobId !== "0") {
                queuedCount++;
                writeManifestLine(manifest, variantNumber + "_" + orderDigits + " — QUEUED");
            } else {
                failedCount++;
                writeManifestLine(manifest, variantNumber + "_" + orderDigits + " — NOT QUEUED");
            }
        }

        try {
            app.project.save();
        } catch (saveError) {
            failedMessages.push("Не удалось автоматически сохранить проект: " + getErrorText(saveError));
        }

        var batchStarted = false;
        if (queuedCount > 0) {
            try {
                app.encoder.startBatch();
                batchStarted = true;
            } catch (batchError) {
                failedMessages.push(
                    "Не удалось запустить очередь Adobe Media Encoder: " + getErrorText(batchError)
                );
            }
        }

        writeManifestLine(manifest, "");
        writeManifestLine(manifest, "Sequences created: " + createdCount);
        writeManifestLine(manifest, "Render jobs queued: " + queuedCount);
        writeManifestLine(manifest, "Failures / not queued: " + failedCount);

        var summary =
            "Готово.\n\n" +
            "Всего вариантов: " + permutations.length + "\n" +
            "Создано секвенций: " + createdCount + "\n" +
            "Поставлено в очередь AME: " + queuedCount + "\n" +
            "Ошибок / не добавлено в очередь: " + failedCount + "\n\n" +
            "Папка экспорта:\n" + outputFolder.fsName + "\n\n" +
            "Секвенции находятся в bin AUTO_Permutations_" + runTag + ".";

        if (queuedCount > 0 && batchStarted) {
            summary += "\n\nОчередь Adobe Media Encoder запущена.";
        } else if (queuedCount > 0) {
            summary += "\n\nЗадачи добавлены в очередь, но автоматический запуск не подтвердился. Проверь AME.";
        } else {
            summary += "\n\nРендеры не попали в очередь. Проверь установленный AME и выбранный .epr preset.";
        }

        if (failedMessages.length > 0) {
            summary += "\n\nПодробности:\n" + failedMessages.join("\n");
        }

        alert(summary);

    } catch (fatalError) {
        alert("Критическая ошибка скрипта:\n" + getErrorText(fatalError));
    }
})();
