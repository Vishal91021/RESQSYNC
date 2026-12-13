import queue
from flask import Blueprint, Response, stream_with_context
from src.services.event_bus import event_bus

stream_bp = Blueprint("stream", __name__, url_prefix="/api")


@stream_bp.get("/stream")
def sse_stream():
    def generate():
        q = event_bus.subscribe()
        try:
            yield "event: connected\ndata: {\"status\": \"live\"}\n\n"
            while True:
                try:
                    event_type, payload = q.get(timeout=20)
                    yield f"event: {event_type}\ndata: {payload}\n\n"
                except queue.Empty:
                    yield ": keepalive\n\n"
        finally:
            event_bus.unsubscribe(q)

    return Response(
        stream_with_context(generate()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
