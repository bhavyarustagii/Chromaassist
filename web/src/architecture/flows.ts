import type { TraceKey } from './pixelTrace'

export type Zone = 'person' | 'camera' | 'browser' | 'gpu' | 'screen' | 'server' | 'storage'

export const ZONES: Record<Zone, { label: string; colour: string }> = {
  person: { label: 'You', colour: '#f0e442' },
  camera: { label: 'Camera hardware', colour: '#e69f00' },
  browser: { label: 'Browser (JavaScript)', colour: '#56b4e9' },
  gpu: { label: 'Graphics card (GPU)', colour: '#cc79a7' },
  screen: { label: 'Screen', colour: '#009e73' },
  server: { label: 'API server', colour: '#d55e00' },
  storage: { label: 'Database on disk', colour: '#0072b2' },
}

export interface FlowNode {
  id: string
  label: string
  sub: string
  zone: Zone
  x: number
  y: number
}

export interface FlowEdge {
  from: string
  to: string
  label?: string
  dashed?: boolean
}

/** What the side panel shows next to the step text. */
export type Panel = 'pixel' | 'naming' | 'staircase' | 'none'

export interface FlowStep {
  id: string
  /** The node this step happens in. */
  node: string
  /** The node the packet comes from. It travels along the arrow between the two. Omit when the packet is already here. */
  from?: string
  title: string
  text: string
  /** What goes into this step. */
  input: string
  /** What comes out. Shown on the packet while it travels. */
  output: string
  /** Where it lives in the repository, from the repository root. */
  file: string
  facts?: string[]
  panel?: Panel
  trace?: TraceKey
  /** What the packet looks like: the colour being followed, a plain frame, or a data record. */
  packet?: 'pixel' | 'frame' | 'brightness' | 'record'
}

export interface Flow {
  id: string
  label: string
  summary: string
  width: number
  height: number
  nodes: FlowNode[]
  edges: FlowEdge[]
  steps: FlowStep[]
}

export const NODE_W = 150
export const NODE_H = 64
const C = [20, 210, 400, 590, 780, 970]

