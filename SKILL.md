---
name: pixel-loop-skill
description: Redraw a supplied illustration or an original scene as limited-palette pixel art with deliberate local animation. Use for 像素画重绘、无缝动图、像素风动态壁纸, editable JavaScript pixel scenes, GIF loops or integer-scaled video exports.
---

# Pixel Loop

Work from the supplied reference or brief. Deliver editable drawing code and a viewable result. The bundled Node tools handle indexed colour, animation timing, review and encoding. The visual design still comes from drawing the scene.

## Choose a grid

- Inspect the whole reference first. Record the subject's silhouette, pose, horizon, direction of light, negative space and the landmarks a viewer would notice if misplaced.
- Preserve the composition. If a requested aspect ratio cuts a focal detail, keep a full-frame version and compose a separate crop. Avoid scaling the two axes independently.
- Pick a grid large enough for the smallest expressive feature. As a starting point, use 240–400 pixels on the long edge, 12 fps and a five-second period. Honour specific sizes, colours and timing from the user.
- Assign small colour ramps to light, shadow and local materials. Reserve a few inks for accents. Review the silhouette and value grouping at 1× before drawing one-pixel details.

## Draw an editable scene

Create a trusted CommonJS module in the project. See [drawing tools](references/drawing.md) for the contract, path coordinates and sample, or [the animated lighthouse](examples/lighthouse.cjs) for a full standalone scene. If importing the helper, copy scripts/pixels.cjs and scripts/codecs.cjs together into the project. Keep scene paths relative so another user can rebuild it.

Draw from the back forward. Cache static elements. Reconstruct major masses, then draw the boundaries and highlights at native resolution. For a reference redraw, map measured landmarks to the grid and check proportions against the reference. Preserve the expression, hands, important props and lettering where they matter. Use dither selectively in soft transitions, leaving faces and hard silhouettes legible.

## Animate local changes

Anchor moving parts to the drawing. Vary the amplitude and timing along a strand, fin or branch. Separate the rhythm of near and far layers, and let the eye rest on still areas. For refractive objects, sample a snapshot of the layers behind them.

Render each frame as a pure function of its index. Use integer cycles over the loop and wrap with a positive modulo. Seed random layouts once, or regenerate them from the same seed. Keep the palette fixed. Avoid feedback from the preceding frame. Draw indices 0 through N−1 and use N only as a check. For particles leaving the view, hide the reset behind an occluder or outside the crop.

## Inspect, refine and export

Use Node.js 22.15 or newer. The --scale option enlarges the GIF, keeping the PNG at native resolution. Run the tools with paths relative to the skill directory or use absolute paths. Run only trusted scene files because they execute Node code. Write outputs to the user's project.

```sh
node scripts/review.cjs examples/lighthouse.cjs review.png
node scripts/render.cjs examples/lighthouse.cjs --out out --scale 4
```

1. Inspect the review sheet, then enlarge the face or focal detail and check contact points and overlapping edges. Compare the final-to-first change count to typical steps. Equal frames at N and 0 alone cannot prove a natural seam.
2. Correct visible defects and render again to a new path. Check the animation at playback size. Verify duration, palette, looping, and exported dimensions. Check any video with ffprobe when available.
3. To add H.264 video, pass `--video-scale 8` for the 240×135 example, giving 1920×1080. Use integer scaling and an even encoded size. The video is silent. Add sound separately only where appropriate.
4. Return the art, editable source and relevant decisions about framing, timing or changed details. Keep reference assets separate from reusable tools. A request to make a video does not by itself request posting it.
