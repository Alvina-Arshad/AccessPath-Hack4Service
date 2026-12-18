import { SearchX } from 'lucide-react';
import { RouterProvider, createHashRouter } from 'react-router';
import { AppProvider } from './state/AppContext';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './components/layout/AppShell';
import { DemoTourProvider } from './components/DemoTour';
import { Overview } from './pages/Overview';
import { Intake } from './pages/Intake';
import { Profile } from './pages/Profile';
import { Planner } from './pages/Planner';
import { BarrierAnalysis } from './pages/BarrierAnalysis';
import { Simulator } from './pages/Simulator';
import { Passport } from './pages/Passport';
import { Organization } from './pages/Organization';
import { Settings } from './pages/Settings';
import { Help } from './pages/Help';
import { ButtonLink } from './components/ui/Button';
import { EmptyState } from './components/ui/Primitives';

function NotFound() {
  return <EmptyState icon={SearchX} title="Page not found"  action={<ButtonLink to="/">Go to overview</ButtonLink>} />;
}

const router = createHashRouter([
  {
    path: '/',
    element: <DemoTourProvider><AppShell /></DemoTourProvider>,
    children: [
      { index: true, element: <Overview /> },
      { path: 'intake', element: <Intake /> },
      { path: 'profile', element: <Profile /> },
      { path: 'planner', element: <Planner /> },
      { path: 'barriers', element: <BarrierAnalysis /> },
      { path: 'simulator', element: <Simulator /> },
      { path: 'passport', element: <Passport /> },
      { path: 'organization', element: <Organization /> },
      { path: 'settings', element: <Settings /> },
      { path: 'help', element: <Help /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AppProvider>
  );
}
