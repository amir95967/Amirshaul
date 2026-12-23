import { useEffect, useRef, useState } from 'react';
import Cable from './Cable.jsx';
import './form.css';

const ACCESS_KEY = 'dd1f530c-bc5a-4c6b-b854-4ef0aae30d00';
const SITE_URL = 'https://www.amirshaul.online';
const LINKEDIN_URL = 'https://www.linkedin.com/in/amir-shaul/';

// `value` is what arrives in the email, so it stays exactly as it was.
const TOPICS = [
  { value: 'הצעת משרה (IT / SysAdmin)', label: 'הצעת משרה' },
  { value: 'פניית מגייס/ת (Recruitment)', label: 'פנייה ממגייסים' },
  { value: 'ייעוץ תשתיות וענן (AWS / M365)', label: 'ייעוץ תשתיות וענן' },
  { value: 'אחר', label: 'נושא אחר' },
];

const FIELDS = ['name', 'email', 'topic', 'message'];
const NOTHING_DONE = { name: false, email: false, topic: false, message: false };

function readDone(form) {
  const el = form.elements;
  return {
    name: el.name.value.trim().length > 1,
    email: el.email.value.trim() !== '' && el.email.validity.valid,
    topic: [...el.topic].some((r) => r.checked),
    message: el.message.value.trim().length > 4,
  };
}

function findErrors(form) {
  const el = form.elements;
  const errors = {};
  if (!el.name.value.trim()) errors.name = 'חסר שם, כדי שאדע למי לחזור.';
  if (!el.email.value.trim()) errors.email = 'חסרה כתובת אימייל, לשם אשלח את התשובה.';
  else if (!el.email.validity.valid) errors.email = 'הכתובת לא נראית תקינה. למשל name@company.com';
  if (![...el.topic].some((r) => r.checked)) errors.topic = 'בחרו נושא אחד.';
  if (!el.message.value.trim()) errors.message = 'כתבו כמה מילים על הפנייה.';
  return errors;
}

function Port({ on }) {
  return (
    <svg className={`port${on ? ' is-on' : ''}`} data-port viewBox="0 0 74 66" aria-hidden="true">
      <rect x="2" y="2" width="70" height="62" rx="6" className="port-face" />
      <rect className="led" x="9" y="8" width="11" height="6" rx="1.5" />
      <rect className="led" x="54" y="8" width="11" height="6" rx="1.5" />
      <path d="M11 20h52v28H51v8H23v-8H11z" className="port-hole" />
      <g className="port-plug">
        <path d="M17 0h40v44H17z" fill="#fff" />
        <path d="M28 0h18v30H28z" fill="#DDE0DE" />
      </g>
    </svg>
  );
}

const ErrorText = ({ id, children }) => (children ? <p className="err" id={id}>{children}</p> : null);

