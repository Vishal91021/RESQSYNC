import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Vapi from '@vapi-ai/web';
import {
  AlertCircle,
  Bot,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const VAPI_PUBLIC_KEY = (import.meta.env.VITE_VAPI_PUBLIC_KEY || '').trim();
const VAPI_ASSISTANT_ID = (import.meta.env.VITE_VAPI_ASSISTANT_ID || '').trim();

const QUICK_PROMPTS = [
  'Guide me through reporting an incident',
  'How does RESQSYNC resource matching work?',
  'Summarize available emergency response modules',
];

function extractErrorMessage(err) {
  if (!err) return 'Unable to connect to Vapi assistant.';
  if (typeof err === 'string') return err;
  if (err.error?.message) return String(err.error.message);
  if (err.message) return String(err.message);
  if (err.errorMsg) return String(err.errorMsg);
  return 'Voice session encountered a connection or microphone error.';
}

export function VoiceAssistantWidget() {
  const { user } = useAuth();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | connecting | active
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [draft, setDraft] = useState('');
  const [livePartial, setLivePartial] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: 'RESQSYNC AI Assistant ready. Start a live voice session or type a question below.',
    },
  ]);

  const vapiRef = useRef(null);
  const pendingTextQueueRef = useRef([]);
  const preferredMuteRef = useRef(false);
  const feedEndRef = useRef(null);

  const isConfigured = Boolean(VAPI_PUBLIC_KEY && VAPI_ASSISTANT_ID);

  const roleBadge = useMemo(() => {
    if (!user) return 'Public Mode';
    if (user.role === 'Viewer' || user.role === 'citizen') return `${user.role} (Read-Only)`;
    return user.role;
  }, [user]);

  useEffect(() => {
    if (open) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, livePartial, open]);

  useEffect(() => {
    if (!isConfigured) return undefined;

    const client = new Vapi(VAPI_PUBLIC_KEY);
    vapiRef.current = client;

    const handleCallStart = () => {
      setStatus('active');
      setErrorMsg('');
      if (preferredMuteRef.current) {
        try {
          client.setMuted(true);
          setMuted(true);
        } catch {
          // ignore if track isn't ready yet
        }
      }
      if (pendingTextQueueRef.current.length > 0) {
        const queued = [...pendingTextQueueRef.current];
        pendingTextQueueRef.current = [];
        queued.forEach((text) => {
          try {
            client.send({
              type: 'add-message',
              message: { role: 'user', content: text },
              triggerResponseEnabled: true,
            });
          } catch (sendErr) {
            setErrorMsg(extractErrorMessage(sendErr));
          }
        });
      }
    };

    const handleCallEnd = () => {
      setStatus('idle');
      setSpeaking(false);
      setVolumeLevel(0);
      setLivePartial(null);
      setMuted(false);
      preferredMuteRef.current = false;
    };

    const handleSpeechStart = () => setSpeaking(true);
    const handleSpeechEnd = () => setSpeaking(false);
    const handleVolumeLevel = (lvl) => setVolumeLevel(Math.min(1, Math.max(0, Number(lvl) || 0)));

    const handleMessage = (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'transcript') {
        const text = (msg.transcript || '').trim();
        if (!text) return;
        const role = msg.role === 'user' ? 'user' : 'assistant';
        if (msg.transcriptType === 'partial') {
          setLivePartial({ role, text });
          return;
        }
        if (msg.transcriptType === 'final') {
          setLivePartial(null);
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === role && last.text === text) {
              return prev;
            }
            return [
              ...prev.slice(-40),
              { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role, text },
            ];
          });
        }
      }
    };

    const handleError = (err) => {
      setStatus('idle');
      setSpeaking(false);
      setVolumeLevel(0);
      setErrorMsg(extractErrorMessage(err));
    };

    client.on('call-start', handleCallStart);
    client.on('call-end', handleCallEnd);
    client.on('speech-start', handleSpeechStart);
    client.on('speech-end', handleSpeechEnd);
    client.on('volume-level', handleVolumeLevel);
    client.on('message', handleMessage);
    client.on('error', handleError);
    client.on('call-start-failed', handleError);

    return () => {
      client.removeListener('call-start', handleCallStart);
      client.removeListener('call-end', handleCallEnd);
      client.removeListener('speech-start', handleSpeechStart);
      client.removeListener('speech-end', handleSpeechEnd);
      client.removeListener('volume-level', handleVolumeLevel);
      client.removeListener('message', handleMessage);
      client.removeListener('error', handleError);
      client.removeListener('call-start-failed', handleError);
      try {
        client.stop();
      } catch {
        // ignore cleanup error when idle
      }
      vapiRef.current = null;
    };
  }, [isConfigured]);

  const startSession = async ({ startMuted = false } = {}) => {
    if (!isConfigured || !vapiRef.current) {
      setErrorMsg('Vapi client environment variables are not configured.');
      return;
    }
    if (status === 'connecting' || status === 'active') return;

    setErrorMsg('');
    setStatus('connecting');
    preferredMuteRef.current = startMuted;
    setMuted(startMuted);

    try {
      await vapiRef.current.start(VAPI_ASSISTANT_ID, {
        variableValues: {
          platform: 'RESQSYNC',
          route: location.pathname,
          userRole: user?.role || 'Visitor',
          authenticated: user ? 'true' : 'false',
        },
      });
    } catch (err) {
      setStatus('idle');
      setMuted(false);
      preferredMuteRef.current = false;
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const stopSession = async () => {
    pendingTextQueueRef.current = [];
    if (!vapiRef.current) return;
    try {
      await vapiRef.current.stop();
    } catch {
      // force clean local reset
    }
    setStatus('idle');
    setSpeaking(false);
    setVolumeLevel(0);
    setMuted(false);
    preferredMuteRef.current = false;
  };

  const toggleMute = () => {
    if (!vapiRef.current || status !== 'active') return;
    const nextMuted = !muted;
    vapiRef.current.setMuted(nextMuted);
    setMuted(nextMuted);
  };

  const sendTextMessage = async (rawText) => {
    const text = (rawText || '').trim();
    if (!text) return;
    setDraft('');
    setErrorMsg('');

    setMessages((prev) => [
      ...prev.slice(-40),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role: 'user', text },
    ]);

    if (!isConfigured || !vapiRef.current) {
      setErrorMsg('Configure VITE_VAPI_PUBLIC_KEY and VITE_VAPI_ASSISTANT_ID in .env.local.');
      return;
    }

    if (status === 'active') {
      try {
        vapiRef.current.send({
          type: 'add-message',
          message: { role: 'user', content: text },
          triggerResponseEnabled: true,
        });
      } catch (err) {
        setErrorMsg(extractErrorMessage(err));
      }
      return;
    }

    // Start a Vapi session muted by default when initiating via text chat
    pendingTextQueueRef.current.push(text);
    if (status === 'idle') {
      await startSession({ startMuted: true });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendTextMessage(draft);
  };

  return (
    <div className="vapi-widget-root" aria-live="polite">
      {open && (
        <section className="vapi-panel" aria-label="RESQSYNC AI Voice and Chat Assistant">
          <header className="vapi-panel-header">
            <div className="vapi-brand-row">
              <div className={`vapi-avatar ${status === 'active' ? 'active' : ''}`}>
                <Bot size={17} />
              </div>
              <div>
                <div className="vapi-title">RESQSYNC Assistant</div>
                <div className="vapi-subtitle">
                  <span className={`vapi-status-dot ${status}`} />
                  <span>
                    {status === 'active'
                      ? speaking
                        ? 'Assistant speaking'
                        : muted
                          ? 'Connected (Mic muted)'
                          : 'Listening live'
                      : status === 'connecting'
                        ? 'Connecting session...'
                        : roleBadge}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="vapi-icon-btn"
              onClick={() => setOpen(false)}
              aria-label="Minimize assistant"
              title="Minimize"
            >
              <X size={16} />
            </button>
          </header>

          {/* Voice Session Control Strip */}
          <div className="vapi-voice-bar">
            {status === 'idle' ? (
              <button
                type="button"
                className="vapi-call-btn start"
                onClick={() => startSession({ startMuted: false })}
                disabled={!isConfigured}
              >
                <Phone size={14} />
                <span>Start Voice Call</span>
              </button>
            ) : (
              <button
                type="button"
                className="vapi-call-btn end"
                onClick={stopSession}
              >
                <PhoneOff size={14} />
                <span>{status === 'connecting' ? 'Cancel' : 'End Call'}</span>
              </button>
            )}

            <button
              type="button"
              className={`vapi-mute-btn ${muted ? 'muted' : ''}`}
              onClick={toggleMute}
              disabled={status !== 'active'}
              aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
              title={muted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {muted ? <MicOff size={14} /> : <Mic size={14} />}
              <span>{muted ? 'Muted' : 'Mic On'}</span>
            </button>

            <div className="vapi-meter" title="Assistant audio activity">
              <Volume2 size={13} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
              <div className="vapi-meter-track">
                <div
                  className="vapi-meter-fill"
                  style={{ width: `${Math.max(status === 'active' ? 8 : 0, Math.round(volumeLevel * 100))}%` }}
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="vapi-error-banner" role="alert">
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Transcript / Chat Messages */}
          <div className="vapi-messages">
            {messages.map((item) => (
              <div key={item.id} className={`vapi-msg ${item.role}`}>
                <span className="vapi-msg-sender">{item.role === 'user' ? 'You' : 'RESQSYNC AI'}</span>
                <div className="vapi-msg-bubble">{item.text}</div>
              </div>
            ))}
            {livePartial && (
              <div className={`vapi-msg ${livePartial.role} partial`}>
                <span className="vapi-msg-sender">
                  {livePartial.role === 'user' ? 'You' : 'RESQSYNC AI'}...
                </span>
                <div className="vapi-msg-bubble">{livePartial.text}</div>
              </div>
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Starter Prompts */}
          {messages.length <= 1 && (
            <div className="vapi-prompts">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="vapi-prompt-chip"
                  onClick={() => sendTextMessage(prompt)}
                >
                  <Sparkles size={11} />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          )}

          {/* Chat Input */}
          <form className="vapi-input-form" onSubmit={handleSubmit}>
            <input
              type="text"
              className="vapi-text-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isConfigured
                  ? 'Ask a question or type command...'
                  : 'Set VITE_VAPI_PUBLIC_KEY & ASSISTANT_ID'
              }
              aria-label="Message RESQSYNC Assistant"
              disabled={!isConfigured}
            />
            <button
              type="submit"
              className="vapi-send-btn"
              disabled={!isConfigured || !draft.trim()}
              aria-label="Send message"
            >
              <Send size={14} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`vapi-launcher ${open ? 'open' : ''} ${status === 'active' ? 'live' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Toggle RESQSYNC AI Voice & Chat Assistant"
      >
        <span className="vapi-launcher-icon">
          {status === 'active' ? <Mic size={17} /> : <MessageSquare size={17} />}
        </span>
        <span className="vapi-launcher-label">
          {status === 'active' ? 'Voice Live' : 'AI Assistant'}
        </span>
      </button>
    </div>
  );
}
