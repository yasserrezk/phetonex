import { initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
const app = initializeApp({
  apiKey: import.meta.env.VITE_FB_API_KEY, authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FB_PROJECT_ID, appId: import.meta.env.VITE_FB_APP_ID });
export const auth = getAuth(app);
auth.languageCode = 'ar';
export function sendOtp(phone, el) {
  window.__rc ||= new RecaptchaVerifier(auth, el, { size: 'invisible' });
  return signInWithPhoneNumber(auth, phone, window.__rc);
}