const live: Flow = {
  id: 'live',
  label: 'Live recolouring',
  summary: 'From a camera frame to the corrected picture on screen, with the two helper loops that name colours and adjust brightness.',
  width: 1140,
  height: 530,
  nodes: [
    { id: 'sensor', label: 'Webcam sensor', sub: 'light becomes a frame', zone: 'camera', x: C[0], y: 30 },
    { id: 'stream', label: 'Camera stream', sub: 'getUserMedia', zone: 'browser', x: C[1], y: 30 },
    { id: 'video', label: 'Video element', sub: 'hidden, plays the stream', zone: 'browser', x: C[2], y: 30 },
    { id: 'callback', label: 'New-frame signal', sub: 'once per camera frame', zone: 'browser', x: C[3], y: 30 },
    { id: 'upload', label: 'Texture upload', sub: 'frame goes to the GPU', zone: 'gpu', x: C[4], y: 30 },
    { id: 'shader', label: 'Fragment shader', sub: 'runs for every pixel', zone: 'gpu', x: C[5], y: 30 },
    { id: 'profile', label: 'Profile and sliders', sub: 'type, severity, strength', zone: 'browser', x: C[3], y: 165 },
    { id: 'uniforms', label: 'Shader settings', sub: 'matrices and numbers', zone: 'browser', x: C[4], y: 165 },
    { id: 'canvas', label: 'Canvas on screen', sub: 'split view and reticle', zone: 'screen', x: C[5], y: 165 },
    { id: 'meter', label: 'Brightness meter', sub: 'tiny 16x9 copy', zone: 'browser', x: C[2], y: 300 },
    { id: 'auto', label: 'Auto brightness', sub: 'calm, smoothed steps', zone: 'browser', x: C[3], y: 300 },
    { id: 'light', label: 'Brightness setting', sub: 'exposure and contrast', zone: 'browser', x: C[4], y: 300 },
    { id: 'fps', label: 'FPS counter', sub: 'status bar', zone: 'screen', x: C[5], y: 300 },
    { id: 'sample', label: 'Sample at reticle', sub: 'small crop of the video', zone: 'browser', x: C[1], y: 435 },
    { id: 'median', label: 'Median colour', sub: 'plus lighting', zone: 'browser', x: C[2], y: 435 },
    { id: 'name', label: 'Name the colour', sub: 'HSV rules', zone: 'browser', x: C[3], y: 435 },
    { id: 'stable', label: 'Hold steady, speak', sub: '300 ms rule, speech', zone: 'browser', x: C[4], y: 435 },
    { id: 'heard', label: 'You read or hear it', sub: 'label and voice', zone: 'person', x: C[5], y: 435 },
  ],
  edges: [
    { from: 'sensor', to: 'stream' },
    { from: 'stream', to: 'video' },
    { from: 'video', to: 'callback' },
    { from: 'callback', to: 'upload' },
    { from: 'upload', to: 'shader' },
    { from: 'profile', to: 'uniforms' },
    { from: 'uniforms', to: 'shader' },
    { from: 'light', to: 'uniforms' },
    { from: 'shader', to: 'canvas' },
    { from: 'canvas', to: 'fps' },
    { from: 'video', to: 'meter', dashed: true },
    { from: 'meter', to: 'auto' },
    { from: 'auto', to: 'light' },
    { from: 'video', to: 'sample', dashed: true },
    { from: 'sample', to: 'median' },
    { from: 'median', to: 'name' },
    { from: 'name', to: 'stable' },
    { from: 'stable', to: 'heard' },
  ],
  steps: [
    {
      id: 'sensor', node: 'sensor', title: 'The sensor captures a frame', packet: 'pixel',
      text: 'Light from the scene lands on the webcam sensor and becomes a grid of colour values, one frame at a time. The packet you see travelling is one pixel of that frame. Its real colour is the one you pick below, and it keeps its true value at every step.',
      input: 'Light from the room', output: 'A frame: a grid of sRGB pixels', file: 'web/src/camera/CameraSource.ts',
      facts: ['The app asks for 1280 by 720 at 30 frames per second, but the camera decides what it really delivers.'],
    },
    {
      id: 'stream', node: 'stream', from: 'sensor', title: 'The browser opens the camera', packet: 'frame',
      text: 'After you press Start and allow access, the app calls getUserMedia. The browser hands back a MediaStream, a live feed of frames. Nothing is recorded or uploaded.',
      input: 'Your permission, plus the constraints', output: 'A MediaStream', file: 'web/src/hooks/useCamera.ts',
      facts: ['Constraints: width 1280 ideal, height 720 ideal, frame rate 30 ideal, front camera.', 'Needs HTTPS or localhost.'],
    },
    {
      id: 'video', node: 'video', from: 'stream', title: 'The stream plays in a hidden video', packet: 'frame',
      text: 'The stream is attached to a video element as its source. The element is hidden, because the picture you see is drawn separately by the GPU. The video element is only the place frames are decoded.',
      input: 'MediaStream', output: 'Decoded video frames', file: 'web/src/components/LiveStage.tsx',
      facts: ['The same element is also read by the colour-naming and auto-brightness loops, which you can follow in the lanes below.'],
    },
    {
      id: 'callback', node: 'callback', from: 'video', title: 'The renderer is told a new frame is ready', packet: 'frame',
      text: 'The renderer asks the video to call it whenever a new frame has been shown (requestVideoFrameCallback). It then checks the video time: if it has not changed, nothing is uploaded or counted.',
      input: 'Video playback', output: 'A signal per new frame', file: 'web/src/render/VideoRenderer.ts',
      facts: ['Falls back to requestAnimationFrame in browsers without the video-frame signal.', 'The FPS shown counts only frames that carried a new picture.'],
    },
    {
      id: 'upload', node: 'upload', from: 'callback', title: 'The frame is copied to the GPU', packet: 'frame',
      text: 'The frame is uploaded into a GPU texture so every pixel can be processed in parallel. Only changed frames are uploaded. The canvas is never drawn bigger than the camera picture.',
      input: 'One video frame', output: 'A texture on the GPU', file: 'web/src/render/VideoRenderer.ts',
      facts: ['texImage2D when the size changes, texSubImage2D for later frames.'],
    },
    {
      id: 'profile', node: 'profile', title: 'The profile and sliders set the correction', packet: 'record',
      text: 'The Live page loads your saved profile (type and severity) from the account, the server or this device, and lets the sliders change type, severity, strength and the split position. Nothing from this step touches camera frames.',
      input: 'Saved profile, slider values', output: 'A profile: type, severity, strength', file: 'web/src/profile/getProfileRepository.ts',
      facts: ['Signed in: the account profile on the server, with a copy on the device.', 'Otherwise the device only, or an anonymous server profile when the server is configured.'],
    },
    {
      id: 'uniforms', node: 'uniforms', from: 'profile', title: 'The profile becomes shader settings', packet: 'record',
      text: 'shaderParams turns the profile into a 3 by 3 simulation matrix (Machado et al. 2009, scaled by severity), a 3 by 3 shift matrix, and a strength. These are passed to the GPU as uniforms. A profile of type normal, or severity 0, gives strength 0, so the picture is unchanged.',
      input: 'Profile', output: 'uSim, uShift, uStrength', file: 'web/src/core/Recolourer.ts',
      facts: ['Severity is a straight blend from the identity matrix to the severity 1.0 matrix, a shortcut the code says it is not identical to the paper tables.', 'The tritan shift matrix is an untuned assumption.'],
    },
    {
      id: 'decode', node: 'shader', from: 'upload', title: 'Shader: decode sRGB to linear light', packet: 'pixel', trace: 'decode', panel: 'pixel',
      text: 'The shader runs once per pixel. Camera colours are stored with a gamma curve, so the first step undoes it. Colour maths is only correct in linear light.',
      input: 'One pixel, sRGB', output: 'The same pixel in linear light', file: 'web/src/render/shaders.ts',
      facts: ['A pixel left of the split line (the original side) skips all of this and is drawn as it came.'],
    },
    {
      id: 'lighting', node: 'shader', title: 'Shader: apply brightness and contrast', packet: 'pixel', trace: 'light', panel: 'pixel',
      text: 'If exposure or contrast is not neutral, the pixel is scaled by 2 to the power of the exposure and bent around mid-grey by the contrast. This is display-only and happens before the correction, so the correction sees the lit colour.',
      input: 'Linear pixel, exposure, contrast', output: 'Adjusted linear pixel', file: 'web/src/core/lighting.ts',
      facts: ['Skipped when exposure is 0 and contrast is 1.', 'The same function is used for the colour names, so the label matches what you see.'],
    },
    {
      id: 'lost', node: 'shader', title: 'Shader: find the difference they cannot see', packet: 'pixel', trace: 'lost', panel: 'pixel',
      text: 'The simulation matrix gives the colour as someone with this deficiency would see it. Subtracting that from the real colour leaves the part of the colour they lose. It can be negative in some channels, which is normal for a difference.',
      input: 'Linear pixel, uSim', output: 'lost = lin - uSim * lin', file: 'web/src/core/Recolourer.ts',
    },
    {
      id: 'shift', node: 'shader', title: 'Shader: move that difference to colours they can see', packet: 'pixel', trace: 'shift', panel: 'pixel',
      text: 'The lost difference is multiplied by the shift matrix, which sends it into channels the viewer still perceives. For red-green types, the red-channel loss goes into green and blue. Strength scales the whole amount.',
      input: 'lost, uShift, uStrength', output: 'The amount to add back', file: 'web/src/core/Recolourer.ts',
    },
    {
      id: 'corrected', node: 'shader', title: 'Shader: add it back and clamp', packet: 'pixel', trace: 'corrected', panel: 'pixel',
      text: 'The shifted amount is added to the original colour and clamped to the range 0 to 1. This is the corrected colour. It is the formula corrected = clamp(lin + strength * Shift * (lin - Sim * lin)).',
      input: 'Linear pixel, amount to add', output: 'Corrected linear pixel', file: 'web/src/core/Recolourer.ts',
    },
    {
      id: 'simulate', node: 'shader', title: 'Shader: optionally show the viewer’s view', packet: 'pixel', trace: 'simulate', panel: 'pixel',
      text: 'If "simulate view" is on, the result is passed through the simulation matrix once more, so someone without the deficiency can see what the corrected picture looks like to a person who has it. It is off by default.',
      input: 'Corrected pixel, uSim', output: 'What the viewer would see', file: 'web/src/render/shaders.ts',
    },
    {
      id: 'encode', node: 'shader', title: 'Shader: encode back to sRGB', packet: 'pixel', trace: 'encode', panel: 'pixel',
      text: 'The result is converted back to the gamma-encoded form a screen expects and written as the output colour. A thin white line is drawn where the original and corrected halves meet.',
      input: 'Linear pixel', output: 'Final sRGB pixel', file: 'web/src/render/shaders.ts',
    },
    {
      id: 'canvas', node: 'canvas', from: 'shader', title: 'The canvas shows the result', packet: 'pixel', trace: 'encode', panel: 'pixel',
      text: 'Every pixel is written into the canvas in one pass. The left of the split line is the original, the right is corrected. The reticle you aim at a colour is drawn over the top.',
      input: 'Corrected pixels', output: 'The picture you see', file: 'web/src/components/LiveStage.tsx',
      facts: ['The canvas is mirrored when mirror is on, like a bathroom mirror.'],
    },
    {
      id: 'fps', node: 'fps', from: 'canvas', title: 'The FPS counter measures it', packet: 'frame',
      text: 'Each new frame that was drawn is time-stamped. The rate is the number of frames in the last second. The status bar refreshes it twice a second. If your camera delivers only 10 frames a second, this shows 10, because it counts real video frames.',
      input: 'Frame times', output: 'Frames per second', file: 'web/src/render/FpsMeter.ts',
    },
    {
      id: 'meter', node: 'meter', from: 'video', title: 'Helper loop 1: measure scene brightness', packet: 'brightness',
      text: 'When auto brightness is on, twice a second the original video is drawn into a tiny 16 by 9 canvas and its pixels are averaged. That mean brightness (linear luminance) says whether the room is dark or bright.',
      input: 'The original video frame', output: 'Mean linear luminance, 0 to 1', file: 'web/src/render/FrameBrightness.ts',
      facts: ['Every 500 ms.', 'Reads the original video, not the recoloured canvas.'],
    },
    {
      id: 'auto', node: 'auto', from: 'meter', title: 'Auto brightness picks a calm adjustment', packet: 'brightness',
      text: 'The target is a mean brightness of 0.18 (photographic mid-grey). The needed change in stops is worked out, then only 30 percent of the way is taken each time, so the picture does not flicker.',
      input: 'Mean luminance, current exposure', output: 'A new exposure in stops', file: 'web/src/hooks/useAutoExposure.ts',
      facts: ['Changes under 0.01 stops are ignored so React does not re-render for nothing.'],
    },
    {
      id: 'light', node: 'light', from: 'auto', title: 'The brightness setting reaches the shader', packet: 'brightness',
      text: 'The new exposure is stored with the contrast and sent to the shader with the other settings. The next frame is drawn with it. You can also drag the sliders yourself, and the stored values are the same ones.',
      input: 'Exposure in stops, contrast', output: 'Part of the shader settings', file: 'web/src/pages/LivePage.tsx',
    },
    {
      id: 'sample', node: 'sample', from: 'video', title: 'Helper loop 2: sample the colour under the reticle', packet: 'pixel', trace: 'source', panel: 'naming',
      text: 'Ten times a second, a small square around the reticle (4 percent of the shorter video side) is copied from the original video into an 8 by 8 canvas. The original is used because the recoloured picture would give the wrong name.',
      input: 'Original video, reticle position', output: '64 pixels', file: 'web/src/render/VideoSampler.ts',
      facts: ['Every 100 ms.'],
    },
    {
      id: 'median', node: 'median', from: 'sample', title: 'Take the median and apply the lighting', packet: 'pixel', trace: 'source', panel: 'naming',
      text: 'The median of each channel across the 64 pixels ignores specks and noise. The current brightness and contrast are then applied, so the name matches the picture on screen.',
      input: '64 pixels', output: 'One RGB colour, 0 to 255', file: 'web/src/core/sampling.ts',
    },
    {
      id: 'name', node: 'name', from: 'median', title: 'Turn the colour into a name', packet: 'pixel', trace: 'source', panel: 'naming',
      text: 'The colour is converted to hue, saturation and value (OpenCV scale) and checked against rules in order: black, white, grey, brown, then hue ranges for red, orange, yellow and so on, with a nearest-hue fallback.',
      input: 'RGB 0 to 255', output: 'A colour name', file: 'web/src/core/ColourDetector.ts',
      facts: ['The thresholds are in colourConfig.ts and were set by hand, not trained.'],
    },
    {
      id: 'stable', node: 'stable', from: 'name', title: 'Wait until the name is steady, then speak', packet: 'pixel', trace: 'source', panel: 'naming',
      text: 'A name only appears once it has stayed the same for 300 ms, so the label does not flicker as the reticle moves. If speech is on, the name is spoken with the browser’s speech synthesis, which can only start after a click.',
      input: 'A stream of names', output: 'A steady label and swatch', file: 'web/src/hooks/useColourNaming.ts',
      facts: ['Speech is off until you turn it on, and can be muted.'],
    },
    {
      id: 'heard', node: 'heard', from: 'stable', title: 'You read or hear the colour', packet: 'pixel', trace: 'source', panel: 'naming',
      text: 'The label and swatch appear beside the picture, and the voice says the name. The whole loop uses none of the recoloured pixels, so naming works the same whether correction is on or off.',
      input: 'Steady name', output: 'Text and speech', file: 'web/src/components/ColourNamePanel.tsx',
    },
  ],
}

