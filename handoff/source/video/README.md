# Showcase video source (Remotion)

`src/Showcase.tsx` is the whole 60-second video: six scenes, captions, and the pipeline animation.

The real footage comes from the Playwright screen recordings in `../../evidence/recordings/`. Convert them before rendering:

```bash
# widget: Playwright drew the 400x600 viewport in the top-left of an 800x1200 canvas, so crop it
ffmpeg -i ../../evidence/recordings/widget-walkthrough.webm -vf "crop=400:600:0:0,scale=800:1200:flags=lanczos" -c:v libx264 -crf 16 -pix_fmt yuv420p -r 30 public/widget.mp4
ffmpeg -i ../../evidence/recordings/dashboard-walkthrough.webm -c:v libx264 -crf 18 -pix_fmt yuv420p -r 30 public/dash.mp4
npm install
npm run render
```

`remotion.config.ts` points Remotion at the system Chrome (`/usr/bin/google-chrome`). Change or remove that line on your machine. The `startFrom` and `from` values in `Dash` and `Chat` are timestamps in those recordings. Re-check them if you re-record.
