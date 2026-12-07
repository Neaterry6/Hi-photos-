import { useEffect, useState } from "react";
import { Download, Share, X, MonitorDown } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isAppleMobile() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent);
}

function isDesktop() {
  return !isAppleMobile() && !isAndroid();
}

export default function PWAInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(isStandalone);
  const [dismissed, setDismissed] = useState(false);
  const appleMobile = isAppleMobile();
  const android = isAndroid();
  const desktop = isDesktop();

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setShowHelp(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || dismissed) return null;

  const install = async () => {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setInstallEvent(null);
        return;
      }
    }
    setShowHelp((current) => !current);
  };

  return (
    <aside className="fixed bottom-24 right-4 z-[100] w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-white/60 bg-white/95 p-3 text-slate-900 shadow-2xl backdrop-blur-xl dark:bg-slate-900/95 dark:text-white">
      <div className="flex items-center gap-3">
        <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Install Hi Photos</p>
          <p className="text-xs text-slate-500 dark:text-slate-300">
            {appleMobile ? "Add to your iPhone or iPad Home Screen" : android ? "Install on your Android phone" : "Install on your computer"}
          </p>
        </div>
        <button type="button" aria-label="Dismiss install prompt" onClick={() => setDismissed(true)} className="rounded-full p-2 hover:bg-slate-200/70 dark:hover:bg-white/10">
          <X size={18} />
        </button>
      </div>
      <button type="button" onClick={install} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900">
        {appleMobile ? <Share size={17} /> : installEvent ? <Download size={17} /> : <MonitorDown size={17} />}
        {installEvent ? "Install app" : "How to install"}
      </button>
      {showHelp && (
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-200">
          {appleMobile ? (
            <>
              <li>Open this page in Safari (not an in-app browser).</li>
              <li>Tap Safari's Share button.</li>
              <li>Choose <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> to install Hi Photos.</li>
            </>
          ) : android ? (
            <>
              <li>Open this page in Chrome.</li>
              <li>Tap the three-dot menu.</li>
              <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              <li>Confirm. Hi Photos will appear in your apps.</li>
            </>
          ) : (
            <>
              <li>Open this page in Chrome or Microsoft Edge.</li>
              <li>Use the install icon in the address bar, or open the browser menu.</li>
              <li>Choose <strong>Install Hi Photos</strong> or <strong>Apps → Install this site as an app</strong>.</li>
              <li>Confirm to add Hi Photos to your computer.</li>
            </>
          )}
        </ol>
      )}
    </aside>
  );
}
