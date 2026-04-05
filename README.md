# InterHack: Interview Practice Assistant

Visible Ubuntu desktop app for interview practice with voice transcription and OpenAI-powered answer drafting.

## Built-in Privacy Mode
InterHack now includes a safe, visible Privacy Mode for demos and calls.

1. Launch the app or HUD normally.
2. Turn on `Privacy Mode` inside the app.
3. If Electron reports that the app is actively being captured, the app auto-hides instead of showing sensitive content.
4. Use `Ctrl+Shift+H` / `Cmd+Shift+H` to restore the app after you stop sharing, or turn Privacy Mode off to bring it back immediately.

Note: capture detection depends on the OS and compositor. On Linux calls, the OBS projector workflow below is still the most reliable way to control exactly what others can see.

## Recommended: OBS Safe Share
For current Chrome builds on Ubuntu/X11, browser screen-share capture can bypass per-window X11 hiding hooks. The reliable workflow is to use OBS and share an OBS projector window instead of sharing your raw desktop.

1. Start the OBS-safe workflow:
   ```bash
   ./launch_obs_mode.sh
   ```
   Or:
   ```bash
   npm run start:obs
   ```

2. In OBS, create a scene that captures only what interviewers should see:
   - your browser window
   - your IDE/editor
   - your terminal

3. Do **not** add a `Display Capture` source for your entire desktop.

4. Right-click the OBS preview and choose `Windowed Projector (Preview)`.

5. Share that projector window in Meet/Zoom/Teams.

This keeps the InterHack HUD visible on your machine while excluding it from the shared feed.

## Legacy X11 Capture Experiment
An older `LD_PRELOAD`-based X11 capture hook is still present in the repo for local experimentation, but it is not the recommended workflow and should not be relied on for calls or demos.

1. Ensure the stealth module is built:
   ```bash
   cd src/hide && make
   ```

2. Launch your browser using the provided wrapper script:
   ```bash
   ./launch_secure_browser.sh
   ```
   Or manually: `LD_PRELOAD=./src/hide/libx11hide.so google-chrome`

If your browser happens to use an X11 capture path that the hook can intercept, InterHack windows may appear blacked out in the capture stream. On modern Chrome builds, this is often bypassed, which is why OBS is the primary recommendation.
