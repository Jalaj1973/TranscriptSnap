# TranscriptSnap

Get live English captions from a Chrome tab and save the transcript as TXT, Markdown, or SRT. Audio stays on the device. The extension bundles its models and runs without an account or cloud inference.

![TranscriptSnap after an offline caption test](docs/captions.png)

## Build and install

1. Install Node.js 20 or later and run `npm ci` in the project directory.
2. Run `npm run build` to create `dist`.
3. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `dist`.
4. Play a tab, open TranscriptSnap, and choose **Start listening**. Leave **Refine with Whisper** enabled for a second transcription pass.

## Local benchmark

On an Apple M3, the first partial caption appeared a median of **586 ms** after playback began across 10 offline Chromium runs. Observed times ranged from 468 to 941 ms. Capture was already running. Polling at 100 ms intervals measures when the first draft is observed, including drafts that later change.

Each run used the same 3.98 second English clip. Nine final transcripts matched all 13 reference words after normalization. One had an extra word. These results describe a single clip and do not predict accuracy for other speakers or recordings.

To repeat the procedure, provide a local recording as described below and run `node smoke.mjs` ten times. Each run uses a fresh session, disables networking before transcription, and checks that capture stops. Different recordings and devices will produce different results.

## Audio pipeline

```text
Tab capture → AudioWorklet → Zipformer worker → Live draft
                                    ↓
                             Segment boundary
                                    ↓
                        Optional Whisper worker → Reviewed captions
```

Listening continues after the popup closes. Reopen it to stop and wait for Finished before saving. The REC badge shows capture. The extension hears everything in the selected tab, including ads. Protected media may be silent. Save before clearing, starting again or closing Chrome. Timecodes are approximate and relative to recording start.

The streaming Zipformer recognizer receives 64 ms frames of mono audio and posts partial words. Pauses or the utterance limit end each segment. Eligible segments of at least three words get a separate local Whisper Tiny English q8 pass. The extension keeps at most two refinement jobs, skips overloaded or silent segments and checks for repetition and disagreement before accepting a revision. These checks cannot guarantee accuracy. Names and overlapping speakers need review. Stopping releases tab audio and lets pending text finish.

The build compresses packaged models and runtimes. Workers decompress them on demand. Disk size differs from runtime memory. The Whisper worker starts only for eligible speech and exits when the session ends.

## Development

Run npm ci and npm run build. Install Playwright Chromium with npx playwright install chromium --no-shell for npm test. The offline smoke test checks the first interim result, a completed refinement, English word errors, and release of the captured tab. node check-video.mjs is a separate online test of the public geography video. It saves temporary player crops for manual verification, outside the shipped extension. The extension only receives sound.

Model sources are listed in public/NOTICE.txt. The build uses local streaming, models/Xenova/whisper-tiny.en and vendor files.

The local audio fixture is excluded from Git. Run `npx vitest run` for unit tests. For the optional browser test, build first and supply a WAV recording of “The weather is beautiful today. Let's go for a walk in the park.” with `node smoke.mjs /path/to/sample.wav`. Alternatively, save the sample as `tests/voice.wav` before running `npm test`.
