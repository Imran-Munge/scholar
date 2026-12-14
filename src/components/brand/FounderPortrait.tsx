import { useState } from 'react';

export function FounderPortrait() {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageUnavailable, setImageUnavailable] = useState(false);
  const alt = 'Imran Arif Munge, Founder and Creator of Backbench';

  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100">
      {!imageLoaded && (
        <div role="img" aria-label={alt} className="absolute inset-0 flex flex-col items-center justify-center gap-4">
          <span className="flex h-24 w-24 items-center justify-center rounded-full border border-neutral-300 bg-white text-3xl font-semibold tracking-tight text-neutral-800">
            IM
          </span>
          <span className="text-xs font-medium text-neutral-600">Founder portrait</span>
        </div>
      )}
      {!imageUnavailable && (
        // Add Imran's approved photograph at this path; the portrait frame needs no layout changes.
        <img
          src="/images/founder/imran-arif-munge.webp"
          alt={alt}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageUnavailable(true)}
        />
      )}
    </div>
  );
}
