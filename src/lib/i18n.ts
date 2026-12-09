import { usePrefs } from './prefs';

/** Two languages, written side by side where they are used: L('Agregar', 'Add'). */
export type Tr = (es: string, en: string) => string;

export function useL(): Tr {
  const { lang } = usePrefs();
  return (es, en) => (lang === 'en' ? en : es);
}