const calibration: Flow = {
  id: 'calibration',
  label: 'Calibration test',
  summary: 'How the colour test turns your answers into a type and a severity, step by step.',
  width: 1140,
  height: 440,
  nodes: [
    { id: 'start', label: 'You start the test', sub: 'Calibrate page', zone: 'person', x: C[0], y: 30 },
    { id: 'session', label: 'Three staircases', sub: 'one each for L, M, S', zone: 'browser', x: C[1], y: 30 },
    { id: 'axis', label: 'Pick an axis', sub: 'random open one', zone: 'browser', x: C[2], y: 30 },
    { id: 'trial', label: 'Build four patches', sub: 'one odd, jittered', zone: 'browser', x: C[3], y: 30 },
    { id: 'show', label: 'Show the 2x2 grid', sub: 'on your screen', zone: 'screen', x: C[4], y: 30 },
    { id: 'answer', label: 'You pick the odd one', sub: 'click or key', zone: 'person', x: C[5], y: 30 },
    { id: 'update', label: 'Update the step size', sub: 'harder or easier', zone: 'browser', x: C[5], y: 180 },
    { id: 'threshold', label: 'Threshold per axis', sub: 'mean of last 4 turns', zone: 'browser', x: C[4], y: 180 },
    { id: 'severity', label: 'Severity per axis', sub: '0 to 1', zone: 'browser', x: C[3], y: 180 },
    { id: 'classify', label: 'Classify', sub: 'type and severity', zone: 'browser', x: C[2], y: 180 },
    { id: 'record', label: 'Test record', sub: 'always kept', zone: 'storage', x: C[2], y: 330 },
    { id: 'profile', label: 'Your profile', sub: 'when you press save', zone: 'storage', x: C[3], y: 330 },
    { id: 'live', label: 'Live view', sub: 'uses the profile', zone: 'screen', x: C[4], y: 330 },
  ],
  edges: [
    { from: 'start', to: 'session' },
    { from: 'session', to: 'axis' },
    { from: 'axis', to: 'trial' },
    { from: 'trial', to: 'show' },
    { from: 'show', to: 'answer' },
    { from: 'answer', to: 'update' },
    { from: 'update', to: 'axis', dashed: true },
    { from: 'update', to: 'threshold' },
    { from: 'threshold', to: 'severity' },
    { from: 'severity', to: 'classify' },
    { from: 'classify', to: 'record' },
    { from: 'classify', to: 'profile' },
    { from: 'profile', to: 'live' },
  ],
  steps: [
    {
      id: 'start', node: 'start', title: 'You start the test', packet: 'record',
      text: 'You press start on the Calibrate page. Nothing is sent anywhere yet. The test runs entirely in the browser, with a seeded random-number source for the patches.',
      input: 'Your click', output: 'A new CalibrationSession', file: 'web/src/components/CalibrationRunner.tsx',
    },
    {
      id: 'session', node: 'session', from: 'start', title: 'Three staircases are created', packet: 'record',
      text: 'The test measures three cone axes at once: L (long, red), M (medium, green) and S (short, blue). Each has its own staircase that starts at a colour difference of 25 percent and adapts to your answers.',
      input: 'Start', output: 'Staircase L, M, S', file: 'web/src/core/CalibrationSession.ts',
      facts: ['Start difference 0.25, smallest 0.005, largest 0.4.'],
    },
    {
      id: 'axis', node: 'axis', from: 'session', title: 'A random open axis is chosen', packet: 'record',
      text: 'Each trial picks at random among axes that have not stopped yet. Mixing the axes stops you from learning to expect one direction.',
      input: 'The axes still running', output: 'One axis and its current difference', file: 'web/src/core/CalibrationSession.ts',
    },
    {
      id: 'trial', node: 'trial', from: 'axis', title: 'Four patches are built, one different', packet: 'record',
      text: 'All four patches start as the same mid-grey. Each gets a random brightness change of up to 15 percent so brightness cannot give the answer away. One patch is then shifted along the chosen cone axis by the current difference, using a conversion from RGB to cone responses and back.',
      input: 'Axis, difference', output: 'Four colours, the odd one’s position', file: 'web/src/core/stimulus.ts',
      facts: ['The odd patch is clamped to the screen’s colour range, and the trial is flagged if that distorts the axis.', 'L goes up, M goes down and S goes up, to stay inside the range.'],
    },
    {
      id: 'show', node: 'show', from: 'trial', title: 'The 2x2 grid is shown', packet: 'record',
      text: 'The four patches appear in a 2 by 2 grid. The result depends on your display, brightness and room light.',
      input: 'Four colours', output: 'Patches on screen', file: 'web/src/components/CalibrationRunner.tsx',
    },
    {
      id: 'answer', node: 'answer', from: 'show', title: 'You choose the odd patch', packet: 'record',
      text: 'You click the patch you think is different. Your answer is only checked against which one was odd, nothing else is read from you.',
      input: 'Your click', output: 'An index, 0 to 3', file: 'web/src/core/CalibrationSession.ts',
    },
    {
      id: 'update', node: 'update', from: 'answer', title: 'The staircase adjusts the difference', packet: 'record', panel: 'staircase',
      text: 'Two correct answers in a row make that axis harder (the difference is multiplied by 0.7). One wrong answer makes it easier (divided by 0.7). Each change of direction is a reversal. An axis stops after 6 reversals or 25 trials. The panel runs this real code with a made-up observer.',
      input: 'Right or wrong', output: 'The next difference, or stop', file: 'web/src/core/Staircase.ts',
      facts: ['This 2-down 1-up rule settles near 70.7 percent correct.'],
    },
    {
      id: 'repeat', node: 'axis', from: 'update', title: 'Repeat for the next trial', packet: 'record',
      text: 'The loop goes back to choosing an axis. In the simulated-observer run in the paper, a full test took about 65 to 75 trials.',
      input: 'The updated staircase', output: 'The next trial', file: 'web/src/core/CalibrationSession.ts',
    },
    {
      id: 'threshold', node: 'threshold', from: 'update', title: 'A threshold is found for each axis', packet: 'record',
      text: 'When every axis has stopped, each threshold is the mean of its last four reversal differences. It is the smallest colour difference you could reliably spot on that axis.',
      input: 'Reversal differences', output: 'Threshold L, M, S', file: 'web/src/core/Staircase.ts',
    },
    {
      id: 'severity', node: 'severity', from: 'threshold', title: 'Thresholds become severities', packet: 'record',
      text: 'Each threshold is placed between a "normal" value (severity 0) and a "maximum" value (severity 1) for that axis. The blue axis uses higher values because normal eyes are less sensitive there.',
      input: 'Three thresholds', output: 'Three severities, 0 to 1', file: 'web/src/core/classify.ts',
      facts: ['These cut-offs are provisional first guesses until real data tunes them.'],
    },
    {
      id: 'classify', node: 'classify', from: 'severity', title: 'The result is classified', packet: 'record',
      text: 'If all three axes are at the maximum, the result is inconclusive (check the display). If the worst axis is under 0.15, the result is normal. If S beats L and M by at least 0.1, it is tritan. Otherwise it is protan when L is at least M, else deutan.',
      input: 'Three severities', output: 'Type and severity, or inconclusive', file: 'web/src/core/classify.ts',
      facts: ['This is screening information, not a diagnosis.'],
    },
    {
      id: 'record', node: 'record', from: 'classify', title: 'The test is recorded', packet: 'record',
      text: 'Every finished test is saved as a record with its thresholds, severities, trial count and duration, whether or not you also save a profile. Signed in, it goes to your account. As a guest, it stays on this device.',
      input: 'Result', output: 'A saved test record', file: 'web/src/components/CalibrationRunner.tsx',
    },
    {
      id: 'profile', node: 'profile', from: 'classify', title: 'You can save it as your profile', packet: 'record',
      text: 'If you press save, the type and severity become your profile. It goes to the account, the server or this device, depending on how you are signed in.',
      input: 'Type, severity', output: 'A stored profile', file: 'web/src/profile/ProfileRepository.ts',
    },
    {
      id: 'live', node: 'live', from: 'profile', title: 'The Live view uses it', packet: 'record',
      text: 'The next time you open the Live view, the profile is loaded and turned into shader settings, which is where the first diagram picks up.',
      input: 'Stored profile', output: 'Recoloured live video', file: 'web/src/pages/LivePage.tsx',
    },
  ],
}

