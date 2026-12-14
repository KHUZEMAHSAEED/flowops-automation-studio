import React, { useEffect, useRef, useState } from 'react';
import { apiGet, apiPost } from './api.js';
import SettingsModal from './components/SettingsModal.jsx';
import ProspectModal from './components/ProspectModal.jsx';
import HubPage from './pages/HubPage.jsx';
import CodPage from './pages/CodPage.jsx';
import ClinicPage from './pages/ClinicPage.jsx';
import AgencyPage from './pages/AgencyPage.jsx';
import RealEstatePage from './pages/RealEstatePage.jsx';
import RestaurantPage from './pages/RestaurantPage.jsx';
import SalonPage from './pages/SalonPage.jsx';
import SchoolPage from './pages/SchoolPage.jsx';
import ToolsPage from './pages/ToolsPage.jsx';
import ConnectorsPage from './pages/ConnectorsPage.jsx';
import BlueprintsPage from './pages/BlueprintsPage.jsx';

function readRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  return ['cod', 'clinic', 'agency', 'realestate', 'restaurant', 'salon', 'school', 'tools', 'connectors', 'blueprints'].includes(hash) ? hash : 'hub';
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [hubInfo, setHubInfo] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showProspect, setShowProspect] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    apiGet('/api/hub').then(setHubInfo).catch(console.error);
  }, [refreshKey]);

  function navigate(next) {
    window.location.hash = next === 'hub' ? '#/' : `#/${next}`;
    setRoute(next);
  }

  function showToastMsg(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  }

  async function toggleMarket() {
    const res = await apiPost('/api/market/toggle');
    setRefreshKey((k) => k + 1);
    showToastMsg(`Switched market to ${res.market_mode === 'pk' ? 'Pakistan (PKR)' : 'International (USD)'}`);
  }

  async function toggleLang() {
    const res = await apiPost('/api/lang/toggle');
    setRefreshKey((k) => k + 1);
    showToastMsg(`Bot language set to ${res.lang_mode === 'ur' ? 'Roman Urdu / Bilingual' : 'English'}`);
  }

  async function resetDemo() {
    if (!window.confirm('Reset all demo orders, appointments, leads, custom branding, and chat logs?')) return;
    await apiPost('/api/reset');
    setRefreshKey((k) => k + 1);
    showToastMsg('Demo data reset');
  }

  async function saveSettings(payload) {
    await apiPost('/api/settings', payload);
    setShowSettings(false);
    setRefreshKey((k) => k + 1);
    showToastMsg('Settings saved');
  }

  const agencyName = hubInfo?.settings?.agency_name || 'FlowOps Automation Studio';
  const marketLabel = hubInfo?.market?.label || 'Pakistan (PKR)';
  const langMode = hubInfo?.settings?.lang_mode || 'en';
  const aiProvider = hubInfo?.settings?.ai_provider || 'demo';
  const aiLabel = aiProvider === 'demo' ? 'Smart Demo' : `${aiProvider.toUpperCase()} Live`;
  const isRebranded = Boolean(hubInfo?.market?.is_rebranded);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => navigate('hub')}>
            <span className="brand-badge">FO</span>
            <span>{agencyName}</span>
          </button>

          <nav className="nav-links">
            <button type="button" className={`nav-link ${route === 'hub' ? 'active' : ''}`} onClick={() => navigate('hub')}>
              Hub
            </button>
            <button type="button" className={`nav-link ${route === 'cod' ? 'active' : ''}`} onClick={() => navigate('cod')}>
              1. COD
            </button>
            <button type="button" className={`nav-link ${route === 'clinic' ? 'active' : ''}`} onClick={() => navigate('clinic')}>
              2. Clinics
            </button>
            <button type="button" className={`nav-link ${route === 'agency' ? 'active' : ''}`} onClick={() => navigate('agency')}>
              3. Agencies
            </button>
            <button type="button" className={`nav-link ${route === 'realestate' ? 'active' : ''}`} onClick={() => navigate('realestate')}>
              4. Real Estate
            </button>
            <button type="button" className={`nav-link ${route === 'restaurant' ? 'active' : ''}`} onClick={() => navigate('restaurant')}>
              5. Kitchen
            </button>
            <button type="button" className={`nav-link ${route === 'salon' ? 'active' : ''}`} onClick={() => navigate('salon')}>
              6. Salon
            </button>
            <button type="button" className={`nav-link ${route === 'school' ? 'active' : ''}`} onClick={() => navigate('school')}>
              7. School
            </button>
            <button type="button" className={`nav-link ${route === 'tools' ? 'active' : ''}`} onClick={() => navigate('tools')}>
              KB &amp; Growth
            </button>
            <button type="button" className={`nav-link ${route === 'connectors' ? 'active' : ''}`} onClick={() => navigate('connectors')}>
              Connectors
            </button>
            <button
              type="button"
              className={`nav-link ${route === 'blueprints' ? 'active' : ''}`}
              onClick={() => navigate('blueprints')}
            >
              n8n
            </button>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className="btn btn-dark btn-sm"
              style={isRebranded ? { borderColor: '#5eead4', color: '#5eead4' } : undefined}
              onClick={() => setShowProspect(true)}
            >
              {isRebranded ? 'Prospect: Custom' : 'Customize Prospect'}
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={toggleLang}>
              Lang: <strong>{langMode === 'ur' ? 'Roman Urdu' : 'English'}</strong>
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={toggleMarket}>
              Market: <strong>{marketLabel}</strong>
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={() => setShowSettings(true)}>
              AI: {aiLabel}
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={resetDemo}>
              Reset
            </button>
          </div>
        </div>
      </header>

      <main className="container">
        {route === 'hub' && <HubPage onNavigate={navigate} refreshKey={refreshKey} />}
        {route === 'cod' && <CodPage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'clinic' && <ClinicPage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'agency' && <AgencyPage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'realestate' && <RealEstatePage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'restaurant' && <RestaurantPage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'salon' && <SalonPage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'school' && <SchoolPage agencyName={agencyName} refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'tools' && <ToolsPage refreshKey={refreshKey} onNavigate={navigate} onToast={showToastMsg} />}
        {route === 'connectors' && <ConnectorsPage refreshKey={refreshKey} onNavigate={navigate} onToast={showToastMsg} />}
        {route === 'blueprints' && <BlueprintsPage onNavigate={navigate} onToast={showToastMsg} />}
      </main>

      {showSettings && hubInfo && (
        <SettingsModal
          settings={hubInfo.settings}
          onClose={() => setShowSettings(false)}
          onSave={saveSettings}
        />
      )}

      {showProspect && (
        <ProspectModal
          onClose={() => setShowProspect(false)}
          onToast={showToastMsg}
          onSaved={() => {
            setShowProspect(false);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
