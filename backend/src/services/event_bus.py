import json
import queue
import threading
from datetime import datetime, timezone


class EventBus:
    """Thread-safe in-process pub/sub broadcaster for Server-Sent Events."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: set[queue.Queue] = set()

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=100)
        with self._lock:
            self._subscribers.add(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            self._subscribers.discard(q)

    def publish(self, event_type: str, data: dict) -> None:
        payload = json.dumps({
            "type": event_type,
            "data": data,
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        })
        with self._lock:
            subscribers = list(self._subscribers)

        for q in subscribers:
            try:
                q.put_nowait((event_type, payload))
            except queue.Full:
                # Drop oldest unread event if a slow consumer falls behind
                try:
                    q.get_nowait()
                    q.put_nowait((event_type, payload))
                except queue.Empty:
                    pass


event_bus = EventBus()
