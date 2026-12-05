import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Shelf from '@/pages/shelf';
import BookPage from '@/pages/book';
import Reader from '@/pages/reader';
import SessionPage from '@/pages/session';
import CaptureNew from '@/pages/capture-new';
import CapturePage from '@/pages/capture';
import CardPage from '@/pages/card';
import RecallPage from '@/pages/recall';
import BookCardPage from '@/pages/book-card';
import ProgressPage from '@/pages/progress';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();

function Router() {
  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Shelf} />
        <Route path="/capture" component={CaptureNew} />
        <Route path="/progress" component={ProgressPage} />
        <Route path="/captures/:id">{(p) => <CapturePage key={p.id} />}</Route>
        <Route path="/books/:id/card">{(p) => <BookCardPage key={p.id} />}</Route>
        <Route path="/books/:id" component={BookPage} />
        <Route path="/read/:id" component={Reader} />
        <Route path="/recall/:id">{(p) => <RecallPage key={p.id} />}</Route>
        <Route path="/card/:id">{(p) => <CardPage key={p.id} />}</Route>
        <Route path="/sessions/:id">{(p) => <SessionPage key={p.id} />}</Route>
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
