import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
const { publicKey, secretKey } = ml_kem768.keygen();
const b = u => Buffer.from(u).toString('base64');
console.log(`PQ_PUBLIC_KEY=${b(publicKey)}\nPQ_SECRET_KEY=${b(secretKey)}`);
