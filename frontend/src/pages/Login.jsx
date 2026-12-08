import { useState } from 'react';
import { sendOtp } from '../lib/firebase';
import { login } from '../lib/api';

export default function Login({ onDone }) {
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('farmer');
  const [conf, setConf] = useState(null);
  const [err, setErr] = useState('');


  const run = fn => async () => {
    setErr('');

    try {
      await fn();
    } catch (e) {
      console.error('Phetonex Authentication Error:', e);

      setErr(
        `${e.code || 'UNKNOWN_ERROR'}: ${e.message || 'Something went wrong'
        }`
      );
    }
  };

  const send = run(async () => {
    const p = '+20' + phone.replace(/^0/, '');
    setConf(await sendOtp(p, 'rc')); setStep('code');
  });
  const verify = run(async () => { await conf.confirm(code); setStep('profile'); });
  const finish = run(async () => onDone(await login(name, role)));

  return (
    <main className="login">
      <h1>زرعتي</h1>
      <p className="lead">صوّر الورقة المصابة، واسمع التشخيص بصوت مصري.</p>
      {step === 'phone' && <>
        <label>رقم الموبايل</label>
        <div className="phone"><span>+20</span><input inputMode="tel" dir="ltr" placeholder="1012345678" value={phone} onChange={e => setPhone(e.target.value)} /></div>
        <button onClick={send}>ابعتلي كود التأكيد</button></>}
      {step === 'code' && <>
        <label>الكود اللي وصلك SMS</label>
        <input inputMode="numeric" dir="ltr" maxLength={6} value={code} onChange={e => setCode(e.target.value)} />
        <button onClick={verify}>تأكيد</button></>}
      {step === 'profile' && <>
        <label>اسمك</label><input value={name} onChange={e => setName(e.target.value)} />
        <label>أنت…</label>
        <div className="roles">{[['farmer', 'فلاح'], ['engineer', 'مهندس زراعي'], ['researcher', 'باحث']].map(([v, t]) =>
          <button key={v} className={role === v ? 'on' : ''} onClick={() => setRole(v)}>{t}</button>)}</div>
        <button onClick={finish}>ابدأ</button></>}
      {err && <p className="err">{err}</p>}
      <div id="rc" />
    </main>);
}
