// Hybrid post-quantum encryption: ML-KEM-768 (key encapsulation) + AES-256-GCM (data).
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
const b64 = u => btoa(String.fromCharCode(...u));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function encryptForServer(bytes, serverPubB64) {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(unb64(serverPubB64));
  const key = await crypto.subtle.importKey('raw', sharedSecret, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return { ct, kem: b64(cipherText), iv: b64(iv) };
}
