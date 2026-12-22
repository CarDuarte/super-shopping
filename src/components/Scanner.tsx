import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Flashlight, Keyboard, Plus, X } from 'lucide-react';
import { addScannedToCart, checkOffWithScan, priceScanned, resolveScan, setChecked, type ScanOutcome } from '../lib/actions';
import { storeDef } from '../lib/catalog';
import { db, useCollection } from '../lib/db';
import { money } from '../lib/format';
import { useL } from '../lib/i18n';
import { cleanEan } from '../lib/match';
import { usePrefs } from '../lib/prefs';
import type { Item } from '../lib/types';
import { AisleIcon } from './art';
import { PriceInput, Sheet } from './ui';

/** Product barcodes only; QR codes and the like on packaging are ignored. */
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const;

interface Detector { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }

async function createDetector(): Promise<Detector> {
  const [{ BarcodeDetector, prepareZXingModule }, wasm] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  // Ship the decoder inside the app instead of fetching it from a CDN: no signal needed in the store.
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path) } });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

export function Scanner({ onClose }: { onClose: () => void }) {
  const L = useL();
  const prefs = usePrefs();
  const items = useCollection('items');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const busy = useRef(false);
  const last = useRef({ code: '', at: 0 });
  const [camError, setCamError] = useState('');
  const [torch, setTorch] = useState<boolean | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const zoomMax = useRef(1);
  const [hit, setHit] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [working, setWorking] = useState(false);
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const [newName, setNewName] = useState('');
  const left = items.filter((i) => !i.checked).length;

  const onCode = useCallback(async (raw: string) => {
    const ean = cleanEan(raw);
    if (ean.length < 7 || busy.current) return;
    // The camera keeps seeing the same package for a moment; don't count it twice.
    if (last.current.code === ean && Date.now() - last.current.at < 3500) return;
    last.current = { code: ean, at: Date.now() };
    busy.current = true;
    setWorking(true);
    navigator.vibrate?.(50);
    // iPhones don't vibrate from a web page, so also flash the frame green.
    setHit(true);
    setTimeout(() => setHit(false), 700);
    try {
      const result = await resolveScan(ean, prefs.store);
      setNewName('');
      // A recognised product that looks like nothing on the list goes straight into the cart.
      // If it could be one of the list items, or has no name yet, the person decides.
      if (result.kind === 'choose' && result.info.name && result.candidates.length === 0) {
        const item = addScannedToCart(result.info, prefs.store);
        setOutcome({ kind: 'added', item, info: result.info, ask: result });
        busy.current = false;
        return;
      }
      setOutcome(result);
      // A "choose" result waits for the person; anything else keeps the camera scanning.
      if (result.kind !== 'choose') busy.current = false;
    } catch {
      busy.current = false;
    } finally {
      setWorking(false);
    }
  }, [prefs.store]);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    // Keep the screen on while scanning; phones dim quickly inside a store.
    let wake: { release(): Promise<void> } | null = null;
    (navigator as any).wakeLock?.request('screen').then((l: any) => { if (stopped) void l.release(); else wake = l; }).catch(() => {});
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
        const track = s.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as any;
        if (caps.torch) setTorch(false);
        // Phones with several rear cameras (S25 Ultra, iPhone Pro) can't focus very close.
        // Continuous focus plus a little zoom lets you hold the phone back, where the code is sharp.
        const tune: Record<string, unknown> = {};
        if (caps.focusMode?.includes?.('continuous')) tune.focusMode = 'continuous';
        if (caps.zoom?.max >= 2) {
          zoomMax.current = Math.min(caps.zoom.max, 3);
          tune.zoom = 2;
          setZoom(2);
        }
        if (Object.keys(tune).length) await track.applyConstraints({ advanced: [tune as any] }).catch(() => {});
        const detector = await createDetector();
        const tick = async () => {
          if (stopped) return;
          if (!busy.current && v.readyState >= 2) {
            try {
              const found = await detector.detect(v);
              if (found[0]) void onCode(found[0].rawValue);
            } catch { /* a frame that can't be read is fine; try the next one */ }
          }
          timer = window.setTimeout(tick, 180);
        };
        void tick();
      } catch (err) {
        setCamError(err instanceof Error ? err.name || err.message : 'error');
        setManual(true);
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream.current?.getTracks().forEach((t) => t.stop());
      void wake?.release().catch(() => {});
    };
  }, [onCode]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as any] });
      setTorch(!torch);
    } catch { /* some phones report a torch they won't switch */ }
  };

  const cycleZoom = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || zoom === null) return;
    const next = zoom >= zoomMax.current ? 1 : zoom + 1;
    try {
      await track.applyConstraints({ advanced: [{ zoom: next } as any] });
      setZoom(next);
    } catch { /* leave the zoom where it was */ }
  };

  const resume = () => { setOutcome(null); busy.current = false; };
  const choose = (item: Item) => {
    if (outcome?.kind !== 'choose') return;
    checkOffWithScan(item, outcome.info, prefs.store);
    setOutcome({ kind: 'checked', item, info: outcome.info });
    busy.current = false;
  };
  const addNew = () => {
    if (outcome?.kind !== 'choose') return;
    const item = addScannedToCart(outcome.info, prefs.store, newName);
    setOutcome({ kind: 'checked', item, info: outcome.info });
    busy.current = false;
  };

  const info = outcome?.info;
  const inCart = outcome?.kind === 'checked' || outcome?.kind === 'added' ? outcome : null;
  const here = prefs.store === 'other' ? L('aquí', 'here') : L(`en ${storeDef(prefs.store).name}`, `at ${storeDef(prefs.store).name}`);
  return (
    <Sheet title={<>{L('Escanear', 'Scan')} <span className="pill">{L(`faltan ${left}`, `${left} left`)}</span></>} onClose={onClose} full>
      <div className="scanner">
        <div className={'scan-view' + (hit ? ' hit' : '')}>
          <video ref={video} playsInline muted />
          {!camError && <div className="scan-frame"><i /></div>}
          {camError && (
            <div className="scan-error">
              {camError === 'NotAllowedError'
                ? L('Sin permiso para usar la cámara. Actívalo en los ajustes del teléfono, o escribe el código abajo.', 'No permission to use the camera. Turn it on in the phone settings, or type the code below.')
                : L('No se pudo abrir la cámara. Puedes escribir el código abajo.', "Couldn't open the camera. You can type the code below.")}
            </div>
          )}
          {working && <div className="scan-working">{L('Buscando…', 'Looking up…')}</div>}
          <div className="scan-tools">
            {zoom !== null && (
              <button className="round-btn" onClick={cycleZoom} aria-label={L(`Zoom ${zoom}×`, `Zoom ${zoom}×`)}>{zoom}×</button>
            )}
            {torch !== null && (
              <button className={'round-btn' + (torch ? ' on' : '')} onClick={toggleTorch} aria-label={L('Linterna', 'Flashlight')} aria-pressed={torch}><Flashlight size={22} /></button>
            )}
            <button className={'round-btn' + (manual ? ' on' : '')} onClick={() => setManual(!manual)} aria-label={L('Escribir código', 'Type code')} aria-pressed={manual}><Keyboard size={20} /></button>
          </div>
        </div>

        {manual && (
          <form className="add-bar" onSubmit={(e) => { e.preventDefault(); last.current = { code: '', at: 0 }; void onCode(code); setCode(''); }}>
            <input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder={L('Código de barras', 'Barcode number')} aria-label={L('Código de barras', 'Barcode number')} />
            <button className="btn btn-primary" type="submit" disabled={cleanEan(code).length < 7}>{L('Buscar', 'Look up')}</button>
          </form>
        )}

        {!outcome && (
          <p className="scan-hint">
            {L(`Apunta al código de barras a un palmo de distancia. Si el producto está en la lista se marca solo, con el precio de ${storeDef(prefs.store).name} cuando se conoce; si no está, se agrega al carrito.`,
              `Point at the barcode from about a hand's width away. If the product is on the list it gets checked off, with the ${storeDef(prefs.store).name} price when it's known; if it isn't, it's added to the cart.`)}
          </p>
        )}

        {outcome && info && (
          <div className={'scan-result ' + outcome.kind}>
            <div className="scan-product">
              {info.image && <img src={info.image} alt="" />}
              <div className="grow">
                <div className="row-name">{info.name ?? L('Producto no reconocido', 'Unrecognised product')}</div>
                <div className="hint">{info.brand ? info.brand + ' · ' : ''}{info.ean}</div>
              </div>
              {info.price ? <span className="price-col"><b className="scan-price">{money(info.price)}</b>{info.remembered && <span className="hint">{L('la última vez', 'last time')}</span>}</span> : null}
            </div>

            {/* The store doesn't say, but the shelf does. The camera waits while it's typed. */}
            {inCart && !info.price && !inCart.item.typed && (
              <label className="scan-ask" onFocus={() => { busy.current = true; }} onBlur={() => { busy.current = false; }}>
                <span className="grow">{L(`¿Cuánto cuesta ${here}?`, `How much is it ${here}?`)}</span>
                <PriceInput
                  onCommit={(price) => {
                    if (!price) return;
                    priceScanned(inCart.item, info, price, prefs.store);
                    setOutcome({ ...inCart, info: { ...info, price } });
                  }}
                  ariaLabel={L(`Precio ${here}`, `Price ${here}`)}
                />
              </label>
            )}

            {outcome.kind === 'checked' && (
              <div className="scan-status ok">
                <Check size={18} strokeWidth={3} />
                <span className="grow">{L(`Marcado: ${outcome.item.name}`, `Checked off: ${outcome.item.name}`)}</span>
                <button className="link" onClick={() => { setChecked(outcome.item, false); resume(); }}>{L('Deshacer', 'Undo')}</button>
              </div>
            )}

            {outcome.kind === 'added' && (
              <div className="scan-status ok">
                <Check size={18} strokeWidth={3} />
                <span className="grow">{L('No estaba en la lista: agregado al carrito', "Wasn't on the list: added to the cart")}</span>
                {/* Undo takes it back out and asks instead, in case it was one of the list items after all. */}
                <button className="link" onClick={() => { void db.remove('items', outcome.item.id); busy.current = true; setOutcome(outcome.ask); }}>{L('Deshacer', 'Undo')}</button>
              </div>
            )}

            {outcome.kind === 'already' && (
              <div className="scan-status">
                <span className="grow">{L(`Ya está en el carrito (×${outcome.item.qty})`, `Already in the cart (×${outcome.item.qty})`)}</span>
                <button className="btn btn-outline btn-sm" onClick={() => { void db.patch('items', outcome.item.id, { qty: outcome.item.qty + 1 }); resume(); }}><Plus size={16} /> {L('Uno más', 'One more')}</button>
                <button className="icon-btn" onClick={resume} aria-label={L('Cerrar', 'Dismiss')}><X size={18} /></button>
              </div>
            )}

            {outcome.kind === 'choose' && (
              <div className="scan-choose">
                {outcome.candidates.length + outcome.others.length > 0 && (
                  <>
                    <div className="section-label">{L('¿Cuál de la lista es?', 'Which list item is it?')}</div>
                    <div className="choose-list">
                      {[...outcome.candidates, ...outcome.others].map((i, idx) => (
                        <button key={i.id} className={idx < outcome.candidates.length ? 'likely' : ''} onClick={() => choose(i)}>
                          <AisleIcon id={i.category} size={1.35} bare /> {i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <div className="section-label">{L('¿No estaba en la lista?', 'Not on the list?')}</div>
                {!info.name && (
                  <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={L('Nombre del producto', 'Product name')} aria-label={L('Nombre del producto', 'Product name')} />
                )}
                <div className="btn-row">
                  <button className="btn btn-primary grow" onClick={addNew} disabled={!info.name && !newName.trim()}><Plus size={18} /> {L('Agregar al carrito', 'Add to cart')}</button>
                  <button className="btn btn-outline" onClick={resume}>{L('Ignorar', 'Skip')}</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
