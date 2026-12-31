import { useEffect, useRef, useState } from 'react';

type PreviewInstance = {
  destroy?: () => void;
};

type PreviewModule = {
  createDocPreview: (
    host: HTMLElement,
    options: {
      documents: Array<{ uri: string; fileName: string }>;
      onPhaseChange?: (event: { phase?: string; message?: string }) => void;
    },
  ) => PreviewInstance;
};

type OfficeModule = {
  registerOfficePreviewRenderers: () => void;
};

const PREVIEW_VERSION = '1.2.1';
const PREVIEW_CSS_ID = 'backbench-document-preview-theme';

interface NoteFilePreviewProps {
  url: string;
  fileName: string;
}

export function NoteFilePreview({ url, fileName }: NoteFilePreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setError(null);
    setLoading(true);
    let cancelled = false;
    let instance: PreviewInstance | undefined;

    const loadPreview = async () => {
      try {
        if (!document.getElementById(PREVIEW_CSS_ID)) {
          const stylesheet = document.createElement('link');
          stylesheet.id = PREVIEW_CSS_ID;
          stylesheet.rel = 'stylesheet';
          stylesheet.href = `https://cdn.jsdelivr.net/npm/@doc-preview/themes@${PREVIEW_VERSION}/doc-preview.css`;
          stylesheet.onerror = () => setError('The document viewer styles could not be loaded. Please check your connection and retry.');
          document.head.appendChild(stylesheet);
        }

        const jsModuleUrl = `https://esm.sh/@doc-preview/js@${PREVIEW_VERSION}`;
        const previewModule = await import(/* @vite-ignore */ jsModuleUrl) as PreviewModule;
        const extension = fileName.split('.').pop()?.toLowerCase() || '';
        if (['doc', 'ppt', 'pptx'].includes(extension)) {
          const officeModuleUrl = `https://esm.sh/@doc-preview/office@${PREVIEW_VERSION}`;
          const officeModule = await import(/* @vite-ignore */ officeModuleUrl) as OfficeModule;
          officeModule.registerOfficePreviewRenderers();
        }

        if (cancelled || !hostRef.current) return;
        instance = previewModule.createDocPreview(hostRef.current, {
          documents: [{ uri: url, fileName }],
          onPhaseChange: (event) => {
            if (event.phase === 'ready' && !cancelled) setLoading(false);
            if (event.phase === 'error' && !cancelled) {
              setLoading(false);
              setError(event.message || 'This file could not be previewed in the browser.');
            }
          },
        });
      } catch (previewError) {
        if (!cancelled) {
          setLoading(false);
          setError(previewError instanceof Error
            ? previewError.message
            : 'The document preview service could not be loaded.');
        }
      }
    };

    void loadPreview();
    return () => {
      cancelled = true;
      instance?.destroy?.();
    };
  }, [fileName, url]);

  return (
    <div className="relative h-full w-full overflow-auto bg-white">
      <div ref={hostRef} className="h-full min-h-[420px] w-full" />
      {loading && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-white p-6 text-center text-sm text-neutral-500">
          Preparing your document preview...
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-white p-6 text-center text-sm text-neutral-600">
          {error}
        </div>
      )}
    </div>
  );
}
