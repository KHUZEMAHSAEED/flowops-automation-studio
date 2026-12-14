import React, { useEffect, useRef, useState } from 'react';

function renderFormattedLine(line, lineIdx) {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <React.Fragment key={lineIdx}>
      {tokens.map((tok, i) => {
        if (tok.startsWith('**') && tok.endsWith('**')) {
          return <strong key={i}>{tok.slice(2, -2)}</strong>;
        }
        if (tok.startsWith('`') && tok.endsWith('`')) {
          return (
            <code key={i} className="inline-code">
              {tok.slice(1, -1)}
            </code>
          );
        }
        return <React.Fragment key={i}>{tok}</React.Fragment>;
      })}
    </React.Fragment>
  );
}

function RichCard({ card }) {
  if (!card || !card.type) return null;

  if (card.type === 'tracking') {
    const step = card.status === 'Dispatched' ? 3 : card.status === 'COD-Confirmed' ? 2 : 1;
    return (
      <div className="wa-card">
        <div className="wa-card-top">
          <span className="badge badge-info">{card.courier}</span>
          <code>{card.tracking_code}</code>
        </div>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, margin: '0.35rem 0 0.2rem' }}>
          Order #{card.order_code} · {card.city}
        </div>
        {(card.current_location || card.eta) && (
          <div className="muted" style={{ fontSize: '0.72rem', marginBottom: '0.3rem' }}>
            {card.current_location && <div>Hub: {card.current_location}</div>}
            {card.eta && (
              <div>
                ETA: <strong>{card.eta}</strong> {card.provider_mode ? `(${card.provider_mode} adapter)` : ''}
              </div>
            )}
          </div>
        )}
        <div className="track-steps">
          <span className={step >= 1 ? 'done' : ''}>Ordered</span>
          <span className={step >= 2 ? 'done' : ''}>Confirmed</span>
          <span className={step >= 3 ? 'done' : ''}>Dispatched</span>
        </div>
      </div>
    );
  }

  if (card.type === 'location') {
    return (
      <div className="wa-card">
        <div className="wa-map-banner">Google Maps Pin · Verified Clinic</div>
        <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '0.35rem' }}>{card.clinic_name}</div>
        <div className="muted" style={{ fontSize: '0.75rem' }}>{card.address}</div>
        <div className="muted" style={{ fontSize: '0.74rem', marginTop: '0.15rem' }}>{card.hours}</div>
        {card.map_url && (
          <a
            href={card.map_url}
            target="_blank"
            rel="noreferrer"
            style={{ display: 'inline-block', marginTop: '0.35rem', fontSize: '0.76rem', fontWeight: 700, color: 'var(--primary)' }}
          >
            Open Directions →
          </a>
        )}
      </div>
    );
  }

  if (card.type === 'appointment') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #16a34a' }}>
        <div className="wa-card-top">
          <span className="badge badge-success">CONFIRMED VISIT</span>
          <strong>#{card.booking_code}</strong>
        </div>
        <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '0.3rem' }}>{card.service}</div>
        <div className="muted" style={{ fontSize: '0.75rem' }}>{card.doctor}</div>
        <div style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>
          <strong>{card.date}</strong> at <strong>{card.time}</strong> · {card.fee}
        </div>
      </div>
    );
  }

  if (card.type === 'lead_score') {
    const isHot = card.tier === 'Hot';
    return (
      <div className="wa-card">
        <div className="wa-card-top">
          <span className={isHot ? 'badge badge-success' : 'badge badge-warn'}>
            {card.tier.toUpperCase()} · {card.score}/100
          </span>
          <span className="muted" style={{ fontSize: '0.73rem' }}>{card.speed}s reply</span>
        </div>
        <div className="score-bar-track">
          <div
            className="score-bar-fill"
            style={{ width: `${Math.min(100, Number(card.score || 0))}%`, background: isHot ? '#16a34a' : '#d97706' }}
          />
        </div>
        <div className="muted" style={{ fontSize: '0.74rem', marginTop: '0.25rem' }}>
          Routed to: <code>{card.channel}</code>
        </div>
      </div>
    );
  }

  if (card.type === 'property') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid var(--primary)' }}>
        <div className="wa-card-top">
          <span className="badge badge-info">
            {card.property_type} · {card.intent}
          </span>
          <code>#{card.prop_code}</code>
        </div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '0.32rem' }}>{card.title}</div>
        <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--primary)', marginTop: '0.18rem' }}>
          {card.price}
        </div>
        <div className="muted" style={{ fontSize: '0.74rem', marginTop: '0.18rem' }}>
          Area: <strong>{card.area_size}</strong> · {card.location}
        </div>
        <div className="muted" style={{ fontSize: '0.73rem', marginTop: '0.12rem' }}>{card.installments}</div>
        {card.map_url && (
          <a
            href={card.map_url}
            target="_blank"
            rel="noreferrer"
            style={{ display: 'inline-block', marginTop: '0.35rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)' }}
          >
            View Property Map Pin →
          </a>
        )}
      </div>
    );
  }

  if (card.type === 'viewing') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #16a34a' }}>
        <div className="wa-card-top">
          <span className="badge badge-success">SITE VIEWING CONFIRMED</span>
          <strong>#{card.lead_code}</strong>
        </div>
        <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '0.3rem' }}>{card.property_title}</div>
        <div className="muted" style={{ fontSize: '0.74rem' }}>{card.location}</div>
        <div style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>
          Tour: <strong>{card.date}</strong> at <strong>{card.time}</strong>
        </div>
        {card.map_url && (
          <a
            href={card.map_url}
            target="_blank"
            rel="noreferrer"
            style={{ display: 'inline-block', marginTop: '0.3rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)' }}
          >
            Open Site Location →
          </a>
        )}
      </div>
    );
  }

  if (card.type === 'food_order') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #ea580c' }}>
        <div className="wa-card-top">
          <span className="badge badge-warn">{card.status}</span>
          <code>#{card.order_code}</code>
        </div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '0.3rem' }}>{card.items}</div>
        <div className="muted" style={{ fontSize: '0.74rem', marginTop: '0.15rem' }}>
          {card.order_type} · ETA: <strong>{card.eta}</strong>
        </div>
        <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--primary)', marginTop: '0.2rem' }}>
          {card.total}
        </div>
      </div>
    );
  }

  if (card.type === 'salon_booking') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #db2777' }}>
        <div className="wa-card-top">
          <span className="badge badge-success">SALON RESERVED</span>
          <strong>#{card.booking_code}</strong>
        </div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '0.3rem' }}>{card.service}</div>
        <div className="muted" style={{ fontSize: '0.74rem' }}>{card.stylist}</div>
        <div style={{ fontSize: '0.76rem', marginTop: '0.22rem' }}>
          <strong>{card.date}</strong> at <strong>{card.time}</strong> · {card.price}
        </div>
      </div>
    );
  }

  if (card.type === 'admission') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #2563eb' }}>
        <div className="wa-card-top">
          <span className="badge badge-info">CAMPUS TOUR PASS</span>
          <strong>#{card.inquiry_code}</strong>
        </div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '0.3rem' }}>
          {card.student_name} — {card.grade_level}
        </div>
        <div className="muted" style={{ fontSize: '0.74rem' }}>
          {card.campus} · {card.transport}
        </div>
        <div style={{ fontSize: '0.76rem', marginTop: '0.22rem' }}>
          Tour: <strong>{card.tour_date}</strong> at <strong>{card.tour_time}</strong> · Fee: {card.monthly_fee}/mo
        </div>
      </div>
    );
  }

  if (card.type === 'kb_answer') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #4f46e5' }}>
        <div className="wa-card-top">
          <span className="badge badge-info">KB MATCH · #{card.doc_code}</span>
          <span className="muted" style={{ fontSize: '0.72rem' }}>BM25 {card.score}</span>
        </div>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginTop: '0.25rem' }}>{card.title}</div>
      </div>
    );
  }

  if (card.type === 'followup') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid var(--primary)' }}>
        <div className="wa-card-top">
          <span className="badge badge-success">AUTO FOLLOW-UP · {card.step_offset}</span>
          <span className="muted" style={{ fontSize: '0.72rem' }}>Step {card.progress}</span>
        </div>
        <div style={{ fontSize: '0.76rem', fontWeight: 600, marginTop: '0.2rem' }}>{card.step_title}</div>
      </div>
    );
  }

  if (card.type === 'broadcast') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #d97706' }}>
        <div className="wa-card-top">
          <span className="badge badge-warn">BROADCAST OFFER</span>
          <code>#{card.campaign_code}</code>
        </div>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginTop: '0.25rem' }}>{card.title}</div>
        <div className="muted" style={{ fontSize: '0.72rem' }}>Segment: {card.segment}</div>
      </div>
    );
  }

  if (card.type === 'media_ack') {
    return (
      <div className="wa-card" style={{ borderLeft: '3px solid #0284c7' }}>
        <div className="wa-card-top">
          <span className="badge badge-info">
            {card.media_type === 'audio' ? 'VOICE MEDIA' : 'PHOTO MEDIA'}
          </span>
          <strong style={{ fontSize: '0.72rem' }}>{card.status}</strong>
        </div>
        <div style={{ fontSize: '0.77rem', fontWeight: 700, marginTop: '0.25rem' }}>{card.label}</div>
        {card.detail && (
          <div className="muted" style={{ fontSize: '0.72rem', marginTop: '0.15rem' }}>
            &ldquo;{card.detail}&rdquo;
          </div>
        )}
      </div>
    );
  }

  if (card.type === 'payment_link') {
    const isPaid = card.status === 'Paid';
    return (
      <div className="wa-card" style={{ borderLeft: `3px solid ${isPaid ? '#16a34a' : '#d97706'}` }}>
        <div className="wa-card-top">
          <span className={isPaid ? 'badge badge-success' : 'badge badge-warn'}>
            {isPaid ? 'DEPOSIT PAID' : 'PAYMENT LINK'}
          </span>
          <code>#{card.link_code}</code>
        </div>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginTop: '0.25rem' }}>{card.title}</div>
        <div style={{ fontSize: '0.75rem', marginTop: '0.15rem' }}>
          Deposit: <strong>{card.deposit_amount}</strong> · {card.gateway}
        </div>
        {card.pay_url && (
          <div className="muted" style={{ fontSize: '0.7rem', marginTop: '0.15rem', wordBreak: 'break-all' }}>
            {card.pay_url}
          </div>
        )}
      </div>
    );
  }

  return null;
}

