import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import QRCode from 'qrcode';
import { Cloud, CloudOff, Copy, Download, LogOut, Share2, Smartphone, Users } from 'lucide-react';
import { tripsToCsv } from '../lib/actions';
import { connectHousehold, db, disconnectHousehold, isValidHouseholdCode, newHouseholdCode, useCollection, useSyncState } from '../lib/db';
import { clearDemoData, hasDemoData, loadDemoData } from '../lib/demo';
import { APK_URL, WEB_APP_URL, isFirebaseConfigured } from '../lib/firebase-config';
import { useL } from '../lib/i18n';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Header, PriceInput, toast } from './ui';

export function inviteLink(code: string): string {
  const base = Capacitor.isNativePlatform() ? WEB_APP_URL : location.origin + location.pathname;
  // The code rides in the #fragment, which browsers never send to the server.
  return `${base}#join=${code}`;
}

/** Accepts a bare code or a whole invite link. */
export function extractCode(text: string): string {
  const m = text.trim().match(/join=([a-z0-9]+)/i);
  return (m ? m[1] : text.trim()).toLowerCase();
}

export function SettingsScreen() {
  const L = useL();
  const prefs = usePrefs();
  const trips = useCollection('trips');
  const settings = useCollection('meta').find((m) => m.id === 'settings');
  const sync = useSyncState();
  const [joinCode, setJoinCode] = useState('');
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const link = prefs.household ? inviteLink(prefs.household) : '';

  useEffect(() => {
    if (!link) { setQr(''); return; }
    QRCode.toDataURL(link, { margin: 1, width: 440, color: { dark: '#111111', light: '#ffffff' } }).then(setQr).catch(() => setQr(''));
  }, [link]);

  const create = async () => {
    setBusy(true);
    const code = newHouseholdCode();
    try {
      await connectHousehold(code, true);
      setPrefs({ household: code });
      toast(L('Lista compartida creada', 'Shared list created'), { tone: 'ok' });
    } catch {
      toast(L('No se pudo conectar. Revisa la configuración de Firebase.', "Couldn't connect. Check the Firebase setup."), { tone: 'warn' });
    }
    setBusy(false);
  };

  const join = async () => {
    const code = extractCode(joinCode);
    if (!isValidHouseholdCode(code)) { toast(L('Ese código no es válido', "That code isn't valid"), { tone: 'warn' }); return; }
    setBusy(true);
    try {
      await connectHousehold(code, false);
      setPrefs({ household: code });
      setJoinCode('');
      toast(L('Te uniste a la lista compartida', 'You joined the shared list'), { tone: 'ok' });
    } catch {
      toast(L('No se pudo conectar', "Couldn't connect"), { tone: 'warn' });
    }
    setBusy(false);
  };

  const leave = () => {
    if (!confirm(L('¿Salir de la lista compartida en este teléfono? La lista sigue existiendo para los demás y aquí queda una copia.', 'Leave the shared list on this phone? It stays available to the others, and a copy is kept here.'))) return;
    disconnectHousehold(true);
    setPrefs({ household: '' });
  };

  const share = async () => {
    const text = L('Únete a nuestra lista del súper:', 'Join our grocery list:');
    try {
      if (Capacitor.isNativePlatform()) await Share.share({ title: 'Súper Lista', text, url: link });
      else if (navigator.share) await navigator.share({ title: 'Súper Lista', text, url: link });
      else { await navigator.clipboard.writeText(link); toast(L('Enlace copiado', 'Link copied'), { tone: 'ok' }); }
    } catch { /* the share sheet was dismissed */ }
  };

  const exportCsv = async () => {
    const csv = tripsToCsv(trips);
    if (Capacitor.isNativePlatform()) {
      try { await Share.share({ title: 'super-lista.csv', text: csv }); } catch { /* dismissed */ }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'super-lista.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
    <Header title={L('Ajustes', 'Settings')} />
    <div className="screen">
      <section className="card">
        <h2>{L('Tú', 'You')}</h2>
        <label className="field">
          <span>{L('Tu nombre (aparece junto a lo que agregas)', 'Your name (shown next to what you add)')}</span>
          <input defaultValue={prefs.name} onBlur={(e) => setPrefs({ name: e.target.value.trim() })} placeholder={L('ej. Carlos', 'e.g. Carlos')} />
        </label>
        <div className="field-row">
          <label className="field grow">
            <span>{L('Idioma', 'Language')}</span>
            <select value={prefs.lang} onChange={(e) => setPrefs({ lang: e.target.value as 'es' | 'en' })}>
              <option value="es">Español</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="field grow">
            <span>{L('Tema', 'Theme')}</span>
            <select value={prefs.theme} onChange={(e) => setPrefs({ theme: e.target.value as 'auto' | 'light' | 'dark' })}>
              <option value="auto">{L('Automático', 'Automatic')}</option>
              <option value="light">{L('Claro', 'Light')}</option>
              <option value="dark">{L('Oscuro', 'Dark')}</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>{L('Presupuesto mensual del súper', 'Monthly grocery budget')}</span>
          <PriceInput value={settings?.monthlyBudget} placeholder="—" className="price-wide" onCommit={(v) => void db.set('meta', { ...settings, id: 'settings', monthlyBudget: v ?? 0 })} ariaLabel={L('Presupuesto mensual', 'Monthly budget')} />
        </label>
        <button className="switch-row" role="switch" aria-checked={prefs.awake} onClick={() => setPrefs({ awake: !prefs.awake })}>
          <span className="grow">{L('Pantalla encendida mientras compras', 'Keep the screen on while shopping')}<span className="hint">{L('Desde que hay algo en el carrito hasta terminar la compra', "From the first thing in the cart until the trip is finished")}</span></span>
          <span className="switch" aria-hidden="true" />
        </button>
      </section>

      <section className="card">
        <h2><Users size={18} /> {L('Lista compartida', 'Shared list')}</h2>
        {!isFirebaseConfigured && (
          <div className="notice">
            {L('Todavía no está conectada la sincronización, así que la lista vive solo en este teléfono. Falta un paso único de configuración (SETUP.md, paso 2); después aquí aparecerá el enlace para invitar.',
              "Sync isn't connected yet, so the list lives only on this phone. One setup step is pending (SETUP.md, step 2); after that the invite link will appear here.")}
          </div>
        )}
        {isFirebaseConfigured && !prefs.household && (
          <>
            <p className="sub">{L('Comparte la lista en tiempo real: cada quien agrega desde su teléfono, Android o iPhone.', 'Share the list in real time: everyone adds from their own phone, Android or iPhone.')}</p>
            <button className="btn btn-primary wide" onClick={create} disabled={busy}><Cloud size={18} /> {L('Crear lista compartida', 'Create a shared list')}</button>
            <div className="section-label">{L('¿Ya te invitaron?', 'Already invited?')}</div>
            <div className="add-bar">
              <input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder={L('Pega el enlace o el código', 'Paste the link or code')} aria-label={L('Código de invitación', 'Invite code')} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
              <button className="btn btn-outline" onClick={join} disabled={busy || !joinCode.trim()}>{L('Unirme', 'Join')}</button>
            </div>
          </>
        )}
        {isFirebaseConfigured && prefs.household && (
          <>
            <div className={'status ' + (sync.state === 'synced' ? 'good' : sync.state === 'error' ? 'critical' : 'warning')}>
              {sync.state === 'synced' ? <Cloud size={18} /> : <CloudOff size={18} />}
              {sync.state === 'synced' && L('Sincronizada', 'In sync')}
              {sync.state === 'offline' && L('Sin conexión: los cambios se envían al volver la señal', 'Offline: changes are sent when the signal is back')}
              {sync.state === 'connecting' && L('Conectando…', 'Connecting…')}
              {sync.state === 'error' && L(`Error de sincronización: ${sync.error}`, `Sync error: ${sync.error}`)}
            </div>
            <p className="sub">{L('Para invitar: que escanee este código con la cámara del iPhone, o envíale el enlace. Se abre en Safari y puede agregarla a su pantalla de inicio.', 'To invite: have them scan this code with the iPhone camera, or send the link. It opens in Safari and can be added to the home screen.')}</p>
            {qr && <img className="qr" src={qr} alt={L('Código QR de invitación', 'Invite QR code')} />}
            <div className="btn-row">
              <button className="btn btn-primary grow" onClick={share}><Share2 size={18} /> {L('Enviar enlace', 'Send link')}</button>
              <button className="btn btn-outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast(L('Enlace copiado', 'Link copied'), { tone: 'ok' }))} aria-label={L('Copiar enlace', 'Copy link')}><Copy size={18} /></button>
            </div>
            <p className="footnote">{L('Quien tenga este enlace puede ver y editar la lista. Compártelo solo con tu familia.', 'Anyone with this link can see and edit the list. Share it only with your family.')}</p>
            <button className="btn btn-danger-text wide" onClick={leave}><LogOut size={18} /> {L('Salir de la lista compartida', 'Leave the shared list')}</button>
          </>
        )}
      </section>

      <section className="card">
        <h2>{L('Datos', 'Data')}</h2>
        <button className="btn btn-outline wide" onClick={exportCsv} disabled={!trips.length}><Download size={18} /> {L('Exportar compras (CSV)', 'Export trips (CSV)')}</button>
        {hasDemoData(trips) ? (
          <button className="btn btn-outline wide" onClick={() => { clearDemoData(); toast(L('Datos de muestra eliminados', 'Sample data removed')); }}>{L('Quitar datos de muestra', 'Remove sample data')}</button>
        ) : (
          <button className="btn btn-outline wide" onClick={() => { loadDemoData([prefs.name || 'Yo', 'Pareja']); toast(L('Datos de muestra cargados: mira la pestaña Gastos', 'Sample data loaded: see the Spending tab'), { tone: 'ok' }); }}>{L('Cargar datos de muestra', 'Load sample data')}</button>
        )}
      </section>

      <section className="card">
        <h2><Smartphone size={18} /> {L('La app', 'The app')}</h2>
        <p className="sub">
          {L('Android: cada cambio publicado genera un APK nuevo.', 'Android: every published change builds a new APK.')}
        </p>
        <a className="btn btn-outline wide" href={APK_URL} target="_blank" rel="noreferrer"><Download size={18} /> {L('Descargar la última versión', 'Download the latest version')}</a>
        <p className="sub">{L('iPhone: abre el enlace en Safari → Compartir → “Agregar a inicio”.', 'iPhone: open the link in Safari → Share → “Add to Home Screen”.')}</p>
        <p className="footnote">Súper Lista v{__APP_VERSION__}</p>
      </section>
    </div>
    </>
  );
}
