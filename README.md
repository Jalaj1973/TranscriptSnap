# TranscriptSnap 0.6 · English hybrid captions

Reload the existing dist directory in chrome://extensions or load it unpacked with Developer mode enabled. Open the popup on a playing tab and choose Start listening. Refine with Whisper is on by default. Turn it off before starting to save CPU and memory. No account, subscription, key, site scripting, microphone, model download or cloud inference is required.

Listening continues after the popup closes. Reopen it to stop and wait for Finished before saving. The REC badge shows capture. The extension hears everything in the selected tab, including ads. Protected media may be silent. Save before clearing, starting again or closing Chrome. Timecodes are approximate and relative to recording start.

The streaming Zipformer recognizer receives 64 ms frames of mono audio and posts partial words. Pauses or the utterance limit end each segment. Eligible segments of at least three words get a separate local Whisper Tiny English q8 pass. The extension keeps at most two refinement jobs, skips overloaded or silent segments and checks for repetition and disagreement before accepting a revision. These checks cannot guarantee accuracy. Names and overlapping speakers need review. Stopping releases tab audio and lets pending text finish.

The build compresses packaged models and runtimes. Workers decompress them on demand. Disk size differs from runtime memory. The Whisper worker starts only for eligible speech and exits when the session ends.

## Development

Run npm ci and npm run build. Install Playwright Chromium with npx playwright install chromium --no-shell for npm test. The offline smoke test checks the first interim result, a completed refinement, English word errors, and release of the captured tab. node check-video.mjs is a separate online test of the public geography video. It saves temporary player crops for manual verification, outside the shipped extension. The extension only receives sound.

Model sources are listed in public/NOTICE.txt. The build uses local streaming, models/Xenova/whisper-tiny.en and vendor files.

The local audio fixture is excluded from Git. Run `npx vitest run` for unit tests. For the optional browser test, build first and supply a WAV recording of “The weather is beautiful today. Let's go for a walk in the park.” with `node smoke.mjs /path/to/sample.wav`. Alternatively, save the sample as `tests/voice.wav` before running `npm test`.
