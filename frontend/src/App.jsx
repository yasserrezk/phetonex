import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase';
import { me } from './lib/api';
import Login from './pages/Login';
import Home from './pages/Home';

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => onAuthStateChanged(auth, async firebaseUser => {
    if (!firebaseUser) {
      setUser(null);
      setReady(true);
      return;
    }

    try {
      // Do not create a profile here: new users must complete the profile form first.
      setUser(await me());
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }), []);

  if (!ready) return <main className="login"><p>جاري التحميل…</p></main>;
  return user ? <Home user={user} setUser={setUser} /> : <Login onDone={setUser} />;
}
