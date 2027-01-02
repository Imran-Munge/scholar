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

let previewModulePromise: Promise<PreviewModule> | undefined;
let officeModulePromise: Promise<OfficeModule> | undefined;

function getExtension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() ?? '';
}

function loadPreviewModule(): Promise<PreviewModule> {
  return (previewModulePromise ??= import(
    /* @vite-ignore */ `https://esm.sh/@doc-preview/js@${PREVIEW_VERSION}`
  ) as Promise<PreviewModule>);
}

function loadOfficeModule(): Promise<OfficeModule> {
  return (officeModulePromise ??= import(
    /* @vite-ignore */ `https://esm.sh/@doc-preview/office@${PREVIEW_VERSION}`
  ) as Promise<OfficeModule>);
}

function ensurePreviewStyles(): void {
  if (document.getElementById(PREVIEW_CSS_ID)) return;

  const stylesheet = document.createElement('link');
  stylesheet.id = PREVIEW_CSS_ID;
  stylesheet.rel = 'stylesheet';
  stylesheet.href = `https://cdn.jsdelivr.net/npm/@doc-preview/themes@${PREVIEW_VERSION}/doc-preview.css`;
  document.head.appendChild(stylesheet);
}

interface NoteFilePreviewProps {
  url: string;
  fileName: string;
}

export function NoteFilePreview({ url, fileName }: NoteFilePreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const extension = getExtension(fileName);
  const isImage = ['png', 'jpg', 'jpeg', 'webp'].includes(extension);
  const isPdf = extension === 'pdf';
  const isNativePreview = isImage || isPdf;

  useEffect(() => {
    setError(null);
    setLoading(!isNativePreview);
    if (isNativePreview) return;

    let cancelled = false;
    let instance: PreviewInstance | undefined;

    const loadPreview = async () => {
      try {
        ensurePreviewStyles();
        const previewPromise = loadPreviewModule();
        const officePromise = ['doc', 'ppt', 'pptx'].includes(extension)
          ? loadOfficeModule()
          : null;
        const [previewModule, officeModule] = await Promise.all([
          previewPromise,
          officePromise,
        ]);

        if (cancelled || !hostRef.current) return;
        officeModule?.registerOfficePreviewRenderers();
        instance = previewModule.createDocPreview(hostRef.current, {
          documents: [{ uri: url, fileName }],
          onPhaseChange: (event) => {
            if (cancelled) return;
            if (event.phase === 'ready') setLoading(false);
            if (event.phase === 'error') {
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
  }, [extension, fileName, isNativePreview, url]);

  if (isImage) {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-auto bg-neutral-100 p-3">
        <img
          src={url}
          alt={fileName}
          decoding="async"
          className="max-h-full max-w-full object-contain"
        />
      </div>
    );
  }

  if (isPdf) {
    return (
      <iframe
        src={url}
        title={`PDF preview: ${fileName}`}
        className="h-full min-h-[420px] w-full border-0 bg-white"
        onLoad={() => setLoading(false)}
      />
    );
  }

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
