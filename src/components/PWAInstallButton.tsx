import React, { useState } from 'react';
import { Check, Copy, Download, MonitorDown, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Hide once running inside the installed standalone app window
  if (isInstalled) {
    return null;
  }

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setGuideOpen(true);
  };

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  const buttonClasses =
    variant === 'sidebar'
      ? 'mb-2.5 flex min-h-[40px] w-full items-center justify-between rounded-lg border border-teal-300/35 bg-teal-500/20 px-3 py-2 text-xs font-semibold text-teal-50 transition-colors hover:bg-teal-500/30 focus-visible:outline-2 focus-visible:outline-amber-300'
      : variant === 'login'
      ? 'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-teal-300 bg-gradient-to-r from-teal-600 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-teal-600'
      : 'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 whitespace-nowrap shrink-0 transition-colors hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-teal-600';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={buttonClasses}
        title="Download or install SR Kidney Care as an app on your phone or computer"
      >
        <span className="flex items-center gap-1.5">
          <Download
            className={`h-3.5 w-3.5 shrink-0 ${
              variant === 'sidebar'
                ? 'text-teal-200'
                : variant === 'login'
                ? 'text-teal-100'
                : 'text-teal-700'
            }`}
            aria-hidden="true"
          />
          <span>Download App</span>
        </span>
      </button>

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Download SR Kidney Care App"
        subtitle="Install on Android, iPhone/iPad, Windows, or Mac for full-screen app access."
      >
        <div className="space-y-4">
          {isInstallable ? (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4">
              <p className="text-xs font-semibold text-teal-950">
                Direct App Installation Ready
              </p>
              <p className="mt-1 text-xs leading-relaxed text-teal-800">
                Your browser supports one-click installation. Click below to add SR Kidney Care
                to your home screen or desktop apps.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setGuideOpen(false);
                }}
                className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install Now</span>
              </button>
            </div>
          ) : isIOS ? (
            <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-orange-950">
                <Smartphone className="h-4 w-4 text-orange-600" aria-hidden="true" />
                <span>Install on iPhone or iPad (Safari)</span>
              </div>
              <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-stone-700">
                <li>
                  Tap the <strong className="inline-flex items-center gap-1"><Share className="h-3 w-3" aria-hidden="true" /> Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> in the top-right corner to install the app icon.
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-teal-950">
                  <Smartphone className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>Android (Chrome / Edge)</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-700">
                  Open this link directly in Chrome, tap the <strong>⋮ Menu</strong> button in the
                  top-right corner, and choose <strong>Install app</strong> or{' '}
                  <strong>Add to Home screen</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-orange-950">
                  <MonitorDown className="h-4 w-4 text-orange-600" aria-hidden="true" />
                  <span>Desktop (Windows / Mac Chrome or Edge)</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-700">
                  Click the <strong>Install</strong> icon inside your browser&apos;s address bar, or
                  open the browser menu (<strong>⋮</strong>) → <strong>Cast, save, and share</strong>{' '}
                  → <strong>Install SR Kidney Care</strong>.
                </p>
              </div>

              {appUrl && (
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <p className="text-[11px] font-semibold text-stone-600">
                    App Link (open outside preview frame to install directly)
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-stone-800">
                      {appUrl}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end border-t border-stone-200 pt-3">
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
