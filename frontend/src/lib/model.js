// On-device inference. Waiting for the trained Keras model:
//   tensorflowjs_converter --input_format=keras model.h5 frontend/public/model
// Then put class names (same order as training) in public/model/labels.json.
import * as tf from '@tensorflow/tfjs';
let model, labels;
const SIZE = 224; // change to your model's input size
export async function loadModel() {
  if (model) return true;
  try {
    model = await tf.loadLayersModel('/model/model.json');
    labels = await (await fetch('/model/labels.json')).json();
    return true;
  } catch { return false; }
}
export async function predict(imgEl) {
  if (!(await loadModel())) return null;
  const probs = tf.tidy(() => {
    const x = tf.browser.fromPixels(imgEl).resizeBilinear([SIZE, SIZE]).toFloat().div(255).expandDims(0); // match training preprocessing
    return model.predict(x).dataSync();
  });
  const i = probs.indexOf(Math.max(...probs));
  return { ...labels[i], confidence: probs[i] };
}
