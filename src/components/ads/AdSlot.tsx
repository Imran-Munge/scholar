import { useEffect, useRef, useState } from 'react';

type AdPlacement = 'notes' | 'question-papers' | 'opportunities';

type AdEnvironment = ImportMetaEnv & {
  readonly VITE_ADS_ENABLED?: string;
  readonly VITE_ADSENSE_CLIENT_ID?: string;
  readonly VITE_ADSENSE_SLOT_NOTES?: string;
  readonly VITE_ADSENSE_SLOT_PAPERS?: string;
  readonly VITE_ADSENSE_SLOT_OPPORTUNITIES?: string;
};

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

const env = import.meta.env as AdEnvironment;
const clientId = env.VITE_ADSENSE_CLIENT_ID?.trim() ?? '';
const slotIds: Record<AdPlacement, string> = {
  notes: env.VITE_ADSENSE_SLOT_NOTES?.trim() ?? '',
  'question-papers': env.VITE_ADSENSE_SLOT_PAPERS?.trim() ?? '',
  opportunities: env.VITE_ADSENSE_SLOT_OPPORTUNITIES?.trim() ?? '',
};

let adsenseLoadPromise: Promise<void> | null = null;

function loadAdSense(): Promise<void> {
  if (adsenseLoadPromise) return adsenseLoadPromise;

  adsenseLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-backbench-adsense="true"]',
    );

    if (existing) {
      if (window.adsbygoogle) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('AdSense failed to load')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.backbenchAdsense = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('AdSense failed to load'));
    document.head.appendChild(script);
  });

  return adsenseLoadPromise;
}

type AdSlotProps = {
  placement: AdPlacement;
};

export function AdSlot({ placement }: AdSlotProps) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const pushed = useRef(false);
  const slotId = slotIds[placement];

  const enabled =
    env.VITE_ADS_ENABLED === 'true' &&
    /^ca-pub-\d{16}$/.test(clientId) &&
    /^\d+$/.test(slotId);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    void loadAdSense()
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!ready || failed || pushed.current) return;

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushed.current = true;
    } catch {
      setFailed(true);
    }
  }, [failed, ready]);

  if (!enabled || failed || !ready) return null;

  return (
    <div
      className="col-span-full w-full overflow-hidden rounded-xl border border-neutral-200 bg-white p-3"
      aria-label="Advertisement"
    >
      <p className="mb-2 text-center text-[10px] font-medium uppercase tracking-[0.12em] text-neutral-400">
        Advertisement
      </p>
      <ins
        className="adsbygoogle block min-h-[100px] w-full"
        style={{ display: 'block' }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
