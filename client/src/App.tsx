import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ProjectPage } from './pages/ProjectPage.tsx';
import { StartPage } from './pages/StartPage.tsx';
import { WizardPage } from './pages/WizardPage.tsx';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<StartPage />} />
        <Route path="/new" element={<WizardPage />} />
        <Route path="/p/:projectId" element={<Navigate to="overview" replace />} />
        <Route path="/p/:projectId/:section/:itemId?" element={<ProjectPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
