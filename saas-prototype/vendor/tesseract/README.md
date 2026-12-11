# Tesseract (vendored for Show Mode "Scan the slab")

Open-source text recognition (Apache-2.0, see LICENSE) that runs entirely in the phone's browser.
The slab photo is read on the device and is never uploaded. These files load only when the
owner taps "Scan the slab label" in Show Mode.

- tesseract.min.js, worker.min.js: tesseract.js 5.1.1 (npm)
- core/: tesseract.js-core 5.1.1 (LSTM builds, with and without SIMD)
- lang/eng.traineddata.gz: @tesseract.js-data/eng 1.0.0, 4.0.0_best_int

To update: install the same packages from npm and copy the same files. Do not load these from a CDN.
