import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CreateSeriesPage } from './components/series/CreateSeriesPage';
import { startGlobalSeriesJobWatcher } from './services/backgroundSeriesSync';
import { ProjectWorkspaceType, WORKSPACE_TYPES } from './types/quiz';
import { isAndroidNativeApp } from './utils/nativeDownload';

const loadApp = () => import('./App');
const loadSeriesDashboardPage = () => import('./components/series/SeriesDashboardPage');
const loadInteractiveChallengePage = () => import('./components/InteractiveChallengePage');

const LazyApp = lazy(loadApp);
const LazySeriesDashboardPage = lazy(() =>
  loadSeriesDashboardPage().then((m) => ({ default: m.SeriesDashboardPage }))
);
const LazyInteractiveChallengePage = lazy(() =>
  loadInteractiveChallengePage().then((m) => ({ default: m.InteractiveChallengePage }))
);

const RouteLoadingFallback: React.FC<{ label?: string }> = ({
  label = 'جارٍ تحميل الاستوديو...',
}) => (
  <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 bg-[#0c0c0c] text-[#EDD6A2] p-4">
    <Loader2 className="w-6 h-6 animate-spin text-[#00B050]" />
    <p className="text-xs font-bold opacity-85">{label}</p>
  </div>
);

type ParsedRoute =
  | { view: 'studio'; projectId?: string; workspaceType?: ProjectWorkspaceType; returnSeriesId?: string }
  | { view: 'create' }
  | { view: 'series'; seriesId: string }
  | { view: 'challenge'; token: string };

function getNormalizedBasePath(): string {
  const base = (import.meta.env.BASE_URL || '/').trim();
  if (!base || base === '/' || base === './') return '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

export function parseStudioRoute(pathname: string, search: string): ParsedRoute {
  const params = new URLSearchParams(search);
  // Keep Capacitor APK Google OAuth web bridge intact
  if (!isAndroidNativeApp() && params.get('apk_login') === '1') {
    return { view: 'studio' };
  }

  const base = getNormalizedBasePath();
  let rel = pathname || '/';
  if (base && rel.startsWith(base)) {
    rel = rel.slice(base.length) || '/';
  }
  if (!rel.startsWith('/')) rel = `/${rel}`;
  // Strip trailing slash (except root)
  if (rel.length > 1 && rel.endsWith('/')) {
    rel = rel.slice(0, -1);
  }

  const challengeQueryToken = params.get('challenge') || params.get('c');
  if (rel === '/challenge' || (challengeQueryToken && challengeQueryToken.trim().length > 0)) {
    return { view: 'challenge', token: (challengeQueryToken || '').trim() };
  }

  if (rel === '/create') {
    return { view: 'create' };
  }

  const seriesMatch = rel.match(/^\/series\/([^/]+)$/);
  if (seriesMatch) {
    return { view: 'series', seriesId: decodeURIComponent(seriesMatch[1]) };
  }

  const wsMatch = rel.match(/^\/workspace\/([^/]+)$/);
  if (wsMatch) {
    const candidate = decodeURIComponent(wsMatch[1]) as ProjectWorkspaceType;
    const valid = WORKSPACE_TYPES.some((w) => w.id === candidate);
    return {
      view: 'studio',
      workspaceType: valid ? candidate : undefined,
      returnSeriesId: params.get('seriesId') || undefined,
    };
  }

  if (rel === '/' || rel === '/advanced') {
    return {
      view: 'studio',
      returnSeriesId: params.get('seriesId') || undefined,
    };
  }

  const advancedMatch = rel.match(/^\/advanced\/([^/]+)$/);
  if (advancedMatch) {
    return {
      view: 'studio',
      projectId: decodeURIComponent(advancedMatch[1]),
      returnSeriesId: params.get('seriesId') || undefined,
    };
  }

  return { view: 'studio' };
}

function buildAbsoluteHref(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getNormalizedBasePath();
  return `${base}${normalized}`;
}

export const StudioRouter: React.FC = () => {
  const [locationTick, setLocationTick] = useState(0);

  useEffect(() => {
    const onPopState = () => setLocationTick((n) => n + 1);
    window.addEventListener('popstate', onPopState);
    const stopWatcher = startGlobalSeriesJobWatcher();

    // Warm up secondary route chunks quietly after first paint
    const timer = window.setTimeout(() => {
      void loadSeriesDashboardPage();
      void loadApp();
    }, 1200);

    return () => {
      window.removeEventListener('popstate', onPopState);
      stopWatcher();
      window.clearTimeout(timer);
    };
  }, []);

  const navigate = useCallback((path: string) => {
    const href = buildAbsoluteHref(path);
    if (window.location.protocol === 'file:') {
      window.location.hash = `#${path}`;
      setLocationTick((n) => n + 1);
      return;
    }
    window.history.pushState({}, '', href);
    setLocationTick((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const currentPath =
    typeof window !== 'undefined'
      ? window.location.protocol === 'file:' && window.location.hash.startsWith('#/')
        ? window.location.hash.slice(1).split('?')[0]
        : window.location.pathname
      : '/';

  const currentSearch =
    typeof window !== 'undefined'
      ? window.location.protocol === 'file:' && window.location.hash.includes('?')
        ? `?${window.location.hash.split('?')[1]}`
        : window.location.search
      : '';

  // Depend on locationTick so re-renders always resolve current URL
  void locationTick;
  const route = parseStudioRoute(currentPath, currentSearch);

  if (route.view === 'challenge') {
    return (
      <Suspense fallback={<RouteLoadingFallback label="جارٍ فتح التحدي التفاعلي..." />}>
        <LazyInteractiveChallengePage
          encodedToken={route.token}
          onNavigateHome={() => navigate('/')}
        />
      </Suspense>
    );
  }

  if (route.view === 'series') {
    return (
      <Suspense fallback={<RouteLoadingFallback label="جارٍ فتح لوحة السلسلة..." />}>
        <LazySeriesDashboardPage seriesId={route.seriesId} onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route.view === 'create') {
    return <CreateSeriesPage onNavigate={navigate} />;
  }

  return (
    <Suspense fallback={<RouteLoadingFallback label="جارٍ تحميل استوديو كويز برو..." />}>
      <LazyApp
        initialProjectId={route.projectId}
        initialWorkspaceType={route.workspaceType}
        returnLabel={route.returnSeriesId ? 'العودة للسلسلة' : undefined}
        onBackToStudio={
          route.returnSeriesId
            ? () => navigate(`/series/${encodeURIComponent(route.returnSeriesId!)}`)
            : undefined
        }
        onOpenSeriesStudio={() => navigate('/create')}
      />
    </Suspense>
  );
};