const saving: Flow = {
  id: 'saving',
  label: 'Saving data and accounts',
  summary: 'What happens to a finished test: from your browser through the server to the database, and how an admin can read it.',
  width: 1140,
  height: 440,
  nodes: [
    { id: 'done', label: 'Test finished', sub: 'CalibrationRunner', zone: 'browser', x: C[0], y: 30 },
    { id: 'choose', label: 'Choose where', sub: 'account or this device', zone: 'browser', x: C[1], y: 30 },
    { id: 'send', label: 'Send with token', sub: 'POST /api/records', zone: 'browser', x: C[2], y: 30 },
    { id: 'door', label: 'Server front door', sub: 'helmet, CORS, limits', zone: 'server', x: C[3], y: 30 },
    { id: 'who', label: 'Who are you?', sub: 'session token lookup', zone: 'server', x: C[4], y: 30 },
    { id: 'check', label: 'Validate the data', sub: 'strict schema', zone: 'server', x: C[5], y: 30 },
    { id: 'write', label: 'Write to database', sub: 'SQLite file', zone: 'storage', x: C[5], y: 180 },
    { id: 'reply', label: 'Answer and copy', sub: 'device keeps a copy', zone: 'browser', x: C[4], y: 180 },
    { id: 'page', label: 'Recorded data page', sub: 'list and CSV', zone: 'screen', x: C[3], y: 180 },
    { id: 'pending', label: 'Server down?', sub: 'kept as pending', zone: 'browser', x: C[1], y: 180 },
    { id: 'admin', label: 'Admin request', sub: 'GET /api/admin', zone: 'server', x: C[5], y: 330 },
    { id: 'all', label: 'All tests page', sub: 'read-only, CSV', zone: 'screen', x: C[4], y: 330 },
  ],
  edges: [
    { from: 'done', to: 'choose' },
    { from: 'choose', to: 'send' },
    { from: 'send', to: 'door' },
    { from: 'door', to: 'who' },
    { from: 'who', to: 'check' },
    { from: 'check', to: 'write' },
    { from: 'write', to: 'reply' },
    { from: 'reply', to: 'page' },
    { from: 'send', to: 'pending', label: 'cannot reach', dashed: true },
    { from: 'pending', to: 'page', label: 'sent on next load', dashed: true },
    { from: 'write', to: 'admin' },
    { from: 'admin', to: 'all' },
  ],
  steps: [
    {
      id: 'done', node: 'done', title: 'A test finishes', packet: 'record',
      text: 'The result becomes a record: type, severity, the three thresholds and severities, the trial count and how long it took. No camera images are involved.',
      input: 'Calibration result', output: 'A NewRecord', file: 'web/src/components/CalibrationRunner.tsx',
    },
    {
      id: 'choose', node: 'choose', from: 'done', title: 'The app picks where to keep it', packet: 'record',
      text: 'Signed in with a server configured: a synced repository, where the server is the record of truth and this device keeps a copy. Otherwise a local repository under the name "guest".',
      input: 'Sign-in state', output: 'A repository', file: 'web/src/records/getRecordRepository.ts',
      facts: ['When you later sign in, tests saved as a guest are added to your account.'],
    },
    {
      id: 'send', node: 'send', from: 'choose', title: 'The record is sent with your token', packet: 'record',
      text: 'The browser sends the record to the server as JSON, with your session token in an Authorization header. The token is a random 256-bit value made when you signed in.',
      input: 'Record, session token', output: 'An HTTPS request', file: 'web/src/records/RecordRepository.ts',
      facts: ['The token is kept in the browser’s local storage, so use HTTPS in production.'],
    },
    {
      id: 'door', node: 'door', from: 'send', title: 'The server checks the request is reasonable', packet: 'record',
      text: 'Security headers are added (helmet). Cross-origin requests must come from an allowed address. Each address is rate limited. The body must be small JSON, 10 kB at most.',
      input: 'Request', output: 'An allowed request', file: 'server/src/app.ts',
      facts: ['Sign-in and sign-up have their own, lower limit.'],
    },
    {
      id: 'who', node: 'who', from: 'door', title: 'The server works out who you are', packet: 'record',
      text: 'The token is hashed with SHA-256 and looked up in the sessions table. Only the hash is stored, so a leaked database does not leak working tokens. An expired or missing session gets a 401.',
      input: 'Authorization header', output: 'The user', file: 'server/src/routes/account.ts',
      facts: ['Sessions last 30 days by default.'],
    },
    {
      id: 'check', node: 'check', from: 'who', title: 'The data is validated', packet: 'record',
      text: 'The body is checked against a strict schema. A wrong type, an out-of-range number or an extra field is refused with a clear 400 message.',
      input: 'JSON body', output: 'A trusted record', file: 'server/src/schemas.ts',
    },
    {
      id: 'write', node: 'write', from: 'check', title: 'The record is written to the database', packet: 'record',
      text: 'The record is inserted into the calibration_records table, tied to your user. The database is one SQLite file. If it is on a persistent disk, it survives restarts, which is why free hosting with a temporary disk would lose data.',
      input: 'A trusted record', output: 'A stored row with an id', file: 'server/src/accountStore.ts',
      facts: ['Queries use bound parameters, never string joining.', 'The file path comes from DATABASE_PATH.'],
    },
    {
      id: 'reply', node: 'reply', from: 'write', title: 'The server answers; the device keeps a copy', packet: 'record',
      text: 'The server returns the saved record with its id. The browser keeps a copy in local storage, so the page still works if the server is later unreachable.',
      input: 'The 201 answer', output: 'A copy on this device', file: 'web/src/records/RecordRepository.ts',
    },
    {
      id: 'page', node: 'page', from: 'reply', title: 'The Recorded data page lists it', packet: 'record',
      text: 'The page loads the list from the server, newest first, and offers a CSV download. You can delete a test or clear them all.',
      input: 'The list', output: 'A table and a CSV file', file: 'web/src/pages/RecordsPage.tsx',
    },
    {
      id: 'offline', node: 'pending', from: 'send', title: 'If the server cannot be reached', packet: 'record',
      text: 'The record is kept on the device with a temporary "local-" id and marked pending. Nothing is lost, and the page tells you it is waiting.',
      input: 'A failed request', output: 'A pending local record', file: 'web/src/records/RecordRepository.ts',
    },
    {
      id: 'flush', node: 'page', from: 'pending', title: 'Pending records are sent later', packet: 'record',
      text: 'The next time the list is loaded and the server is reachable, each pending record is sent and replaced by the real one.',
      input: 'Pending records', output: 'Synced records', file: 'web/src/records/RecordRepository.ts',
    },
    {
      id: 'admin', node: 'admin', from: 'write', title: 'An admin asks for everyone’s tests', packet: 'record',
      text: 'The admin routes first check the session, then check that the username is in the server’s ADMIN_USERNAMES setting. The role never comes from the browser. Everyone else gets 403.',
      input: 'Admin session', output: 'All accounts and tests', file: 'server/src/routes/account.ts',
      facts: ['Emails and password data are never returned.', 'There is no route that edits or deletes someone else’s data.'],
    },
    {
      id: 'all', node: 'all', from: 'admin', title: 'The Admin page shows them', packet: 'record',
      text: 'The page shows totals, every account and every test, can filter to one account, and exports a CSV with a username column. It is read-only.',
      input: 'All tests', output: 'Tables and a CSV file', file: 'web/src/pages/AdminPage.tsx',
    },
  ],
}

export const FLOWS: readonly Flow[] = [live, calibration, saving]