export default function WhatsAppSimulator({
  avatar,
  title,
  subtitle,
  badgeText,
  badgeClass = 'badge badge-success',
  messages = [],
  quickChips = [],
  placeholder = 'Type a message as customer...',
  onSendText,
  onClickButton,
}) {
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [mediaDrawer, setMediaDrawer] = useState(null);
  const [voiceTranscript, setVoiceTranscript] = useState('Assalam-o-Alaikum, confirm my order and tell me where my parcel is');
  const [voiceDuration, setVoiceDuration] = useState('0:09');
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing]);

  async function runWithTyping(fn) {
    setTyping(true);
    const minDelay = new Promise((r) => setTimeout(r, 420));
    try {
      await Promise.all([fn(), minDelay]);
    } finally {
      setTyping(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    setText('');
    await runWithTyping(() => onSendText(trimmed));
  }

  async function sendMediaPayload(payload) {
    if (typing) return;
    setMediaDrawer(null);
    await runWithTyping(() => onSendText(payload));
  }

  function handleLocalAudioPick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') && dataUrl.length < 600000 ? dataUrl.split(',')[1] : '';
      sendMediaPayload({
        media_type: 'audio',
        media_label: file.name,
        duration: voiceDuration,
        mime_type: file.type || 'audio/ogg',
        audio_base64: base64,
        transcript: voiceTranscript,
      });
    };
    reader.readAsDataURL(file);
  }

  function handleLocalImagePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') && dataUrl.length < 600000 ? dataUrl.split(',')[1] : '';
      sendMediaPayload({
        media_type: 'image',
        media_label: file.name,
        caption: file.name,
        mime_type: file.type || 'image/jpeg',
        image_base64: base64,
        preview_url: dataUrl.length < 90000 ? dataUrl : '',
      });
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="wa-phone">
      <div className="wa-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div className="wa-avatar">{avatar}</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{title}</div>
            <div style={{ fontSize: '0.73rem', opacity: 0.88 }}>
              {typing ? 'typing...' : subtitle}
            </div>
          </div>
        </div>
        <span className={badgeClass}>{badgeText}</span>
      </div>

      <div ref={listRef} className="wa-messages">
        {messages.length === 0 ? (
          <div className="muted" style={{ textAlign: 'center', marginTop: '2rem' }}>
            No messages in this thread yet.
          </div>
        ) : (
          messages.map((m) => {
            const roleLabel = m.sender === 'human' ? 'Human Agent · ' : m.sender === 'bot' ? 'AI Bot · ' : '';
            const time = (m.created_at || '').slice(11, 16);
            const lines = String(m.body || '').split('\n');
            return (
              <div key={m.id} className={`wa-msg ${m.sender}`}>
                {m.meta?.media?.type === 'audio' && (
                  <div className="wa-media-audio">
                    <span className="wa-audio-play">▶</span>
                    <span className="wa-audio-bars">||||| |||| ||| |||||</span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700 }}>{m.meta.media.duration || '0:09'}</span>
                  </div>
                )}
                {m.meta?.media?.type === 'image' && (
                  <div className="wa-media-image">
                    {m.meta.media.preview_url ? (
                      <img src={m.meta.media.preview_url} alt={m.meta.media.label || 'Attachment'} style={{ maxWidth: '100%', borderRadius: 6, maxHeight: 130, display: 'block' }} />
                    ) : (
                      <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>[Photo: {m.meta.media.label || 'Attachment'}]</div>
                    )}
                  </div>
                )}
                <div>
                  {lines.map((line, idx) => (
                    <React.Fragment key={idx}>
                      {renderFormattedLine(line, idx)}
                      {idx < lines.length - 1 && <br />}
                    </React.Fragment>
                  ))}
                </div>
                {m.meta?.card && <RichCard card={m.meta.card} />}
                {Array.isArray(m.buttons) && m.buttons.length > 0 && (
                  <div className="wa-buttons">
                    {m.buttons.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className="wa-btn"
                        disabled={typing}
                        onClick={() => runWithTyping(() => onClickButton(b.id, b.label))}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="wa-meta">
                  {roleLabel}
                  {time}
                </div>
              </div>
            );
          })
        )}

        {typing && (
          <div className="wa-msg bot typing-bubble" aria-label="AI Bot is typing">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
          </div>
        )}
      </div>

      {quickChips.length > 0 && (
        <div style={{ background: '#f8fafc', padding: '0.4rem 0.65rem', borderTop: '1px solid #e2e8f0' }}>
          <div className="chip-row">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                className="chip"
                disabled={typing}
                onClick={() => runWithTyping(() => onSendText(chip))}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}

      {mediaDrawer === 'audio' && (
        <div style={{ background: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '0.55rem 0.65rem', fontSize: '0.78rem' }}>
          <div style={{ fontWeight: 700, marginBottom: '0.35rem', display: 'flex', justifyContent: 'space-between' }}>
            <span>Simulate Voice Note ({voiceDuration})</span>
            <button type="button" className="btn btn-outline btn-xs" onClick={() => setMediaDrawer(null)}>
              Close
            </button>
          </div>
          <input
            type="text"
            value={voiceTranscript}
            onChange={(e) => setVoiceTranscript(e.target.value)}
            placeholder="Simulated voice transcript (leave empty for unclear audio fallback)"
            style={{ width: '100%', marginBottom: '0.4rem', padding: '0.35rem 0.5rem', border: '1px solid var(--border)', borderRadius: 6 }}
          />
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => sendMediaPayload({ media_type: 'audio', duration: voiceDuration, transcript: voiceTranscript })}
            >
              Send Simulated Voice Note
            </button>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => {
                setVoiceDuration('0:05');
                sendMediaPayload({ media_type: 'audio', duration: '0:05', transcript: '' });
              }}
            >
              Test Unclear Audio Fallback
            </button>
          </div>
          <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--muted)' }}>
            Upload local audio (.ogg/.mp3/.wav for Live Whisper/Gemini transcription):
            <input type="file" accept="audio/*" onChange={handleLocalAudioPick} style={{ fontSize: '0.74rem', display: 'block', marginTop: '0.2rem' }} />
          </label>
        </div>
      )}

      {mediaDrawer === 'image' && (
        <div style={{ background: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '0.55rem 0.65rem', fontSize: '0.78rem' }}>
          <div style={{ fontWeight: 700, marginBottom: '0.35rem', display: 'flex', justifyContent: 'space-between' }}>
            <span>Simulate Photo / Document Attachment</span>
            <button type="button" className="btn btn-outline btn-xs" onClick={() => setMediaDrawer(null)}>
              Close
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() =>
                sendMediaPayload({
                  media_type: 'image',
                  media_label: 'Easypaisa Receipt TID-849201.jpg',
                  caption: 'Paid Rs 500 advance transfer screenshot TID-849201',
                })
              }
            >
              Payment Receipt (OCR Auto-Match)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => sendMediaPayload({ media_type: 'image', media_label: 'Clinic Prescription Photo.jpg', caption: 'Please check medicine dosage' })}
            >
              Prescription Photo (Guardrail)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => sendMediaPayload({ media_type: 'image', media_label: 'Damaged Parcel Box.jpg', caption: 'Box arrived broken' })}
            >
              Damaged Item Photo
            </button>
          </div>
          <input type="file" accept="image/*" onChange={handleLocalImagePick} style={{ fontSize: '0.74rem' }} />
        </div>
      )}

      <form className="wa-composer" onSubmit={handleSubmit}>
        <button
          type="button"
          className="btn btn-outline btn-xs"
          title="Simulate Voice Note"
          disabled={typing}
          onClick={() => setMediaDrawer((m) => (m === 'audio' ? null : 'audio'))}
        >
          Voice
        </button>
        <button
          type="button"
          className="btn btn-outline btn-xs"
          title="Simulate Photo Attachment"
          disabled={typing}
          onClick={() => setMediaDrawer((m) => (m === 'image' ? null : 'image'))}
        >
          Photo
        </button>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          disabled={typing}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={typing}>
          Send
        </button>
      </form>
    </div>
  );
}
