import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import './WebRecovery.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

export function WebRecoveryStatus({ helpHref }: { helpHref: string }) {
  const [offline, setOffline] = useState(() => navigator.onLine === false);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    const updateConnection = () => setOffline(navigator.onLine === false);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    const workers = navigator.serviceWorker;
    let controller = workers?.controller;
    const updateController = () => {
      const next = workers?.controller;
      if (controller && next && controller !== next) setUpdateReady(true);
      controller = next;
    };
    workers?.addEventListener('controllerchange', updateController);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      workers?.removeEventListener('controllerchange', updateController);
    };
  }, []);

  return (
    <div role="status" className="recovery-status">
      {offline ? (
        <>
          <WifiOff size={designFoundations.icon.size.lg} aria-hidden="true" />
          <div><strong>You’re offline.</strong> Keep this tab open to continue. Some photos and audio may need a connection.</div>
        </>
      ) : updateReady ? (
        <>
          <RefreshCw size={designFoundations.icon.size.lg} aria-hidden="true" />
          <div><strong>An update is ready.</strong> Keep cooking. Refresh this tab when you’re finished.</div>
          <a href={helpHref + '#offline'}>About updates</a>
        </>
      ) : null}
    </div>
  );
}
