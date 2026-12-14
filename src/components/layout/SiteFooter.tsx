import { Link } from 'react-router-dom';

export function SiteFooter() {
  return (
    <footer className="site-footer border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid gap-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-10">
          <div className="space-y-3">
            <Link to="/" className="nav-link inline-flex min-h-11 items-center gap-2 rounded-lg pr-2">
              <img src="/android-chrome-192x192.png" alt="" className="h-9 w-9 rounded-md object-cover" />
              <span className="text-base font-semibold tracking-tight text-neutral-950">Backbench</span>
            </Link>
            <p className="text-sm font-medium text-neutral-800">From Backbench to Big Things.</p>
            <p className="text-sm text-neutral-600">
              A product of{' '}
              <a
                href="https://siketechnologies.com"
                target="_blank"
                rel="noreferrer"
                className="underline decoration-neutral-300 underline-offset-4 hover:text-neutral-950"
              >
                SIKE Technologies
              </a>
              .
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-1 text-sm text-neutral-700 sm:flex sm:max-w-2xl sm:flex-wrap sm:justify-end"
          >
            <Link to="/about" className="footer-nav-link nav-link">About</Link>
            <Link to="/contact" className="footer-nav-link nav-link">Contact</Link>
            <Link to="/privacy" className="footer-nav-link nav-link">Privacy Policy</Link>
            <Link to="/terms" className="footer-nav-link nav-link">Terms of Service</Link>
            <a
              href="https://siketechnologies.com"
              target="_blank"
              rel="noreferrer"
              className="footer-nav-link nav-link"
            >
              SIKE Technologies
            </a>
          </nav>
        </div>

        <p className="mt-7 border-t border-neutral-200 pt-5 text-sm leading-6 text-neutral-600">
          Conceptualised and created by Imran Arif Munge, with support from Maaz Khan and Danish.
        </p>
      </div>
    </footer>
  );
}
