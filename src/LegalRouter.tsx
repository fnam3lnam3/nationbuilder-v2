import App from './App';
import PrivacyPolicy from './components/PrivacyPolicy';
import TermsOfService from './components/TermsOfService';
import DataDisclosure from './components/DataDisclosure';

/**
 * The app has no router, so the three legal pages are served by path.
 * Netlify already sends every unknown path to index.html, so /privacy,
 * /terms and /data work as direct links.
 */
const goHome = () => window.location.assign('/');

export function LegalFooter() {
  return (
    <footer className="bg-gray-900 text-gray-400 text-sm py-4 px-6 text-center">
      <a href="/privacy" className="hover:text-white">Privacy Policy</a>
      <span className="mx-3">&middot;</span>
      <a href="/terms" className="hover:text-white">Terms of Service</a>
      <span className="mx-3">&middot;</span>
      <a href="/data" className="hover:text-white">How we use your data</a>
    </footer>
  );
}

export default function LegalRouter() {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/privacy') return <PrivacyPolicy onBack={goHome} />;
  if (path === '/terms') return <TermsOfService onBack={goHome} />;
  if (path === '/data') return <DataDisclosure onBack={goHome} />;
  return (
    <>
      <App />
      <LegalFooter />
    </>
  );
}
