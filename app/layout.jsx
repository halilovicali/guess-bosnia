import './globals.css';
import { DEFAULT_LOCALE, messages } from '../lib/locales.js';

export const metadata = { title: messages[DEFAULT_LOCALE].title };
export const viewport = { themeColor: '#e9dfff' };

export default function RootLayout({ children }) {
  return <html lang={DEFAULT_LOCALE}><body>{children}</body></html>;
}
