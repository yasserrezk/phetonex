import { useEffect, useRef, useState } from 'react';
import { compressImage, decompressImage } from '../lib/imageCodec';
import { encryptForServer } from '../lib/pq';
import { predict } from '../lib/model';
import { pqKey, uploadImage, listImages, withdraw } from '../lib/api';

const LOW = 0.7; // below this confidence we refer to an engineer instead of advising treatment
const speak = t => { const u = new SpeechSynthesisUtterance(t); u.lang = 'ar-EG'; speechSynthesis.cancel(); speechSynthesis.speak(u); };

function Diagnose({ user, setUser }) {
  const [bytes, setBytes] = useState(null);
  const [url, setUrl] = useState('');
  const [res, setRes] = useState(null);
  const [noModel, setNoModel] = useState(false);
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState('');
  const img = useRef();

  async function pick(e) {
    const f = e.target.files[0]; if (!f) return;
    setRes(null); setMsg('');
    const b = await compressImage(f); setBytes(b); setUrl(decompressImage(b));
  }
  async function analyse() {
    const r = await predict(img.current);
    r ? (setRes(r), setNoModel(false)) : setNoModel(true);
    if (r) speak(r.confidence < LOW ? 'مش متأكد من التشخيص. أنصحك تعرض الصورة على مهندس زراعي.' : `${r.crop}: ${r.ar}. ${r.advice}`);
  }
  async function save() {
    const { publicKey } = await pqKey();
    const { ct, kem, iv } = await encryptForServer(bytes, publicKey);
    const out = await uploadImage(ct, kem, iv, { crop: res?.crop, disease: res?.en, confidence: res?.confidence, consent });
    setUser({ ...user, points: user.points + out.pointsAdded });
    setMsg('اتحفظت الصورة مشفّرة.' + (out.pointsAdded ? ` كسبت ${out.pointsAdded} نقطة.` : ''));
  }
  return (<section>
    <label className="pick">صوّر النبات أو اختار صورة
      <input type="file" accept="image/*" capture="environment" onChange={pick} hidden /></label>
    {url && <img ref={img} src={url} alt="النبات" className="shot" onLoad={analyse} />}
    {noModel && <p className="note">موديل التشخيص لسه مترفعش. حط model.json في public/model.</p>}
    {res && <div className={'result' + (res.confidence < LOW ? ' low' : '')}>
      <h2>{res.crop} – {res.ar}</h2>
      <p>نسبة الثقة {Math.round(res.confidence * 100)}%</p>
      <p>{res.confidence < LOW ? 'الثقة قليلة. اعرض الصورة على مهندس زراعي قبل أي علاج.' : res.advice}</p>
      <button onClick={() => speak(`${res.crop}: ${res.ar}. ${res.advice}`)}>🔊 اسمع التشخيص</button>
    </div>}
    {bytes && <div className="save">
      <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
        أوافق على مشاركة الصورة للأبحاث (ينفع أسحب موافقتي في أي وقت)</label>
      <button onClick={save}>احفظ الصورة</button>{msg && <p className="note">{msg}</p>}</div>}
  </section>);
}

function Reminders() {
  const [items, setItems] = useState(() => JSON.parse(localStorage.getItem('rem') || '[]'));
  const [f, setF] = useState({ type: 'ري', date: '', phi: '' });
  const save = l => { setItems(l); localStorage.setItem('rem', JSON.stringify(l)); };
  return (<section>
    <div className="row">
      <select value={f.type} onChange={e => setF({ ...f, type: e.target.value })}><option>ري</option><option>رش</option></select>
      <input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
      {f.type === 'رش' && <input type="number" placeholder="مدة الأمان (أيام)" value={f.phi} onChange={e => setF({ ...f, phi: e.target.value })} />}
      <button onClick={() => f.date && save([...items, f])}>ضيف</button></div>
    {items.length === 0 && <p className="note">مفيش تذكيرات. ضيف أول ميعاد ري أو رش.</p>}
    {items.map((i, k) => <p key={k} className="item">{i.type} يوم {i.date}{i.phi && ` – ممنوع الحصاد قبل ${i.phi} يوم من الرش`}
      <button onClick={() => save(items.filter((_, j) => j !== k))}>مسح</button></p>)}
  </section>);
}

function History() {
  const [rows, setRows] = useState([]);
  const load = () => listImages().then(setRows);
  useEffect(() => { load(); }, []);
  return (<section>
    {rows.length === 0 && <p className="note">لسه محفظتش صور.</p>}
    {rows.map(r => <p key={r.id} className="item">{r.crop || '—'} / {r.disease || 'غير مشخّص'}
      {r.research_consent && <button onClick={async () => { await withdraw(r.id); load(); }}>اسحب الموافقة</button>}</p>)}
  </section>);
}

export default function Home({ user, setUser }) {
  const [tab, setTab] = useState('d');
  const tabs = [['d', 'تشخيص'], ['r', 'تذكيرات'], ['h', 'صوري'], ['e', 'مهندسين']];
  return (<main className="app">
    <header><h1>زرعتي</h1><span>{user.name} · {user.points} نقطة</span></header>
    <nav>{tabs.map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</nav>
    {tab === 'd' && <Diagnose user={user} setUser={setUser} />}
    {tab === 'r' && <Reminders />}
    {tab === 'h' && <History />}
    {tab === 'e' && <section><p className="note">قايمة المهندسين والمحادثة هتتضاف في المرحلة الجاية.</p></section>}
  </main>);
}
