import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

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

export default function PWAInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const [installed, setInstalled] = useState(isStandalone);
  const [dismissed, setDismissed] = useState(false);
  const appleMobile = isAppleMobile();

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setShowIOSHelp(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || dismissed || (!appleMobile && !installEvent)) return null;

  const install = async () => {
    if (appleMobile) {
      setShowIOSHelp((current) => !current);
      return;
    }
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setInstallEvent(null);
    }
  };

  return (
    <aside className="fixed bottom-24 right-4 z-[100] w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-white/60 bg-white/95 p-3 text-slate-900 shadow-2xl backdrop-blur-xl dark:bg-slate-900/95 dark:text-white">
      <div className="flex items-center gap-3">
        <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Install Hi Photos</p>
          <p className="text-xs text-slate-500 dark:text-slate-300">
            {appleMobile ? "Add it to your iPhone or iPad home screen" : "Add the app to your device"}
          </p>
        </div>
        <button type="button" aria-label="Dismiss install prompt" onClick={() => setDismissed(true)} className="rounded-full p-2 hover:bg-slate-200/70 dark:hover:bg-white/10">
          <X size={18} />
        </button>
      </div>
      <button type="button" onClick={install} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900">
        {appleMobile ? <Share size={17} /> : <Download size={17} />}
        {appleMobile ? "How to install" : "Install app"}
      </button>
      {showIOSHelp && appleMobile && (
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-200">
          <li>Open this page in Safari.</li>
          <li>Tap the Share button at the bottom of Safari.</li>
          <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong>. Hi Photos will appear like an app.</li>
        </ol>
      )}
    </aside>
  );
}
