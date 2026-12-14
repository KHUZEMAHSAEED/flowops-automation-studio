import React, { useState } from 'react';

export default function SettingsModal({ settings, onClose, onSave }) {
  const [agencyName, setAgencyName] = useState(settings.agency_name || 'FlowOps Automation Studio');
  const [marketMode, setMarketMode] = useState(settings.market_mode || 'pk');
  const [langMode, setLangMode] = useState(settings.lang_mode || 'en');
  const [aiProvider, setAiProvider] = useState(settings.ai_provider || 'demo');
  const [apiKey, setApiKey] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    await onSave({
      agency_name: agencyName,
      market_mode: marketMode,
      lang_mode: langMode,
      ai_provider: aiProvider,
      ai_api_key: apiKey.trim() === '' ? '__KEEP__' : apiKey.trim(),
    });
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-box">
        <div className="card-header">
          <h3 className="card-title">Demo Studio Settings</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Your Agency / Brand Name (White-Label)</label>
            <input type="text" value={agencyName} onChange={(e) => setAgencyName(e.target.value)} required />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label>Default Demo Market</label>
              <select value={marketMode} onChange={(e) => setMarketMode(e.target.value)}>
                <option value="pk">Pakistan (PKR)</option>
                <option value="intl">International (USD)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Bot Language Style</label>
              <select value={langMode} onChange={(e) => setLangMode(e.target.value)}>
                <option value="en">English</option>
                <option value="ur">Roman Urdu / Bilingual</option>
                <option value="ur-script">اردو (Native Urdu RTL)</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>Conversation Engine</label>
            <select value={aiProvider} onChange={(e) => setAiProvider(e.target.value)}>
              <option value="demo">Smart Demo Engine (Offline / Zero API Key)</option>
              <option value="gemini">Google Gemini 2.0 Flash (Live API)</option>
              <option value="openai">OpenAI GPT-4o-mini (Live API)</option>
            </select>
          </div>
          <div className="form-group">
            <label>Optional API Key (leave blank to keep existing)</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={settings.ai_configured ? 'Key saved (paste new key to replace)' : 'Paste Gemini or OpenAI key (optional)'}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
