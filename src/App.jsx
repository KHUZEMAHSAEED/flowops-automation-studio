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
import InboxPage from './pages/InboxPage.jsx';
import PaymentsPage from './pages/PaymentsPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import WorkspacesPage from './pages/WorkspacesPage.jsx';
import BlueprintsPage from './pages/BlueprintsPage.jsx';
import SharePreview from './components/SharePreview.jsx';
import TourOverlay from './components/TourOverlay.jsx';

const VALID_ROUTES = ['cod', 'clinic', 'agency', 'realestate', 'restaurant', 'salon', 'school', 'tools', 'connectors', 'inbox', 'payments', 'analytics', 'workspaces', 'blueprints'];

function readRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash.startsWith('share/')) return hash;
  return VALID_ROUTES.includes(hash) ? hash : 'hub';
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [hubInfo, setHubInfo] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showProspect, setShowProspect] = useState(false);
  const [tourActive, setTourActive] = useState(() => window.location.search.includes('tour=1'));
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
    const label = res.lang_mode === 'ur-script' ? 'اردو (Native Urdu RTL)' : res.lang_mode === 'ur' ? 'Roman Urdu / Bilingual' : 'English';
    showToastMsg(`Bot language set to ${label}`);
  }

  const langMode = hubInfo?.settings?.lang_mode || 'en';
  const isRtl = langMode === 'ur-script';

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = isRtl ? 'ur' : 'en';
  }, [isRtl]);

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
  const aiProvider = hubInfo?.settings?.ai_provider || 'demo';
  const aiLabel = aiProvider === 'demo' ? 'Smart Demo' : `${aiProvider.toUpperCase()} Live`;
  const isRebranded = Boolean(hubInfo?.market?.is_rebranded);
  const isShareMode = route.startsWith('share/');
  const shareToken = isShareMode ? route.slice('share/'.length) : '';
  const langLabel = langMode === 'ur-script' ? 'اردو RTL' : langMode === 'ur' ? 'Roman Urdu' : 'English';

  return (
    <div className={isRtl && !isShareMode ? 'rtl-urdu' : undefined}>
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => navigate('hub')}>
            <span className="brand-badge">FO</span>
            <span>{agencyName}</span>
          </button>

          {!isShareMode ? (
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
              <button type="button" className={`nav-link ${route === 'inbox' ? 'active' : ''}`} onClick={() => navigate('inbox')}>
                Inbox
              </button>
              <button type="button" className={`nav-link ${route === 'payments' ? 'active' : ''}`} onClick={() => navigate('payments')}>
                Pay &amp; Risk
              </button>
              <button type="button" className={`nav-link ${route === 'analytics' ? 'active' : ''}`} onClick={() => navigate('analytics')}>
                Analytics
              </button>
              <button type="button" className={`nav-link ${route === 'workspaces' ? 'active' : ''}`} onClick={() => navigate('workspaces')}>
                Workspaces
              </button>
              <button
                type="button"
                className={`nav-link ${route === 'blueprints' ? 'active' : ''}`}
                onClick={() => navigate('blueprints')}
              >
                n8n
              </button>
            </nav>
          ) : (
            <span className="badge badge-success">Read-Only Prospect Preview</span>
          )}

          {!isShareMode && (
            <div className="nav-actions" data-tour="topbar-controls">
              <button
                type="button"
                className="btn btn-dark btn-sm"
                style={{ borderColor: '#14b8a6', color: '#5eead4' }}
                onClick={() => setTourActive((t) => !t)}
              >
                {tourActive ? 'Tour Active' : 'Guided Tour'}
              </button>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                style={isRebranded ? { borderColor: '#5eead4', color: '#5eead4' } : undefined}
                onClick={() => setShowProspect(true)}
              >
                {isRebranded ? 'Prospect: Custom' : 'Customize Prospect'}
              </button>
              <button type="button" className="btn btn-dark btn-sm" onClick={toggleLang}>
                Lang: <strong>{langLabel}</strong>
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
          )}
        </div>
      </header>

      <main className="container">
        {isShareMode && (
          <SharePreview
            shareToken={shareToken}
            onStartTour={() => {
              navigate('hub');
              setTourActive(true);
            }}
            onExitShare={() => navigate('hub')}
          />
        )}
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
        {route === 'inbox' && <InboxPage refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'payments' && <PaymentsPage refreshKey={refreshKey} onToast={showToastMsg} />}
        {route === 'analytics' && <AnalyticsPage refreshKey={refreshKey} onNavigate={navigate} onToast={showToastMsg} />}
        {route === 'workspaces' && (
          <WorkspacesPage
            refreshKey={refreshKey}
            onNavigate={navigate}
            onWorkspaceChanged={() => setRefreshKey((k) => k + 1)}
            onToast={showToastMsg}
          />
        )}
        {route === 'blueprints' && <BlueprintsPage onNavigate={navigate} onToast={showToastMsg} />}
      </main>

      <TourOverlay active={tourActive} route={route} onNavigate={navigate} onClose={() => setTourActive(false)} />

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
    </div>
  );
}
