import React from 'react';
import { BrowserRouter, Route, Routes, useMatch } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { ToastContainer } from '@/components/ToastContainer';
import { DataImportPage } from '@/pages/DataImportPage';
import { LandingPage } from '@/pages/LandingPage';
import { RoomPage } from '@/pages/RoomPage';
import { RoomsPage } from '@/pages/RoomsPage';
import { useArenaStore } from '@/store/useArenaStore';

const LIVE_AUCTION_PHASES = new Set([
  'slot_intro',
  'bidding',
  'sold_reveal',
  'unsold_reveal',
  'paused',
]);

const AppShell: React.FC = () => {
  const roomMatch = useMatch('/room/:code');
  const snapshot = useArenaStore((s) => s.snapshot);
  const participantId = useArenaStore((s) => s.participantId);
  const roomActiveTab = useArenaStore((s) => s.roomActiveTab);

  const isCompactLiveScreen = Boolean(
    roomMatch &&
      snapshot &&
      participantId &&
      roomActiveTab === 'stage' &&
      LIVE_AUCTION_PHASES.has(snapshot.phase)
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {!isCompactLiveScreen && <Navbar />}
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="/data-import" element={<DataImportPage />} />
        </Routes>
      </main>
      {!isCompactLiveScreen && <Footer />}
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
};

export default App;
