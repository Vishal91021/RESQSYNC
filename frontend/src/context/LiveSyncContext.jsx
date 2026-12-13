import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getApiBaseUrl } from '../api/client';

const LiveSyncContext = createContext(null);

const EVENT_MESSAGES = {
  'incident.created': (p) => `New incident: ${p.data?.title || 'Emergency reported'}`,
  'incident.updated': (p) => `Incident updated: ${p.data?.title || `#${p.data?.id}`}`,
  'incident.deleted': (p) => `Incident #${p.data?.id || ''} deleted`,
  'dispatch.created': (p) => `Dispatched ${p.data?.callsign || 'unit'} to #${p.data?.incident_id}`,
  'dispatch.updated': (p) => `Dispatch ${p.data?.callsign || ''}: ${p.data?.status || 'updated'}`,
  'unit.updated': () => 'Responder unit status synchronized',
  'shelter.updated': (p) => `Shelter updated: ${p.data?.name || 'Safe zone'}`,
  'resource.updated': (p) => `Resource updated: ${p.data?.name || 'Inventory'}`,
  'resource.deleted': (p) => `Resource #${p.data?.id || ''} removed`,
  'team.updated': (p) => `Team updated: ${p.data?.team_name || 'Rescue team'}`,
  'team.deleted': (p) => `Team #${p.data?.id || ''} removed`,
  'decision.recorded': (p) =>
    `Coordinator decision recorded (${p.data?.decision_type || 'update'})`,
};

export function LiveSyncProvider({ children }) {
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState([]);
  const listenersRef = useRef(new Set());

  const pushToast = useCallback((message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    const source = new EventSource(`${getApiBaseUrl()}/stream`);

    const handleConnected = () => setConnected(true);
    source.onopen = handleConnected;
    source.addEventListener('connected', handleConnected);
    source.onerror = () => setConnected(false);

    const eventTypes = Object.keys(EVENT_MESSAGES);
    const handlers = {};

    eventTypes.forEach((evtType) => {
      handlers[evtType] = (e) => {
        try {
          const parsed = JSON.parse(e.data);
          pushToast(EVENT_MESSAGES[evtType](parsed));
          listenersRef.current.forEach((cb) => cb(evtType, parsed));
        } catch {
          // ignore malformed event frames
        }
      };
      source.addEventListener(evtType, handlers[evtType]);
    });

    return () => {
      source.removeEventListener('connected', handleConnected);
      eventTypes.forEach((evtType) => source.removeEventListener(evtType, handlers[evtType]));
      source.close();
    };
  }, [pushToast]);

  const subscribe = useCallback((callback) => {
    listenersRef.current.add(callback);
    return () => listenersRef.current.delete(callback);
  }, []);

  return (
    <LiveSyncContext.Provider value={{ connected, subscribe, pushToast }}>
      {children}
      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              {t.message}
            </div>
          ))}
        </div>
      )}
    </LiveSyncContext.Provider>
  );
}

export function useLiveSync() {
  const ctx = useContext(LiveSyncContext);
  if (!ctx) throw new Error('useLiveSync must be used inside LiveSyncProvider');
  return ctx;
}