export default function App() {
  const [status, setStatus] = useState({ text: '', tone: '' });
  const [done, setDone] = useState(NOTHING_DONE);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [origin, setOrigin] = useState('50% 80%');
  const sheetRef = useRef(null);
  const formRef = useRef(null);
  const thanksRef = useRef(null);

  useEffect(() => {
    // hCaptcha widget, served through Web3Forms
    const script = document.createElement('script');
    script.src = 'https://web3forms.com/client/script.js';
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
    return () => { if (document.body.contains(script)) document.body.removeChild(script); };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('is-sent', sent);
    if (sent) thanksRef.current?.focus({ preventScroll: true });
  }, [sent]);

  const handleInput = (e) => {
    const form = e.currentTarget;
    setDone(readDone(form));
    if (status.tone === 'warn' && !Object.keys(findErrors(form)).length) setStatus({ text: '', tone: '' });
    // Clear a message as soon as its field is fixed; never add new ones while typing.
    setErrors((prev) => {
      if (!Object.keys(prev).length) return prev;
      const now = findErrors(form);
      return Object.fromEntries(Object.entries(prev).filter(([k]) => now[k]).map(([k]) => [k, now[k]]));
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    const form = e.target;

    const found = findErrors(form);
    setErrors(found);
    const first = FIELDS.find((k) => found[k]);
    if (first) {
      setStatus({ text: 'חסרים כמה פרטים. סימנתי אותם למעלה.', tone: 'warn' });
      const el = first === 'topic' ? form.elements.topic[0] : form.elements[first];
      el.focus();
      return;
    }

    const captchaResponse = form.querySelector('[name="h-captcha-response"]')?.value;
    if (!captchaResponse) {
      setStatus({ text: 'סמנו את תיבת האימות ואז שלחו שוב.', tone: 'warn' });
      return;
    }

    const btn = form.querySelector('[data-send]').getBoundingClientRect();
    setOrigin(`${btn.left + btn.width / 2}px ${btn.top + btn.height / 2}px`);
    setSending(true);
    setStatus({ text: 'שולח את ההודעה...', tone: '' });
    const formData = new FormData(form);
    formData.append('access_key', ACCESS_KEY);
    formData.append('subject', 'פנייה חדשה מאתר הפורטפוליו: ' + formData.get('name') + ' (' + formData.get('topic') + ')');

    try {
      const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: formData });
      const data = await response.json();
      if (data.success) {
        setStatus({ text: '', tone: '' });
        setSent(true);
        form.reset();
        setDone(NOTHING_DONE);
      } else {
        setStatus({ text: 'ההודעה לא נשלחה. מה שכתבתם נשמר כאן, נסו לשלוח שוב.', tone: 'warn' });
      }
    } catch {
      setStatus({ text: 'אין חיבור לרשת. מה שכתבתם נשמר כאן, נסו לשלוח שוב.', tone: 'warn' });
    } finally {
      if (window.hcaptcha) { try { window.hcaptcha.reset(); } catch { /* widget not ready */ } }
      setSending(false);
    }
  };

  const writeAnother = () => {
    setSent(false);
    requestAnimationFrame(() => formRef.current?.elements.name.focus());
  };

  const firstEmpty = FIELDS.findIndex((k) => !done[k]);
  const step = firstEmpty === -1 ? FIELDS.length : firstEmpty;
  const field = (k) => ({
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `err-${k}` : undefined,
  });
  const compactCaptcha = typeof window !== 'undefined' && window.matchMedia('(max-width: 389px)').matches;

  return (
    <>
      <div className="page" inert={sent}>
        <nav aria-label="ניווט ראשי">
          <a href={SITE_URL}>אמיר שאול</a>
          <a className="wide-only" href={LINKEDIN_URL} target="_blank" rel="noreferrer">LinkedIn</a>
          <a href={SITE_URL}>חזרה לאתר</a>
        </nav>

        <header className="intro">
          <h1><span>דברו</span> <span>איתי.</span></h1>
          <p>הצעת משרה, שיחת היכרות או ייעוץ: ההודעה מגיעה ישירות אליי.</p>
          <img src="/amir.webp" width="858" height="905" alt="אמיר שאול" />
        </header>

        <main className="side" ref={sheetRef}>
          <Cable boxRef={sheetRef} step={step} plugged={sending || sent} />
          <form ref={formRef} onSubmit={handleSubmit} onInput={handleInput} noValidate>
            <div className="row">
              <Port on={done.name} />
              <div className="fld">
                <label htmlFor="name">שם מלא או שם הארגון</label>
                <input id="name" type="text" name="name" required autoComplete="name" {...field('name')} />
                <ErrorText id="err-name">{errors.name}</ErrorText>
              </div>
            </div>

            <div className="row">
              <Port on={done.email} />
              <div className="fld">
                <label htmlFor="email">אימייל</label>
                <input id="email" type="email" name="email" required dir="ltr" inputMode="email" autoComplete="email" placeholder="name@company.com" {...field('email')} />
                <ErrorText id="err-email">{errors.email}</ErrorText>
              </div>
            </div>

            <div className="row">
              <span />
              <div className="fld">
                <label htmlFor="phone">טלפון <small>(לא חובה)</small></label>
                <input id="phone" type="tel" name="phone" dir="ltr" inputMode="tel" autoComplete="tel" />
              </div>
            </div>

            <div className="row">
              <Port on={done.topic} />
              <fieldset className="fld" {...field('topic')}>
                <legend>על מה נדבר?</legend>
                <div className="topics">
                  {TOPICS.map((t) => (
                    <label key={t.value}>
                      <input type="radio" name="topic" value={t.value} required />
                      <span>{t.label}</span>
                    </label>
                  ))}
                </div>
                <ErrorText id="err-topic">{errors.topic}</ErrorText>
              </fieldset>
            </div>

            <div className="row">
              <Port on={done.message} />
              <div className="fld">
                <label htmlFor="message">ההודעה שלכם</label>
                <textarea id="message" name="message" required rows="5" placeholder="פרטים על המשרה, התפקיד או השאלה" {...field('message')} />
                <ErrorText id="err-message">{errors.message}</ErrorText>
              </div>
            </div>

            <div className="row">
              <span />
              <div className="fld">
                <div className="h-captcha captcha" data-captcha="true" data-lang="he" data-theme="light" data-size={compactCaptcha ? 'compact' : 'normal'} />
              </div>
            </div>

            <div className="row">
              <span />
              <div className="fld">
                <button type="submit" data-send disabled={sending} className={step === FIELDS.length ? 'is-ready' : ''}>
                  {sending ? 'שולח...' : 'שליחת ההודעה'}
                </button>
                <p className={`status ${status.tone}`} role="status" aria-live="polite">{status.text}</p>
              </div>
            </div>
          </form>

          <footer>
            <span>© 2026 אמיר שאול</span>
            <a href={LINKEDIN_URL} target="_blank" rel="noreferrer">LinkedIn</a>
          </footer>
        </main>
      </div>

      {sent && (
        <section className="thanks" style={{ '--o': origin }} aria-labelledby="thanks-title">
          <div className="thanks-text">
            <h2 id="thanks-title" ref={thanksRef} tabIndex={-1}>קיבלתי!</h2>
            <p>ההודעה הגיעה אליי, ואחזור אליכם בהקדם.</p>
            <div className="acts">
              <a className="btn" href={SITE_URL}>חזרה לאתר</a>
              <button type="button" className="again" onClick={writeAnother}>שליחת הודעה נוספת</button>
            </div>
          </div>
          <img src="/amir.webp" width="858" height="905" alt="" />
        </section>
      )}
    </>
  );
}
