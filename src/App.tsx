import { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { BarChart3, Cloud, CloudOff, ListChecks, Settings, Tag } from 'lucide-react';
import { ListScreen } from './components/ListScreen';
import { PricesScreen } from './components/PricesScreen';
import { extractCode, SettingsScreen } from './components/SettingsScreen';
import { SpendingScreen } from './components/SpendingScreen';
import { handleBack, Sheet, Toasts, toast } from './components/ui';
import { connectHousehold, isValidHouseholdCode, useCollection, useSyncState } from './lib/db';
import { isFirebaseConfigured } from './lib/firebase-config';
import { useL } from './lib/i18n';
import { getPrefs, setPrefs, usePrefs } from './lib/prefs';

type Tab = 'list' | 'prices' | 'spending' | 'settings';

/** An invite link looks like https://…/#join=<code>. */
function pendingInvite(): string {
  const code = extractCode(location.hash.includes('join=') ? location.hash : '');
  return isValidHouseholdCode(code) ? code : '';
}

export function App() {
  const L = useL();
  const prefs = usePrefs();
  const sync = useSyncState();
  const items = useCollection('items');
  const [tab, setTab] = useState<Tab>('list');
  const [invite, setInvite] = useState(pendingInvite);
  const [name, setName] = useState(prefs.name);
  const openCount = items.filter((i) => !i.checked).length;

  // Reconnect to the shared list this device already belongs to.
  useEffect(() => {
    const { household } = getPrefs();
    if (household && isFirebaseConfigured && household !== invite) {
      connectHousehold(household, false).catch(() => {});
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.lang = prefs.lang;
    if (Capacitor.isNativePlatform()) {
      // Light icons over the green header always; the gesture bar follows the theme.
      void SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch(() => {});
      void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light, bar: SystemBarType.NavigationBar }).catch(() => {});
    }
  }, [prefs.theme, prefs.lang]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = CapApp.addListener('backButton', () => {
      if (handleBack()) return;
      if (tab !== 'list') setTab('list');
      else void CapApp.exitApp();
    });
    return () => { void sub.then((s) => s.remove()); };
  }, [tab]);

  const acceptInvite = async () => {
    setPrefs({ name: name.trim(), onboarded: true });
    try {
      await connectHousehold(invite, false);
      setPrefs({ household: invite });
      toast(L('¡Listo! Ya compartes la lista.', "Done! You're sharing the list."), { tone: 'ok' });
    } catch {
      toast(L('No se pudo conectar a la lista compartida', "Couldn't connect to the shared list"), { tone: 'warn' });
    }
    history.replaceState(null, '', location.pathname + location.search);
    setInvite('');
  };

  const tabs: [Tab, string, typeof ListChecks][] = [
    ['list', L('Lista', 'List'), ListChecks],
    ['prices', L('Precios', 'Prices'), Tag],
    ['spending', L('Gastos', 'Spending'), BarChart3],
    ['settings', L('Ajustes', 'Settings'), Settings],
  ];
  const needsName = !prefs.onboarded && !invite;

  return (
    <div className="app">
      <header className="topbar">
        <h1>🛒 Súper Lista</h1>
        {prefs.household && (
          <span className={'sync ' + sync.state} title={sync.state}>
            {sync.state === 'synced' ? <Cloud size={18} /> : <CloudOff size={18} />}
            <span>{sync.state === 'synced' ? L('Compartida', 'Shared') : sync.state === 'connecting' ? L('Conectando', 'Connecting') : L('Sin conexión', 'Offline')}</span>
          </span>
        )}
      </header>

      <main>
        {tab === 'list' && <ListScreen />}
        {tab === 'prices' && <PricesScreen />}
        {tab === 'spending' && <SpendingScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>

      <nav className="tabbar">
        {tabs.map(([id, label, Icon]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); window.scrollTo(0, 0); }} aria-current={tab === id ? 'page' : undefined}>
            <span className="tab-icon">
              <Icon size={22} />
              {id === 'list' && openCount > 0 && <i>{openCount}</i>}
            </span>
            {label}
          </button>
        ))}
      </nav>

      {needsName && (
        <Sheet title={L('¡Hola! 👋', 'Hi! 👋')} onClose={() => setPrefs({ onboarded: true })}>
          <p className="lead">{L('¿Cómo te llamas? Así se sabe quién agregó cada cosa a la lista.', 'What should we call you? That way everyone knows who added what.')}</p>
          <form onSubmit={(e) => { e.preventDefault(); setPrefs({ name: name.trim(), onboarded: true }); }}>
            <label className="field"><span>{L('Tu nombre', 'Your name')}</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="btn btn-primary wide" type="submit">{L('Empezar', 'Get started')}</button>
          </form>
        </Sheet>
      )}

      {invite && (
        <Sheet title={L('Te invitaron a una lista', "You've been invited to a list")} onClose={() => { history.replaceState(null, '', location.pathname); setInvite(''); }}>
          {isFirebaseConfigured ? (
            <form onSubmit={(e) => { e.preventDefault(); void acceptInvite(); }}>
              <p className="lead">{L('Vas a compartir la lista del súper: lo que agregues aparece al instante en el otro teléfono.', "You're about to share the grocery list: what you add shows up on the other phone right away.")}</p>
              <label className="field"><span>{L('Tu nombre', 'Your name')}</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
              <button className="btn btn-primary wide" type="submit">{L('Unirme a la lista', 'Join the list')}</button>
            </form>
          ) : (
            <div className="notice warn">{L('Esta versión de la app aún no tiene la sincronización configurada.', "This build of the app doesn't have sync configured yet.")}</div>
          )}
        </Sheet>
      )}
      <Toasts />
    </div>
  );
}
