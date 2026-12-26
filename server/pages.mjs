// Only the static bundle and these public runtime assets belong on Pages.
import { copyFile, cp, mkdir } from 'node:fs/promises'

const target = 'dist-pages/vision'
await mkdir(target, { recursive: true })
for (const file of [
  'face_landmarker.task',
  'hair_segmenter.tflite',
  'selfie_multiclass.tflite',
  'silhouettes.json',
  'LICENSE.txt',
]) {
  await copyFile('vision/models/' + file, target + '/' + file)
}
await cp('node_modules/@mediapipe/tasks-vision/wasm', target + '/wasm', { recursive: true })
