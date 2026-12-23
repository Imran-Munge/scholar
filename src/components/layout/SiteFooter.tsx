import { ArrowUpRight, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';

export function SiteFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="site-footer border-t border-neutral-800 bg-neutral-950 text-white">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-14 lg:px-10">
        <div className="grid gap-10 border-b border-white/15 pb-10 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
          <div className="max-w-md space-y-5">
            <Link
              to="/"
              aria-label="Backbench home"
              className="inline-flex min-h-11 items-center gap-3 rounded-lg pr-2 text-white transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-neutral-950"
            >
              <img
                src="/android-chrome-192x192.png"
                alt=""
                width="40"
                height="40"
                className="h-10 w-10 rounded-xl object-cover"
              />
              <span className="text-xl font-bold tracking-tight">Backbench</span>
            </Link>

            <div className="space-y-2">
              <p className="text-lg font-semibold tracking-tight text-white">
                From Backbench to Big Things.
              </p>
              <p className="max-w-sm text-sm leading-6 text-neutral-400">
                Learn, connect, explore opportunities, and turn your next idea into something real.
              </p>
            </div>

            <a
              href="https://siketechnologies.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-neutral-300 underline decoration-neutral-600 underline-offset-4 transition-colors hover:text-white hover:decoration-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-neutral-950"
            >
              A product of SIKE Technologies
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>

          <nav aria-label="Explore Backbench" className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
              Explore
            </h2>
            <ul className="space-y-2">
              <li><Link to="/about" className="footer-nav-link inline-flex items-center text-sm text-neutral-300 hover:text-white">About Backbench</Link></li>
              <li><Link to="/reviews" className="footer-nav-link inline-flex items-center text-sm text-neutral-300 hover:text-white">Student reviews</Link></li>
              <li><Link to="/contact" className="footer-nav-link inline-flex items-center text-sm text-neutral-300 hover:text-white">Contact</Link></li>
            </ul>
          </nav>

          <div className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
              Get in touch
            </h2>
            <a
              href="mailto:imran@siketechnologies.com"
              className="inline-flex min-h-11 items-center gap-2 text-sm text-neutral-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-neutral-950"
            >
              <Mail aria-hidden="true" className="h-4 w-4 shrink-0" />
              imran@siketechnologies.com
            </a>
            <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-sm">
              <Link to="/privacy" className="footer-nav-link inline-flex items-center text-neutral-400 hover:text-white">Privacy Policy</Link>
              <Link to="/terms" className="footer-nav-link inline-flex items-center text-neutral-400 hover:text-white">Terms of Service</Link>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-6 text-xs leading-5 text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {currentYear} SIKE Technologies. All rights reserved.</p>
          <p>
            Created by <span className="font-medium text-neutral-300">Imran Arif Munge</span>
            <span aria-hidden="true"> · </span>
            With support from Maaz Khan and Danish.
          </p>
        </div>
      </div>
    </footer>
  );
}
