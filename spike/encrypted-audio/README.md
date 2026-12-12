# Encrypted audio spike

Proves the idea: audio is AES-128 encrypted HLS, stored anywhere (local or IPFS), and
the only way to play it is to get the key from the platform, which costs a token and
is logged by the server.

## Run locally (no Pinata needed)

    node encode.mjs ~/some-track.mp3 my-track
    node server.mjs
    # open http://localhost:8787/?track=my-track

Each play logs a key release in the terminal and in `streams.json`; the demo user has
5 tokens, then the key endpoint returns 402.

## Encrypt in the browser (no ffmpeg)

    node server.mjs
    # open http://localhost:8787/maker, pick an MP3, press the button
    # then open the link it prints

`mp3-hls.js` cuts the MP3 at frame boundaries (no re-encode), encrypts each segment with
AES-128-CBC (random IV per segment, via WebCrypto) and writes the playlist. Only ciphertext
and the key leave the page. `node test.mjs <file.mp3> <trackId>` runs the same module in Node.

MP3 only for now. wav/flac would need encoding first (ffmpeg.wasm is the fallback).

## Storage is swappable

The output is just a folder of files (`out/<trackId>/`). Pin it anywhere that speaks IPFS:
your own Kubo node (`ipfs add -r out/<trackId>`), or any pinning service. `upload.mjs` is
one example (Pinata); nothing else in the spike depends on it.

## Run from IPFS (Pinata example)

    PINATA_JWT=... PINATA_GATEWAY=xxx.mypinata.cloud node upload.mjs my-track
    # open the "Test it" URL it prints

The playlist and segments live on IPFS; the key never does.

## What to check

- The "fetch a segment directly" button shows ciphertext (not 0x47).
- Playback works, and the server logs exactly one key release per play.
- Seeking and replaying: note how many key requests hls.js makes.
- First-byte latency from the gateway versus local.

Not production: key endpoint has no auth, tokens are in memory, key IV is the segment
index, and key storage is a JSON file.
