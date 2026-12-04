import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  Bot,
  Brain,
  Calendar,
  Cloud,
  Crown,
  Film,
  FolderOpen,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Menu,
  Music,
  Palette,
  Plus,
  Redo2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Undo2,
  UploadCloud,
  Video,
  Youtube,
} from 'lucide-react';
import {
  isHapticsEnabled,
  setHapticsEnabled,
  triggerHaptic,
} from './utils/haptics';
import { soundEngine } from './audio/soundEngine';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import type { YoutubePublishKit } from './services/aiClient';
import { fetchAiPresenterStatus } from './services/aiPresenterClient';
import {
  CloudSyncMeta,
  deleteCloudProject,
  getCloudSyncMeta,
  pushSingleProjectToCloud,
  signInWithGoogleForSync,
  signOutFirebaseUser,
  subscribeFirebaseUser,
  syncFullWorkspaceWithCloud,
} from './services/firebaseClient';
import {
  YouTubeChannelInfo,
  YouTubePlaylistItem,
  YouTubePrivacyStatus,
  completeApkWebLoginFromBrowser,
  connectYouTubeWithPopup,
  disconnectYouTubeSession,
  fetchMyYouTubePlaylists,
  initYouTubeAuthListener,
} from './services/youtubeClient';
import {
  applyBrandKitToTemplate,
  getBoundBrandKitForWorkspace,
} from './storage/brandKits';
import { getDefaultCustomPreset } from './storage/customPresets';
import {
  ProjectSummary,
  deepCloneProject,
  deepCloneSlide,
  deepCloneValue,
  deleteProjectFromStore,
  listProjectsFromStore,
  loadProjectById,
  loadProjectFromStore,
  normalizeLoadedProject,
  saveProjectToStore,
  saveProjectsToLibraryBatch,
} from './storage/projectStore';
import {
  getBankStats,
  seedAllStarterBanksIfNeeded,
} from './storage/questionBankVault';
import {
  DEFAULT_TEMPLATE,
  ProjectWorkspaceType,
  QuestionSlide,
  QuizProject,
  STUDIO_THEME_ORDER,
  SlideType,
  VIRAL_GAME_OPTIONS,
  WORKSPACE_TYPES,
  applyChannelThemePreset,
  applyStudioThemePreset,
  applyThemeBackgroundOnly,
  cloneAudioSettings,
  createDefaultProject,
  createStarterSlideForWorkspace,
  createUniqueId,
  createWorkspaceProject,
  getCanvasDimensions,
  getTotalDuration,
  inferProjectWorkspaceType,
  isNarrativeSlideType,
} from './types/quiz';
import { isAppLockEnabled } from './utils/appLock';
import { setRootBackHandler } from './utils/androidBack';
import { buildChallengeShareUrlAsync } from './utils/challengeShare';
import { isAndroidNativeApp } from './utils/nativeDownload';

type StudioTab = 'slides' | 'ai' | 'avatar' | 'template' | 'audio' | 'import' | 'youtube';
type MobileStageMode = 'compact' | 'expanded' | 'collapsed';
type StudioUiTheme = 'darkGold' | 'midnightPro' | 'emeraldStudio' | 'lightSand';

const STUDIO_UI_THEMES: { id: StudioUiTheme; label: string; dot: string }[] = [
  { id: 'darkGold', label: 'داكن ذهبي', dot: '#d4a73a' },
  { id: 'midnightPro', label: 'نيلي احترافي', dot: '#38bdf8' },
  { id: 'emeraldStudio', label: 'زمردي غامق', dot: '#10b981' },
  { id: 'lightSand', label: 'رملي فاتح', dot: '#edd6a2' },
];

const UI_THEME_STORAGE_KEY = 'quizpro_reels_ui_theme_v1';
const UI_MODE_STORAGE_KEY = 'quizpro_studio_ui_mode_v1';
type StudioUiMode = 'simple' | 'pro';

// Module loaders for code-splitting + background idle preloading
const loadShortsPreviewStage = () => import('./components/ShortsPreviewStage');
const loadSlidesEditorPanel = () => import('./components/SlidesEditorPanel');
const loadAiGeneratorPanel = () => import('./components/AiGeneratorPanel');
const loadAvatarMotionPanel = () => import('./components/AvatarMotionPanel');
const loadTemplateDesignPanel = () => import('./components/TemplateDesignPanel');
const loadAudioTimingPanel = () => import('./components/AudioTimingPanel');
const loadBulkImportPanel = () => import('./components/BulkImportPanel');
const loadYouTubePublishPanel = () => import('./components/YouTubePublishPanel');
const loadExportVideoModal = () => import('./components/ExportVideoModal');
const loadThumbnailStudioModal = () => import('./components/ThumbnailStudioModal');
const loadQuestionBankVaultModal = () => import('./components/QuestionBankVaultModal');
const loadProjectsModal = () => import('./components/ProjectsModal');
const loadBatchProjectsExportModal = () => import('./components/BatchProjectsExportModal');
const loadCompilationBuilderModal = () => import('./components/CompilationBuilderModal');
const loadAiPresenterStudioModal = () => import('./components/AiPresenterStudioModal');
const loadBrandKitSwitcherModal = () => import('./components/BrandKitSwitcherModal');
const loadContentCalendarModal = () => import('./components/ContentCalendarModal');
const loadTranslateVideoModal = () => import('./components/TranslateVideoModal');
const loadAppLockGate = () => import('./components/AppLockGate');

const ShortsPreviewStage = lazy(() =>
  loadShortsPreviewStage().then((m) => ({ default: m.ShortsPreviewStage }))
);
const SlidesEditorPanel = lazy(() =>
  loadSlidesEditorPanel().then((m) => ({ default: m.SlidesEditorPanel }))
);
const AiGeneratorPanel = lazy(() =>
  loadAiGeneratorPanel().then((m) => ({ default: m.AiGeneratorPanel }))
);
const AvatarMotionPanel = lazy(() =>
  loadAvatarMotionPanel().then((m) => ({ default: m.AvatarMotionPanel }))
);
const TemplateDesignPanel = lazy(() =>
  loadTemplateDesignPanel().then((m) => ({ default: m.TemplateDesignPanel }))
);
const AudioTimingPanel = lazy(() =>
  loadAudioTimingPanel().then((m) => ({ default: m.AudioTimingPanel }))
);
const BulkImportPanel = lazy(() =>
  loadBulkImportPanel().then((m) => ({ default: m.BulkImportPanel }))
);
const YouTubePublishPanel = lazy(() =>
  loadYouTubePublishPanel().then((m) => ({ default: m.YouTubePublishPanel }))
);
const ExportVideoModal = lazy(() =>
  loadExportVideoModal().then((m) => ({ default: m.ExportVideoModal }))
);
const ThumbnailStudioModal = lazy(() =>
  loadThumbnailStudioModal().then((m) => ({ default: m.ThumbnailStudioModal }))
);
const QuestionBankVaultModal = lazy(() =>
  loadQuestionBankVaultModal().then((m) => ({ default: m.QuestionBankVaultModal }))
);
const ProjectsModal = lazy(() =>
  loadProjectsModal().then((m) => ({ default: m.ProjectsModal }))
);
const BatchProjectsExportModal = lazy(() =>
  loadBatchProjectsExportModal().then((m) => ({ default: m.BatchProjectsExportModal }))
);
const CompilationBuilderModal = lazy(() =>
  loadCompilationBuilderModal().then((m) => ({ default: m.CompilationBuilderModal }))
);
const AiPresenterStudioModal = lazy(() =>
  loadAiPresenterStudioModal().then((m) => ({ default: m.AiPresenterStudioModal }))
);
const BrandKitSwitcherModal = lazy(() =>
  loadBrandKitSwitcherModal().then((m) => ({ default: m.BrandKitSwitcherModal }))
);
const ContentCalendarModal = lazy(() =>
  loadContentCalendarModal().then((m) => ({ default: m.ContentCalendarModal }))
);
const TranslateVideoModal = lazy(() =>
  loadTranslateVideoModal().then((m) => ({ default: m.TranslateVideoModal }))
);
const AppLockScreen = lazy(() =>
  loadAppLockGate().then((m) => ({ default: m.AppLockScreen }))
);
const ManageLockModal = lazy(() =>
  loadAppLockGate().then((m) => ({ default: m.ManageLockModal }))
);

function preloadStudioTab(tab: StudioTab): void {
  switch (tab) {
    case 'slides':
      void loadSlidesEditorPanel();
      break;
    case 'ai':
      void loadAiGeneratorPanel();
      break;
    case 'avatar':
      void loadAvatarMotionPanel();
      break;
    case 'template':
      void loadTemplateDesignPanel();
      break;
    case 'audio':
      void loadAudioTimingPanel();
      break;
    case 'import':
      void loadBulkImportPanel();
      break;
    case 'youtube':
      void loadYouTubePublishPanel();
      break;
  }
}

const PanelLoadingFallback: React.FC<{ label?: string }> = ({
  label = 'جارٍ تحميل القسم...',
}) => (
  <div className="flex flex-col gap-3 py-6 px-2 animate-pulse" aria-busy="true">
    <div className="flex items-center gap-2 text-xs font-bold text-[var(--pmuted)]">
      <Loader2 className="w-4 h-4 animate-spin text-[#00B050]" />
      <span>{label}</span>
    </div>
    <div className="h-24 rounded-xl bg-[var(--surface)] border border-[var(--pline)]" />
    <div className="h-14 rounded-xl bg-[var(--surface)] border border-[var(--pline)]" />
    <div className="h-14 rounded-xl bg-[var(--surface)] border border-[var(--pline)]" />
  </div>
);

const StageLoadingFallback: React.FC = () => (
  <div
    className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-4 text-center"
    aria-busy="true"
  >
    <div className="w-10 h-10 rounded-2xl bg-[#00B050]/12 border border-[#00B050]/35 flex items-center justify-center">
      <Loader2 className="w-5 h-5 animate-spin text-[#00B050]" />
    </div>
    <p className="text-xs font-bold text-[var(--pmuted)]">جارٍ تجهيز شاشة العرض المباشر...</p>
  </div>
);

const ModalLoadingFallback: React.FC = () => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
    aria-busy="true"
  >
    <div className="flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-[var(--panel)] border border-[var(--pline)] shadow-2xl text-xs font-bold text-[var(--ptxt)]">
      <Loader2 className="w-4 h-4 animate-spin text-[#00B050]" />
      <span>جارٍ فتح النافذة...</span>
    </div>
  </div>
);

const LockScreenFallback: React.FC = () => (
  <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--page)] text-[var(--ptxt)] p-4">
    <div className="flex items-center gap-2.5 text-xs font-bold text-[var(--pmuted)]">
      <Loader2 className="w-4 h-4 animate-spin text-[#00B050]" />
      <span>جارٍ تجهيز شاشة القفل...</span>
    </div>
  </div>
);

const ApkWebLoginBridge: React.FC<{ onStayInWeb: () => void }> = ({ onStayInWeb }) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [returnDeepLink, setReturnDeepLink] = useState('');
  const [signedEmail, setSignedEmail] = useState<string | null>(null);
  const [signedChannel, setSignedChannel] = useState<string | null>(null);

  const handleBrowserLogin = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await completeApkWebLoginFromBrowser();
      setReturnDeepLink(res.deepLinkUrl);
      setSignedEmail(res.email);
      setSignedChannel(res.channel?.title ?? null);
      window.location.href = res.deepLinkUrl;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إتمام تسجيل الدخول بحساب Google.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--page)] text-[var(--ptxt)] p-4">
      <div className="w-full max-w-md rounded-2xl bg-[var(--panel)] border border-[var(--pline)] p-6 shadow-2xl flex flex-col gap-4 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#00B050]/15 border border-[#00B050]/35 flex items-center justify-center">
          <Youtube className="w-6 h-6 text-rose-500" />
        </div>
        <h1 className="text-lg font-extrabold">ربط حساب Google والعودة للتطبيق</h1>
        <p className="text-xs text-[var(--pmuted)] leading-relaxed">
          سجّل دخولك عبر المتصفح بحساب Google / YouTube المطلوب، وسيتم إعادتك تلقائياً إلى تطبيق{' '}
          <strong>استوديو كويز برو</strong> مسجلاً الدخول وجاهزاً للرفع.
        </p>

        {!returnDeepLink ? (
          <GoogleSignInButton
            loading={loading}
            label="تسجيل الدخول بحساب Google والعودة للتطبيق"
            onClick={() => void handleBrowserLogin()}
          />
        ) : (
          <div className="flex flex-col gap-3 p-3.5 rounded-xl bg-[#00B050]/12 border border-[#00B050]/40">
            <p className="text-xs font-bold text-[#00B050] dark:text-[#6ee7b7]">
              تم تسجيل الدخول بنجاح {signedChannel ? `(${signedChannel})` : signedEmail ? `(${signedEmail})` : ''}
            </p>
            <a
              href={returnDeepLink}
              className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-[#00B050] hover:bg-[#00c85b] text-white text-xs font-extrabold transition-colors"
            >
              <span>العودة إلى تطبيق كويز برو الآن</span>
            </a>
          </div>
        )}

        {errorMsg && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-400">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          onClick={onStayInWeb}
          className="text-xs font-semibold text-[var(--pmuted)] hover:text-[var(--ptxt)] cursor-pointer"
        >
          متابعة العمل على نسخة الموقع بدلاً من ذلك
        </button>
      </div>
    </div>
  );
};

function buildDefaultPublishKit(proj: QuizProject): YoutubePublishKit {
  const targetSlides = proj.slides;
  const firstQ = (targetSlides[0]?.question || 'تحدي المعلومات').trim();
  const shortQ = firstQ.length > 48 ? `${firstQ.slice(0, 48)}...` : firstQ;
  const isShorts = proj.template.aspectRatio !== '16:9';
  const hashtags = isShorts
    ? ['#Shorts', '#أسئلة', '#تحدي_المعلومات', '#اختبر_ذكاءك', '#ثقافة_عامة']
    : ['#أسئلة', '#تحدي_المعلومات', '#اختبر_ذكاءك', '#ثقافة_عامة'];
  const title = isShorts ? `${shortQ} #Shorts` : `تحدي الأسئلة: ${shortQ}`;
  const description = `هل تستطيع الإجابة على ${
    targetSlides.length > 1 ? `جميع الأسئلة (${targetSlides.length} أسئلة)` : 'هذا السؤال'
  } قبل انتهاء الوقت؟ ⏱️🔥\nاكتب نتيجتك في التعليقات ولا تنسَ الاشتراك في القناة!\n\n${hashtags.join(' ')}`;
  const tags = ['أسئلة', 'تحدي المعلومات', 'اختبر ذكاءك', 'شورتس', 'ثقافة عامة', 'مسابقات'];
  const pinnedComment =
    targetSlides.length > 1
      ? `كم إجابة صحيحة جبت من أصل ${targetSlides.length}؟ اكتب نتيجتك في التعليقات 👇🔥`
      : 'هل عرفت الإجابة الصحيحة قبل انتهاء المؤقت؟ اكتب نعم أو لا في التعليقات 👇🔥';

  return { title, description, hashtags, tags, pinnedComment };
}

export interface AppProps {
  initialProjectId?: string;
  initialWorkspaceType?: ProjectWorkspaceType;
  returnLabel?: string;
  onBackToStudio?: () => void;
  onOpenSeriesStudio?: () => void;
}

export default function App({
  initialProjectId,
  initialWorkspaceType,
  returnLabel,
  onBackToStudio,
  onOpenSeriesStudio,
}: AppProps = {}) {
  const [project, setProject] = useState<QuizProject>(() => createDefaultProject());
  const [projectsList, setProjectsList] = useState<ProjectSummary[]>([]);
  const [isWorkspaceDrawerOpen, setIsWorkspaceDrawerOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>('slides');
  const [tabHistory, setTabHistory] = useState<StudioTab[]>([]);
  const [mobileStageMode, setMobileStageMode] = useState<MobileStageMode>('compact');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [studioUiTheme, setStudioUiTheme] = useState<StudioUiTheme>(() => {
    try {
      const saved = localStorage.getItem(UI_THEME_STORAGE_KEY) as StudioUiTheme | null;
      if (saved && STUDIO_UI_THEMES.some((t) => t.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'darkGold';
  });
  const [studioUiMode, setStudioUiMode] = useState<StudioUiMode>(() => {
    try {
      const saved = localStorage.getItem(UI_MODE_STORAGE_KEY) as StudioUiMode | null;
      if (saved === 'simple' || saved === 'pro') return saved;
    } catch {
      // ignore
    }
    return 'pro';
  });
  const [isThumbStudioOpen, setIsThumbStudioOpen] = useState(false);
  const [isAiPresenterOpen, setIsAiPresenterOpen] = useState(false);
  const [aiPresenterConfigured, setAiPresenterConfigured] = useState(false);
  const [customThumbnailBlob, setCustomThumbnailBlob] = useState<Blob | null>(null);
  const [customThumbnailPreviewUrl, setCustomThumbnailPreviewUrl] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(() => isAppLockEnabled());
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const [isBatchExportOpen, setIsBatchExportOpen] = useState(false);
  const [isCompilationOpen, setIsCompilationOpen] = useState(false);
  const [isBrandKitModalOpen, setIsBrandKitModalOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isTranslateVideoOpen, setIsTranslateVideoOpen] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [vaultRefreshTrigger, setVaultRefreshTrigger] = useState(0);
  const [vaultTotalCount, setVaultTotalCount] = useState<number>(0);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const [hapticsEnabled, setHapticsEnabledState] = useState(() => isHapticsEnabled());
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [showApkWebBridge, setShowApkWebBridge] = useState(() => {
    if (typeof window === 'undefined' || isAndroidNativeApp()) return false;
    return new URLSearchParams(window.location.search).get('apk_login') === '1';
  });

  // Shared YouTube Auth + AI Publishing Kit State
  const [publishKit, setPublishKit] = useState<YoutubePublishKit>(() =>
    buildDefaultPublishKit(createDefaultProject())
  );
  const [tagsInput, setTagsInput] = useState(() =>
    buildDefaultPublishKit(createDefaultProject()).tags.join('، ')
  );
  const kitEditedRef = useRef(false);
  const [ytConnected, setYtConnected] = useState(false);
  const [ytChannel, setYtChannel] = useState<YouTubeChannelInfo | null>(null);
  const [ytEmail, setYtEmail] = useState<string | null>(null);
  const [ytPlaylists, setYtPlaylists] = useState<YouTubePlaylistItem[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const [ytPrivacy, setYtPrivacy] = useState<YouTubePrivacyStatus>('private');
  const [ytUseSchedule, setYtUseSchedule] = useState(false);
  const [ytScheduleLocal, setYtScheduleLocal] = useState('');
  const [ytAutoPostComment, setYtAutoPostComment] = useState(true);
  const [isConnectingYt, setIsConnectingYt] = useState(false);
  const [ytAuthError, setYtAuthError] = useState('');

  // Firebase Email Cloud Sync State
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [cloudSyncMeta, setCloudSyncMeta] = useState<CloudSyncMeta | null>(() =>
    getCloudSyncMeta()
  );
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const lastSyncedUidRef = useRef<string | null>(null);

  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const hasLocalMutationRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const pastRef = useRef<QuizProject[]>([]);
  const futureRef = useRef<QuizProject[]>([]);
  const lastHistoryPushTimeRef = useRef(0);
  const audioSyncSigRef = useRef('');

  useEffect(() => {
    let active = true;
    void seedAllStarterBanksIfNeeded(false)
      .then(() => getBankStats())
      .then((stats) => {
        if (!active) return;
        setVaultTotalCount(stats.total);
        setVaultRefreshTrigger((n) => n + 1);
      })
      .catch(() => {
        void getBankStats()
          .then((stats) => {
            if (active) setVaultTotalCount(stats.total);
          })
          .catch(() => {});
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchAiPresenterStatus()
      .then((st) => {
        if (active) setAiPresenterConfigured(Boolean(st.configured));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (vaultRefreshTrigger === 0) return;
    let active = true;
    void getBankStats()
      .then((stats) => {
        if (active) setVaultTotalCount(stats.total);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [vaultRefreshTrigger]);

  // Background idle preloading: let initial UI + active stage/tab finish painting first,
  // then warm up secondary tabs and modals quietly during browser idle slices.
  useEffect(() => {
    if (!isLoaded || isLocked || showApkWebBridge || typeof window === 'undefined') return;

    let cancelled = false;
    const cancelHandles: Array<() => void> = [];

    const scheduleIdle = (cb: () => void, fallbackDelayMs: number) => {
      const win = window as Window & {
        requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        const id = win.requestIdleCallback(
          () => {
            if (!cancelled) cb();
          },
          { timeout: fallbackDelayMs + 1500 }
        );
        cancelHandles.push(() => win.cancelIdleCallback?.(id));
      } else {
        const id = window.setTimeout(() => {
          if (!cancelled) cb();
        }, fallbackDelayMs);
        cancelHandles.push(() => window.clearTimeout(id));
      }
    };

    const backgroundSteps: Array<() => void> = [
      () => {
        void loadAiGeneratorPanel();
        void loadAudioTimingPanel();
      },
      () => {
        void loadTemplateDesignPanel();
      },
      () => {
        void loadAvatarMotionPanel();
        void loadBulkImportPanel();
        void loadYouTubePublishPanel();
      },
      () => {
        void loadProjectsModal();
        void loadQuestionBankVaultModal();
      },
      () => {
        void loadExportVideoModal();
        void loadThumbnailStudioModal();
        void loadAiPresenterStudioModal();
        void loadBrandKitSwitcherModal();
        void loadContentCalendarModal();
        void loadTranslateVideoModal();
        void loadAppLockGate();
      },
    ];

    const runStep = (idx: number) => {
      if (cancelled || idx >= backgroundSteps.length) return;
      scheduleIdle(() => {
        backgroundSteps[idx]();
        runStep(idx + 1);
      }, 650 + idx * 450);
    };

    const starterTimer = window.setTimeout(() => {
      runStep(0);
    }, 900);
    cancelHandles.push(() => window.clearTimeout(starterTimer));

    return () => {
      cancelled = true;
      cancelHandles.forEach((fn) => fn());
    };
  }, [isLoaded, isLocked, showApkWebBridge]);

  useEffect(() => {
    const onBatchProjectsUpdated = (e: Event) => {
      const custom = e as CustomEvent<{
        updatedIds?: string[];
        updatedActiveTemplate?: QuizProject['template'];
      }>;
      const updatedIds = custom.detail?.updatedIds;
      const nextTpl = custom.detail?.updatedActiveTemplate;
      if (nextTpl && Array.isArray(updatedIds) && updatedIds.includes(projectRef.current.id)) {
        setProject((prev) => ({ ...prev, template: nextTpl, updatedAt: Date.now() }));
      }
    };
    window.addEventListener('quizpro-projects-batch-updated', onBatchProjectsUpdated);
    return () =>
      window.removeEventListener('quizpro-projects-batch-updated', onBatchProjectsUpdated);
  }, []);

  useEffect(() => {
    if (!isToolsMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setIsToolsMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [isToolsMenuOpen]);

  const navigateToTab = useCallback((nextTab: StudioTab) => {
    triggerHaptic('selection');
    setActiveTab((prev) => {
      if (prev !== nextTab) {
        setTabHistory((hist) => [...hist.slice(-10), prev]);
      }
      return nextTab;
    });
  }, []);

  useEffect(() => {
    return setRootBackHandler(() => {
      if (isThumbStudioOpen) {
        setIsThumbStudioOpen(false);
        return true;
      }
      if (isExportOpen) {
        setIsExportOpen(false);
        return true;
      }
      if (isVaultOpen) {
        setIsVaultOpen(false);
        setVaultRefreshTrigger((n) => n + 1);
        return true;
      }
      if (isProjectsOpen) {
        setIsProjectsOpen(false);
        return true;
      }
      if (isBatchExportOpen) {
        setIsBatchExportOpen(false);
        return true;
      }
      if (isBrandKitModalOpen) {
        setIsBrandKitModalOpen(false);
        return true;
      }
      if (isCalendarOpen) {
        setIsCalendarOpen(false);
        return true;
      }
      if (isTranslateVideoOpen) {
        setIsTranslateVideoOpen(false);
        return true;
      }
      if (isLockModalOpen) {
        setIsLockModalOpen(false);
        return true;
      }
      if (mobileStageMode !== 'compact') {
        setMobileStageMode('compact');
        return true;
      }
      if (tabHistory.length > 0) {
        const prevTab = tabHistory[tabHistory.length - 1];
        setTabHistory((hist) => hist.slice(0, -1));
        setActiveTab(prevTab);
        return true;
      }
      if (activeTab !== 'slides') {
        setActiveTab('slides');
        return true;
      }
      return false;
    });
  }, [isThumbStudioOpen, isExportOpen, isVaultOpen, isProjectsOpen, isBatchExportOpen, isBrandKitModalOpen, isCalendarOpen, isTranslateVideoOpen, isLockModalOpen, mobileStageMode, tabHistory, activeTab]);

  const handleOpenInteractiveChallengeUrl = useCallback((challengeUrl: string) => {
    try {
      window.history.pushState({}, '', challengeUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch {
      // Fallback: keep user notified with copied link
      setAiNotice('تعذر فتح المعاينة المباشرة؛ تم تجهيز الرابط للمشاركة.');
    }
  }, []);

  const handleLaunchInteractiveChallengeFromTools = useCallback(async () => {
    try {
      const url = await buildChallengeShareUrlAsync(project);
      try {
        await navigator.clipboard?.writeText(url);
      } catch {
        // Ignore clipboard errors in restricted frames
      }
      handleOpenInteractiveChallengeUrl(url);
    } catch {
      setAiNotice('أضف سؤالاً واحداً على الأقل لإنشاء التحدي التفاعلي.');
    }
  }, [handleOpenInteractiveChallengeUrl, project]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-midnight', 'theme-emerald');
    if (studioUiTheme === 'darkGold') {
      root.classList.add('dark');
    } else if (studioUiTheme === 'midnightPro') {
      root.classList.add('dark', 'theme-midnight');
    } else if (studioUiTheme === 'emeraldStudio') {
      root.classList.add('dark', 'theme-emerald');
    }
    try {
      localStorage.setItem(UI_THEME_STORAGE_KEY, studioUiTheme);
    } catch {
      // ignore
    }
  }, [studioUiTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_MODE_STORAGE_KEY, studioUiMode);
    } catch {
      // ignore
    }
  }, [studioUiMode]);

  const updateProject = useCallback(
    (updater: (prev: QuizProject) => QuizProject, immediateHistory = false) => {
      hasLocalMutationRef.current = true;
      setProject((prev) => {
        const nextRaw = updater(prev);
        if (nextRaw === prev) return prev;
        const next: QuizProject = { ...nextRaw, updatedAt: Date.now() };
        const now = Date.now();
        if (immediateHistory || now - lastHistoryPushTimeRef.current > 450 || pastRef.current.length === 0) {
          pastRef.current = [...pastRef.current.slice(-39), prev];
          lastHistoryPushTimeRef.current = now;
        }
        futureRef.current = [];
        setCanUndo(pastRef.current.length > 0);
        setCanRedo(false);
        return next;
      });
    },
    []
  );

  const flushSaveCurrentProject = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (isLoaded) {
      const current = projectRef.current;
      await saveProjectToStore(current, {
        preserveUpdatedAt: (current.updatedAt || 0) === 0 && !hasLocalMutationRef.current,
      });
    }
  }, [isLoaded]);

  const handleUndo = useCallback(() => {
    const activeId = projectRef.current.id;
    const validPast = pastRef.current.filter((snap) => snap.id === activeId);
    if (validPast.length === 0) {
      pastRef.current = [];
      setCanUndo(false);
      return;
    }
    triggerHaptic('light');
    const prevSnapshot = validPast[validPast.length - 1];
    pastRef.current = validPast.slice(0, -1);
    futureRef.current = [
      projectRef.current,
      ...futureRef.current.filter((snap) => snap.id === activeId),
    ].slice(0, 40);
    setProject(prevSnapshot);
    setActiveSlideIndex((idx) => Math.min(idx, Math.max(0, prevSnapshot.slides.length - 1)));
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  const handleRedo = useCallback(() => {
    const activeId = projectRef.current.id;
    const validFuture = futureRef.current.filter((snap) => snap.id === activeId);
    if (validFuture.length === 0) {
      futureRef.current = [];
      setCanRedo(false);
      return;
    }
    triggerHaptic('light');
    const nextSnapshot = validFuture[0];
    futureRef.current = validFuture.slice(1);
    pastRef.current = [
      ...pastRef.current.filter((snap) => snap.id === activeId).slice(-39),
      projectRef.current,
    ];
    setProject(nextSnapshot);
    setActiveSlideIndex((idx) => Math.min(idx, Math.max(0, nextSnapshot.slides.length - 1)));
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) &&
        (target as HTMLInputElement).type !== 'range' &&
        (target as HTMLInputElement).type !== 'checkbox' &&
        (target as HTMLInputElement).type !== 'color';
      if (isTextInput) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
        } else if ((key === 'z' && e.shiftKey) || key === 'y') {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const activeWorkspaceType = inferProjectWorkspaceType(project);
  const activeWorkspaceMeta =
    WORKSPACE_TYPES.find((w) => w.id === activeWorkspaceType) ?? WORKSPACE_TYPES[0];

  const refreshProjectsList = useCallback(async () => {
    try {
      const list = await listProjectsFromStore();
      setProjectsList(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshProjectsList();
    const onSynced = () => void refreshProjectsList();
    window.addEventListener('quizpro-cloud-synced', onSynced);
    return () => window.removeEventListener('quizpro-cloud-synced', onSynced);
  }, [refreshProjectsList]);

  useEffect(() => {
    if (activeWorkspaceType === 'reminder' && activeTab === 'avatar') {
      setActiveTab('slides');
    }
  }, [activeWorkspaceType, activeTab]);

  useEffect(() => {
    let active = true;
    const loader = (async () => {
      if (initialProjectId) {
        const byId = await loadProjectById(initialProjectId);
        if (byId) return byId;
      }
      const loaded = await loadProjectFromStore();
      if (initialWorkspaceType && !initialProjectId) {
        if (inferProjectWorkspaceType(loaded) !== initialWorkspaceType) {
          const all = await listProjectsFromStore();
          const match = all.find(
            (p) => (p.workspaceType ?? 'quiz4') === initialWorkspaceType
          );
          if (match) {
            const loadedMatch = await loadProjectById(match.id);
            if (loadedMatch) return loadedMatch;
          }
          return createWorkspaceProject(initialWorkspaceType);
        }
      }
      return loaded;
    })();

    void loader.then((loaded) => {
      if (!active) return;
      if (!hasLocalMutationRef.current || (initialProjectId && loaded.id === initialProjectId)) {
        setProject(loaded);
        if (loaded.publishKit) {
          kitEditedRef.current = true;
          setPublishKit({
            title: loaded.publishKit.title,
            description: loaded.publishKit.description,
            hashtags: [...loaded.publishKit.hashtags],
            tags: [...loaded.publishKit.tags],
            pinnedComment: loaded.publishKit.pinnedComment,
          });
          setTagsInput(loaded.publishKit.tags.join('، '));
        } else {
          kitEditedRef.current = false;
          const fallback = buildDefaultPublishKit(loaded);
          setPublishKit(fallback);
          setTagsInput(fallback.tags.join('، '));
        }
      }
      setIsLoaded(true);
      void refreshProjectsList();
    });
    return () => {
      active = false;
    };
  }, [initialProjectId, initialWorkspaceType, refreshProjectsList]);

  useEffect(() => {
    if (!isLoaded) return;
    const preserveZero = (project.updatedAt || 0) === 0 && !hasLocalMutationRef.current;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void saveProjectToStore(project, { preserveUpdatedAt: preserveZero }).then(() => {
        void refreshProjectsList();
        const shouldPushCloud =
          cloudUser &&
          (hasLocalMutationRef.current ||
            project.id !== 'default-shorts-project' ||
            (project.updatedAt || 0) > 0);
        if (shouldPushCloud) {
          const toPush =
            (project.updatedAt || 0) > 0 ? project : { ...project, updatedAt: Date.now() };
          void pushSingleProjectToCloud(toPush).catch(() => {});
        }
      });
    }, 550);
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [project, isLoaded, cloudUser, refreshProjectsList]);

  useEffect(() => {
    const flushSave = () => {
      if (isLoaded) {
        if (autosaveTimerRef.current !== null) {
          window.clearTimeout(autosaveTimerRef.current);
          autosaveTimerRef.current = null;
        }
        const current = projectRef.current;
        void saveProjectToStore(current, {
          preserveUpdatedAt: (current.updatedAt || 0) === 0 && !hasLocalMutationRef.current,
        });
      }
    };
    window.addEventListener('pagehide', flushSave);
    window.addEventListener('beforeunload', flushSave);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      window.removeEventListener('beforeunload', flushSave);
    };
  }, [isLoaded]);

  useEffect(() => {
    return initYouTubeAuthListener((session) => {
      setYtConnected(session.connected);
      setYtChannel(session.channel);
      setYtEmail(session.email);
      if (session.connected && session.token) {
        void fetchMyYouTubePlaylists(session.token).then(setYtPlaylists);
      } else {
        setYtPlaylists([]);
        setSelectedPlaylistId('');
      }
    });
  }, []);

  useEffect(() => {
    if (kitEditedRef.current) return;
    const fallback = buildDefaultPublishKit(project);
    setPublishKit(fallback);
    setTagsInput(fallback.tags.join('، '));
  }, [project.id, project.slides, project.template.aspectRatio]);

  const handleUpdatePublishKit = useCallback(
    (updater: (prev: YoutubePublishKit) => YoutubePublishKit) => {
      kitEditedRef.current = true;
      hasLocalMutationRef.current = true;
      setPublishKit((prev) => {
        const next = updater(prev);
        setProject((proj) => ({ ...proj, publishKit: next, updatedAt: Date.now() }));
        return next;
      });
    },
    []
  );

  const handleUpdateTagsInput = useCallback((val: string) => {
    kitEditedRef.current = true;
    hasLocalMutationRef.current = true;
    setTagsInput(val);
    const parsedTags = val
      .split(/[،,]/)
      .map((t) => t.trim())
      .filter(Boolean);
    setProject((proj) => {
      const baseKit = proj.publishKit ?? buildDefaultPublishKit(proj);
      return {
        ...proj,
        publishKit: { ...baseKit, tags: parsedTags },
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleResetDefaultKit = useCallback(() => {
    kitEditedRef.current = false;
    hasLocalMutationRef.current = true;
    const fallback = buildDefaultPublishKit(projectRef.current);
    setPublishKit(fallback);
    setTagsInput(fallback.tags.join('، '));
    setProject((proj) => ({ ...proj, publishKit: undefined, updatedAt: Date.now() }));
  }, []);

  const handleConnectYouTube = useCallback(async () => {
    if (isConnectingYt) return;
    setIsConnectingYt(true);
    setYtAuthError('');
    try {
      const res = await connectYouTubeWithPopup();
      setYtConnected(true);
      setYtChannel(res.channel);
      setYtEmail(res.email);
      const pls = await fetchMyYouTubePlaylists(res.accessToken);
      setYtPlaylists(pls);
    } catch (err) {
      setYtAuthError(err instanceof Error ? err.message : 'تعذر ربط حساب Google / YouTube.');
    } finally {
      setIsConnectingYt(false);
    }
  }, [isConnectingYt]);

  const handleDisconnectYouTube = useCallback(async () => {
    setYtAuthError('');
    await disconnectYouTubeSession();
    setYtConnected(false);
    setYtChannel(null);
    setYtEmail(null);
    setYtPlaylists([]);
    setSelectedPlaylistId('');
  }, []);

  const switchToProject = useCallback(
    async (
      nextProjectRaw: QuizProject,
      options?: {
        goToSlidesTab?: boolean;
        notice?: string | null;
        markMutated?: boolean;
        skipFlushCurrent?: boolean;
      }
    ) => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      const outgoing = projectRef.current;
      if (!options?.skipFlushCurrent && outgoing.id !== nextProjectRaw.id) {
        await saveProjectToStore(outgoing, {
          preserveUpdatedAt: (outgoing.updatedAt || 0) === 0 && !hasLocalMutationRef.current,
        });
        if (cloudUser && (outgoing.updatedAt || 0) > 0) {
          void pushSingleProjectToCloud(outgoing).catch(() => {});
        }
      }

      const normalized = deepCloneProject(normalizeLoadedProject(nextProjectRaw));

      pastRef.current = [];
      futureRef.current = [];
      lastHistoryPushTimeRef.current = 0;
      setCanUndo(false);
      setCanRedo(false);
      hasLocalMutationRef.current = Boolean(options?.markMutated);
      audioSyncSigRef.current = '';
      setActiveSlideIndex(0);
      setTabHistory([]);
      if (options?.goToSlidesTab) {
        setActiveTab('slides');
      }
      setCustomThumbnailBlob(null);
      setCustomThumbnailPreviewUrl(null);
      setAiNotice(options?.notice ?? null);

      if (normalized.publishKit) {
        kitEditedRef.current = true;
        setPublishKit({
          title: normalized.publishKit.title,
          description: normalized.publishKit.description,
          hashtags: [...normalized.publishKit.hashtags],
          tags: [...normalized.publishKit.tags],
          pinnedComment: normalized.publishKit.pinnedComment,
        });
        setTagsInput(normalized.publishKit.tags.join('، '));
      } else {
        kitEditedRef.current = false;
        const fallback = buildDefaultPublishKit(normalized);
        setPublishKit(fallback);
        setTagsInput(fallback.tags.join('، '));
      }

      setProject(normalized);
      await saveProjectToStore(normalized, {
        preserveUpdatedAt: (normalized.updatedAt || 0) === 0,
      });
      await refreshProjectsList();
      if (cloudUser && !options?.skipFlushCurrent && (normalized.updatedAt || 0) > 0) {
        void pushSingleProjectToCloud(normalized).catch(() => {});
      }
    },
    [cloudUser, refreshProjectsList]
  );

  const handleSplitSlideToProject = useCallback(
    async (slideIdx: number) => {
      const curr = projectRef.current;
      const sourceSlide = curr.slides[slideIdx];
      if (!sourceSlide) return;
      await flushSaveCurrentProject();
      const wsType = inferProjectWorkspaceType(curr);
      const snippet = (sourceSlide.question || '').trim().replace(/\s+/g, ' ').slice(0, 28);
      const kindLabel =
        sourceSlide.slideType === 'reminderKaraoke'
          ? `دعاء ${slideIdx + 1}`
          : isNarrativeSlideType(sourceSlide.slideType)
            ? `مشهد ${slideIdx + 1}`
            : `سؤال ${slideIdx + 1}`;
      const isolatedProject: QuizProject = {
        id: createUniqueId('proj'),
        name: snippet ? `${kindLabel}: ${snippet}` : `${curr.name} — ${kindLabel}`,
        workspaceType: wsType,
        preferredAiVoice: curr.preferredAiVoice,
        slides: [deepCloneSlide(sourceSlide, true)],
        template: deepCloneValue(curr.template),
        timing: deepCloneValue(curr.timing),
        audio: deepCloneValue(curr.audio),
        updatedAt: Date.now(),
      };
      await saveProjectToStore(isolatedProject, { setAsActive: false });
      await refreshProjectsList();
      setAiNotice(
        `تم حفظ «${isolatedProject.name}» كمشروع مستقل تماماً — يمكنك فتحه والعمل عليه بمفرده من «المشاريع».`
      );
    },
    [flushSaveCurrentProject, refreshProjectsList]
  );

  const handleSplitAllSlidesToProjects = useCallback(async () => {
    const curr = projectRef.current;
    if (curr.slides.length <= 1) return 0;
    const now = Date.now();
    const wsType = inferProjectWorkspaceType(curr);
    const standaloneBatch: QuizProject[] = curr.slides.map((slide, idx) => {
      const snippet = (slide.question || '').trim().replace(/\s+/g, ' ').slice(0, 26);
      const kindLabel =
        slide.slideType === 'reminderKaraoke'
          ? `دعاء ${idx + 1}`
          : isNarrativeSlideType(slide.slideType)
            ? `مشهد ${idx + 1}`
            : `سؤال ${idx + 1}`;
      return {
        id: createUniqueId('proj'),
        name: snippet ? `${kindLabel}: ${snippet}` : `${curr.name} — ${kindLabel}`,
        workspaceType: wsType,
        preferredAiVoice: curr.preferredAiVoice,
        slides: [deepCloneSlide(slide, true)],
        template: deepCloneValue(curr.template),
        timing: deepCloneValue(curr.timing),
        audio: deepCloneValue(curr.audio),
        updatedAt: now + idx,
      };
    });
    await saveProjectsToLibraryBatch(standaloneBatch);
    await refreshProjectsList();
    return standaloneBatch.length;
  }, [refreshProjectsList]);

  const handleCreateBlankProject = useCallback(async () => {
    triggerHaptic('medium');
    const wsType = inferProjectWorkspaceType(projectRef.current);
    const meta = WORKSPACE_TYPES.find((w) => w.id === wsType) ?? WORKSPACE_TYPES[0];
    const existing = await listProjectsFromStore();
    const sameWsCount = existing.filter((p) => (p.workspaceType ?? 'quiz4') === wsType).length;
    const fresh = createWorkspaceProject(wsType, `${meta.shortLabel} ${sameWsCount + 1}`, true);
    const boundKit = await getBoundBrandKitForWorkspace(wsType);
    if (boundKit) {
      fresh.template = applyBrandKitToTemplate(fresh.template, boundKit);
      if (typeof boundKit.thinkingDuration === 'number' && boundKit.thinkingDuration > 0) {
        fresh.timing = { ...fresh.timing, thinkingDuration: boundKit.thinkingDuration };
      }
    } else if (wsType !== 'reminder' && wsType !== 'math') {
      const customDef = await getDefaultCustomPreset();
      if (customDef) {
        fresh.template = {
          ...DEFAULT_TEMPLATE,
          ...customDef.template,
        };
        if (customDef.timing) {
          fresh.timing = { ...customDef.timing };
        }
        if (customDef.audio) {
          fresh.audio = cloneAudioSettings(customDef.audio);
        }
      }
    }
    await switchToProject(fresh, {
      goToSlidesTab: true,
      markMutated: true,
      notice: `تم فتح مشروع جديد مستقل داخل قسم «${meta.shortLabel}» (${fresh.name}) ✓`,
    });
  }, [switchToProject]);

  const handleSelectWorkspace = useCallback(
    async (wsType: ProjectWorkspaceType) => {
      triggerHaptic('selection');
      setIsWorkspaceDrawerOpen(false);
      const currentWs = inferProjectWorkspaceType(projectRef.current);
      if (currentWs === wsType) return;

      const meta = WORKSPACE_TYPES.find((w) => w.id === wsType) ?? WORKSPACE_TYPES[0];
      const existing = await listProjectsFromStore();
      const match = existing.find((p) => (p.workspaceType ?? 'quiz4') === wsType);
      if (match) {
        const loaded = await loadProjectById(match.id);
        if (loaded) {
          await switchToProject(loaded, {
            goToSlidesTab: true,
            notice: `تم الانتقال إلى مساحة عمل «${meta.label}» ✓`,
          });
          return;
        }
      }

      const fresh = createWorkspaceProject(wsType);
      const boundKit = await getBoundBrandKitForWorkspace(wsType);
      if (boundKit) {
        fresh.template = applyBrandKitToTemplate(fresh.template, boundKit);
        if (typeof boundKit.thinkingDuration === 'number' && boundKit.thinkingDuration > 0) {
          fresh.timing = { ...fresh.timing, thinkingDuration: boundKit.thinkingDuration };
        }
      }
      await switchToProject(fresh, {
        goToSlidesTab: true,
        markMutated: true,
        notice: `تم فتح مساحة عمل جديدة: «${meta.label}» ✓`,
      });
    },
    [switchToProject]
  );

  const handleCreateProjectInWorkspace = useCallback(
    async (wsType: ProjectWorkspaceType) => {
      triggerHaptic('medium');
      setIsWorkspaceDrawerOpen(false);
      const meta = WORKSPACE_TYPES.find((w) => w.id === wsType) ?? WORKSPACE_TYPES[0];
      const existing = await listProjectsFromStore();
      const count = existing.filter((p) => (p.workspaceType ?? 'quiz4') === wsType).length;
      const fresh = createWorkspaceProject(wsType, `${meta.shortLabel} ${count + 1}`);
      const boundKit = await getBoundBrandKitForWorkspace(wsType);
      if (boundKit) {
        fresh.template = applyBrandKitToTemplate(fresh.template, boundKit);
        if (typeof boundKit.thinkingDuration === 'number' && boundKit.thinkingDuration > 0) {
          fresh.timing = { ...fresh.timing, thinkingDuration: boundKit.thinkingDuration };
        }
      }
      await switchToProject(fresh, {
        goToSlidesTab: true,
        markMutated: true,
        notice: `تم إنشاء مشروع جديد في «${meta.shortLabel}»: ${fresh.name} ✓`,
      });
    },
    [switchToProject]
  );

  const handleSelectGameChallenge = useCallback(
    async (slideType: SlideType) => {
      triggerHaptic('selection');
      setIsWorkspaceDrawerOpen(false);
      const gameMeta = VIRAL_GAME_OPTIONS.find((g) => g.id === slideType);
      const label = gameMeta?.label || 'ألعاب وتحديات';

      const current = projectRef.current;
      const currentWs = inferProjectWorkspaceType(current);
      const currentPrimary = current.slides[activeSlideIndex]?.slideType ?? current.slides[0]?.slideType;
      if (currentWs === 'viralTrends' && currentPrimary === slideType) {
        setActiveTab('slides');
        return;
      }

      const existing = await listProjectsFromStore();
      const match = existing.find(
        (p) => (p.workspaceType ?? 'quiz4') === 'viralTrends' && p.primarySlideType === slideType
      );
      if (match) {
        const loaded = await loadProjectById(match.id);
        if (loaded) {
          await switchToProject(loaded, {
            goToSlidesTab: true,
            notice: `تم فتح قسم «${label}» ✓`,
          });
          return;
        }
      }

      const fresh = createWorkspaceProject('viralTrends', undefined, false, slideType);
      const boundKit = await getBoundBrandKitForWorkspace('viralTrends');
      if (boundKit) {
        fresh.template = applyBrandKitToTemplate(fresh.template, boundKit);
        if (typeof boundKit.thinkingDuration === 'number' && boundKit.thinkingDuration > 0) {
          fresh.timing = { ...fresh.timing, thinkingDuration: boundKit.thinkingDuration };
        }
      }
      await switchToProject(fresh, {
        goToSlidesTab: true,
        markMutated: true,
        notice: `تم فتح تحدي جديد: «${label}» ✓`,
      });
    },
    [activeSlideIndex, switchToProject]
  );

  const handleCreateGameChallenge = useCallback(
    async (slideType: SlideType) => {
      triggerHaptic('medium');
      setIsWorkspaceDrawerOpen(false);
      const gameMeta = VIRAL_GAME_OPTIONS.find((g) => g.id === slideType);
      const baseTitle = gameMeta?.projectTitle || 'ألعاب وتحديات';
      const existing = await listProjectsFromStore();
      const count = existing.filter(
        (p) => (p.workspaceType ?? 'quiz4') === 'viralTrends' && p.primarySlideType === slideType
      ).length;
      const fresh = createWorkspaceProject(
        'viralTrends',
        count > 0 ? `${baseTitle} ${count + 1}` : baseTitle,
        false,
        slideType
      );
      const boundKit = await getBoundBrandKitForWorkspace('viralTrends');
      if (boundKit) {
        fresh.template = applyBrandKitToTemplate(fresh.template, boundKit);
        if (typeof boundKit.thinkingDuration === 'number' && boundKit.thinkingDuration > 0) {
          fresh.timing = { ...fresh.timing, thinkingDuration: boundKit.thinkingDuration };
        }
      }
      await switchToProject(fresh, {
        goToSlidesTab: true,
        markMutated: true,
        notice: `تم إنشاء مشروع جديد: «${fresh.name}» ✓`,
      });
    },
    [switchToProject]
  );

  const handleSelectProjectById = useCallback(
    async (projectId: string) => {
      setIsWorkspaceDrawerOpen(false);
      if (projectId === projectRef.current.id) return;
      const loaded = await loadProjectById(projectId);
      if (!loaded) return;
      triggerHaptic('selection');
      await switchToProject(loaded, {
        goToSlidesTab: true,
      });
    },
    [switchToProject]
  );

  const handleDeleteProjectById = useCallback(
    async (projectId: string) => {
      triggerHaptic('medium');
      const existing = await listProjectsFromStore();
      const current = projectRef.current;
      const currentWs = inferProjectWorkspaceType(current);

      if (projectId === current.id) {
        const nextSameWs = existing.find(
          (p) => p.id !== projectId && (p.workspaceType ?? 'quiz4') === currentWs
        );
        if (nextSameWs) {
          const loaded = await loadProjectById(nextSameWs.id);
          if (loaded) {
            await switchToProject(loaded, { skipFlushCurrent: true });
          }
        } else {
          const fresh = createWorkspaceProject(currentWs);
          await switchToProject(fresh, { skipFlushCurrent: true, markMutated: true });
        }
      }

      await deleteProjectFromStore(projectId);
      if (cloudUser) {
        void deleteCloudProject(projectId).catch(() => {});
      }
      await refreshProjectsList();
    },
    [cloudUser, refreshProjectsList, switchToProject]
  );

  const runCloudWorkspaceSync = useCallback(
    async (showStatusNotice = false) => {
      setIsCloudSyncing(true);
      setCloudSyncError(null);
      try {
        const result = await syncFullWorkspaceWithCloud(projectRef.current);
        const nextMeta = getCloudSyncMeta();
        setCloudSyncMeta(nextMeta);
        setVaultRefreshTrigger((n) => n + 1);
        window.dispatchEvent(new Event('quizpro-cloud-synced'));

        const current = projectRef.current;
        const currentIsUntouchedDefault =
          current.id === 'default-shorts-project' &&
          (current.updatedAt || 0) === 0 &&
          !hasLocalMutationRef.current;

        if (result.workspace.updatedActiveProject && !hasLocalMutationRef.current) {
          await switchToProject(result.workspace.updatedActiveProject, {
            skipFlushCurrent: true,
            markMutated: false,
          });
        } else if (currentIsUntouchedDefault && result.workspace.newestCloudProject) {
          await switchToProject(result.workspace.newestCloudProject, {
            skipFlushCurrent: true,
            markMutated: false,
          });
        }

        if (showStatusNotice) {
          const totalPulled =
            result.bank.pulled +
            result.workspace.projectsPulled +
            result.workspace.presetsPulled;
          const emailLabel = nextMeta?.lastSyncedEmail || '';
          setAiNotice(
            totalPulled > 0
              ? `تمت مزامنة الإيميل (${emailLabel}) واسترجاع ${result.workspace.projectsPulled} مشاريع و ${result.bank.pulled} أسئلة و ${result.workspace.presetsPulled} ستايل ☁️✓`
              : `حسابك (${emailLabel}) متصل ومتزامن بالكامل مع السحابة ☁️✓`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر إتمام المزامنة السحابية.';
        setCloudSyncError(msg);
      } finally {
        setIsCloudSyncing(false);
      }
    },
    [switchToProject]
  );

  const handleCloudSignIn = useCallback(async () => {
    if (isCloudSyncing) return;
    triggerHaptic('medium');
    setIsCloudSyncing(true);
    setCloudSyncError(null);
    try {
      const user = await signInWithGoogleForSync();
      setCloudUser(user);
      lastSyncedUidRef.current = user.uid;
      await runCloudWorkspaceSync(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل الدخول بحساب Google.';
      setCloudSyncError(msg);
      setIsCloudSyncing(false);
    }
  }, [isCloudSyncing, runCloudWorkspaceSync]);

  const handleCloudSignOut = useCallback(async () => {
    setCloudSyncError(null);
    lastSyncedUidRef.current = null;
    await signOutFirebaseUser();
    setCloudUser(null);
    setAiNotice('تم تسجيل الخروج من الحساب السحابي. مشاريعك المحلية ما زالت محفوظة على الجهاز.');
  }, []);

  useEffect(() => {
    return subscribeFirebaseUser((user) => {
      setCloudUser(user);
      if (!user) {
        lastSyncedUidRef.current = null;
      }
    });
  }, []);

  useEffect(() => {
    if (!isLoaded || !cloudUser) return;
    if (lastSyncedUidRef.current === cloudUser.uid) return;
    lastSyncedUidRef.current = cloudUser.uid;
    void runCloudWorkspaceSync(true);
  }, [isLoaded, cloudUser, runCloudWorkspaceSync]);

  useEffect(() => {
    if (!isLoaded) return;
    const targetProjectId = project.id;
    const urls: string[] = [];
    if (project.template.introHookAudio?.dataUrl) {
      urls.push(
        `h:${project.template.introHookAudio.dataUrl.slice(0, 32)}:${project.template.introHookAudio.dataUrl.length}`
      );
    }
    if (project.template.endCardAudio?.dataUrl) {
      urls.push(
        `e:${project.template.endCardAudio.dataUrl.slice(0, 32)}:${project.template.endCardAudio.dataUrl.length}`
      );
    }
    (
      [
        'questionEnter',
        'optionEnter',
        'countdownTick',
        'suspense',
        'correctReveal',
        'slideTransition',
        'narrativeBeat',
        'explanationReveal',
        'endCardEnter',
        'bgMusic',
      ] as const
    ).forEach((slot) => {
      const cfg = project.audio[slot];
      if (cfg?.sourceType === 'custom' && cfg.customDataUrl) {
        urls.push(`a:${slot}:${cfg.customDataUrl.slice(0, 32)}:${cfg.customDataUrl.length}`);
      }
    });
    if (project.audio.ambient?.sourceType === 'custom' && project.audio.ambient.customDataUrl) {
      urls.push(
        `amb:${project.audio.ambient.customDataUrl.slice(0, 32)}:${project.audio.ambient.customDataUrl.length}`
      );
    }
    project.slides.forEach((s, si) => {
      if (s.voiceover?.question?.dataUrl) {
        urls.push(`q${si}:${s.voiceover.question.dataUrl.slice(0, 32)}:${s.voiceover.question.dataUrl.length}`);
      }
      if (s.voiceover?.answer?.dataUrl) {
        urls.push(`an${si}:${s.voiceover.answer.dataUrl.slice(0, 32)}:${s.voiceover.answer.dataUrl.length}`);
      }
      if (s.voiceover?.explanation?.dataUrl) {
        urls.push(
          `ex${si}:${s.voiceover.explanation.dataUrl.slice(0, 32)}:${s.voiceover.explanation.dataUrl.length}`
        );
      }
      s.voiceover?.options?.forEach((o, oi) => {
        if (o?.dataUrl) {
          urls.push(`o${si}_${oi}:${o.dataUrl.slice(0, 32)}:${o.dataUrl.length}`);
        }
      });
    });

    if (urls.length === 0) {
      audioSyncSigRef.current = '';
      return;
    }

    const sig = `${targetProjectId}|${urls.join('|')}`;
    if (audioSyncSigRef.current === sig) return;
    audioSyncSigRef.current = sig;

    let cancelled = false;
    const decodeCtx =
      typeof OfflineAudioContext !== 'undefined'
        ? new OfflineAudioContext(1, 1, 48000)
        : undefined;

    void soundEngine
      .syncProjectAudioDurations(project.slides, project.audio, project.template, decodeCtx)
      .then((synced) => {
        if (cancelled) return;
        setProject((prev) => {
          if (prev.id !== targetProjectId) return prev;
          let changed = false;
          const nextSlides = prev.slides.map((s, idx) => {
            const ss = synced.slides[idx];
            if (!s.voiceover || !ss?.voiceover) return s;
            const qChanged =
              s.voiceover.question?.dataUrl &&
              ss.voiceover.question &&
              Math.abs((s.voiceover.question.duration || 0) - ss.voiceover.question.duration) > 0.02;
            const ansChanged =
              s.voiceover.answer?.dataUrl &&
              ss.voiceover.answer &&
              Math.abs((s.voiceover.answer.duration || 0) - ss.voiceover.answer.duration) > 0.02;
            const expChanged =
              s.voiceover.explanation?.dataUrl &&
              ss.voiceover.explanation &&
              Math.abs((s.voiceover.explanation.duration || 0) - ss.voiceover.explanation.duration) > 0.02;
            const optsChanged = Boolean(
              s.voiceover.options?.some(
                (o, oi) =>
                  o?.dataUrl &&
                  ss.voiceover?.options?.[oi] &&
                  Math.abs((o.duration || 0) - ss.voiceover.options[oi]!.duration) > 0.02
              )
            );
            if (!qChanged && !ansChanged && !expChanged && !optsChanged) return s;
            changed = true;
            return { ...s, voiceover: ss.voiceover };
          });

          const nextAudio = { ...prev.audio };
          (
            [
              'questionEnter',
              'optionEnter',
              'countdownTick',
              'suspense',
              'correctReveal',
              'slideTransition',
              'narrativeBeat',
              'explanationReveal',
              'endCardEnter',
              'bgMusic',
            ] as const
          ).forEach((slot) => {
            const pCfg = prev.audio[slot];
            const sCfg = synced.audio[slot];
            if (
              pCfg?.sourceType === 'custom' &&
              pCfg.customDataUrl &&
              sCfg?.duration &&
              Math.abs((pCfg.duration ?? 0) - sCfg.duration) > 0.02
            ) {
              changed = true;
              nextAudio[slot] = { ...pCfg, duration: sCfg.duration };
            }
          });

          let nextTemplate = prev.template;
          if (
            prev.template.introHookAudio?.dataUrl &&
            synced.template.introHookAudio &&
            Math.abs((prev.template.introHookAudio.duration || 0) - synced.template.introHookAudio.duration) >
              0.02
          ) {
            changed = true;
            nextTemplate = { ...nextTemplate, introHookAudio: synced.template.introHookAudio };
          }
          if (
            prev.template.endCardAudio?.dataUrl &&
            synced.template.endCardAudio &&
            Math.abs((prev.template.endCardAudio.duration || 0) - synced.template.endCardAudio.duration) >
              0.02
          ) {
            changed = true;
            nextTemplate = { ...nextTemplate, endCardAudio: synced.template.endCardAudio };
          }

          return changed
            ? { ...prev, slides: nextSlides, audio: nextAudio, template: nextTemplate }
            : prev;
        });
      });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, project.id, project.slides, project.audio, project.template]);

  const totalDuration = getTotalDuration(
    project.slides,
    project.timing,
    project.audio,
    project.template
  );
  const canvasDims = getCanvasDimensions(project.template);

  const handleUpdateSlide = useCallback(
    (idx: number, updated: QuestionSlide) => {
      updateProject((prev) => {
        const nextSlides = [...prev.slides];
        nextSlides[idx] = updated;
        return { ...prev, slides: nextSlides };
      });
    },
    [updateProject]
  );

  const handleAddSlide = useCallback(() => {
    updateProject((prev) => {
      const wsType = inferProjectWorkspaceType(prev);
      const nextNum = prev.slides.length + 1;
      const preferredSlideType =
        wsType === 'viralTrends'
          ? prev.slides[activeSlideIndex]?.slideType ?? prev.slides[0]?.slideType
          : undefined;
      const newSlide = createStarterSlideForWorkspace(wsType, nextNum, false, preferredSlideType);
      const nextSlides = [...prev.slides, newSlide];
      setActiveSlideIndex(nextSlides.length - 1);
      return { ...prev, slides: nextSlides };
    }, true);
  }, [activeSlideIndex, updateProject]);

  const handleDuplicateSlide = useCallback(
    (idx: number) => {
      updateProject((prev) => {
        const source = prev.slides[idx];
        if (!source) return prev;
        const copy = deepCloneSlide(source, true);
        const nextSlides = [
          ...prev.slides.slice(0, idx + 1),
          copy,
          ...prev.slides.slice(idx + 1),
        ];
        setActiveSlideIndex(idx + 1);
        return { ...prev, slides: nextSlides };
      }, true);
    },
    [updateProject]
  );

  const handleDeleteSlide = useCallback(
    (idx: number) => {
      updateProject((prev) => {
        if (prev.slides.length <= 1) return prev;
        const nextSlides = prev.slides.filter((_, i) => i !== idx);
        setActiveSlideIndex((curr) => Math.min(curr, nextSlides.length - 1));
        return { ...prev, slides: nextSlides };
      }, true);
    },
    [updateProject]
  );

  const handleReorderSlide = useCallback(
    (fromIdx: number, toIdx: number) => {
      updateProject((prev) => {
        if (
          fromIdx === toIdx ||
          fromIdx < 0 ||
          toIdx < 0 ||
          fromIdx >= prev.slides.length ||
          toIdx >= prev.slides.length
        ) {
          return prev;
        }
        const nextSlides = [...prev.slides];
        const [moved] = nextSlides.splice(fromIdx, 1);
        nextSlides.splice(toIdx, 0, moved);
        setActiveSlideIndex(toIdx);
        return { ...prev, slides: nextSlides };
      }, true);
    },
    [updateProject]
  );

  const handleUpdateAllSlides = useCallback(
    (updater: (slides: QuestionSlide[]) => QuestionSlide[]) => {
      updateProject((prev) => ({ ...prev, slides: updater(prev.slides) }), true);
    },
    [updateProject]
  );

  const handleCycleChannelTheme = useCallback(() => {
    triggerHaptic('selection');
    updateProject((prev) => {
      const currentIdx = STUDIO_THEME_ORDER.indexOf(prev.template.presetId);
      const nextId =
        STUDIO_THEME_ORDER[(currentIdx + 1) % STUDIO_THEME_ORDER.length];
      const mode = prev.template.themeApplyMode || 'bgOnly';
      return {
        ...prev,
        template:
          mode === 'full'
            ? applyStudioThemePreset(prev.template, nextId)
            : applyThemeBackgroundOnly(prev.template, nextId),
      };
    }, true);
  }, [updateProject]);

  const handleToggleAspectRatio = useCallback(() => {
    triggerHaptic('light');
    updateProject(
      (prev) => {
        const cur = prev.template.aspectRatio;
        const next = cur === '9:16' ? '16:9' : cur === '16:9' ? '1:1' : '9:16';
        return {
          ...prev,
          template: {
            ...prev.template,
            aspectRatio: next,
          },
        };
      },
      true
    );
  }, [updateProject]);

  const allNavTabs: { id: StudioTab; label: string; simple?: boolean }[] = [
    { id: 'slides', label: 'المشاهد والأسئلة', simple: true },
    { id: 'ai', label: 'توليد ذكي', simple: true },
    ...(activeWorkspaceType !== 'reminder'
      ? [{ id: 'avatar' as const, label: 'تحركات الأفاتار' }]
      : []),
    { id: 'template', label: 'القالب والتصميم', simple: true },
    { id: 'audio', label: 'الأصوات والتوقيت' },
    { id: 'import', label: 'استيراد سريع' },
    { id: 'youtube', label: 'نشر يوتيوب', simple: true },
  ];
  const navTabs = studioUiMode === 'simple' ? allNavTabs.filter((t) => t.simple) : allNavTabs;

  if (showApkWebBridge) {
    return (
      <ApkWebLoginBridge
        onStayInWeb={() => {
          setShowApkWebBridge(false);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('apk_login');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  if (isLocked) {
    return (
      <Suspense fallback={<LockScreenFallback />}>
        <AppLockScreen onUnlock={() => setIsLocked(false)} />
      </Suspense>
    );
  }

  return (
    <div className="h-[100dvh] lg:h-screen flex flex-col bg-[var(--page)] text-[var(--ptxt)] overflow-hidden">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-3 lg:gap-8 px-3.5 lg:px-6 h-13 lg:h-16 border-b border-[var(--pline)] bg-[var(--panel)] shrink-0">
        {/* Zone 1: Sidebar Drawer Toggle (Mobile/Tablet) + Optional Back link + Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsWorkspaceDrawerOpen(true);
            }}
            aria-label="فتح قائمة المشاريع والأقسام"
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[var(--pline)] bg-[var(--surface)] hover:border-[#00B050]/70 text-[var(--ptxt)] transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
          {onBackToStudio && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onBackToStudio();
              }}
              aria-label={returnLabel || 'العودة إلى استوديو السلاسل'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--pline)] bg-[var(--surface)] hover:border-[#00B050]/70 text-[11px] sm:text-xs font-bold text-[var(--ptxt)] transition-colors cursor-pointer shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5 text-[#00B050]" />
              <span>{returnLabel || 'السلاسل'}</span>
            </button>
          )}
          <a
            href="#top"
            onClick={(e) => e.preventDefault()}
            className="font-display text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-[var(--ptxt)] whitespace-nowrap shrink-0"
          >
            استوديو كويز برو
          </a>
          <span className="hidden sm:inline text-xs font-bold text-[#00B050] dark:text-[#6ee7b7] truncate whitespace-nowrap">
            · {activeWorkspaceMeta.shortLabel}
          </span>
        </div>

        {/* Zone 2: Single-line navigation links (Desktop / Tablet) */}
        <nav className="hidden md:flex items-center gap-3 lg:gap-5 text-xs lg:text-sm font-semibold text-[var(--pmuted)]">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onMouseEnter={() => preloadStudioTab(tab.id)}
                onFocus={() => preloadStudioTab(tab.id)}
                onClick={() => navigateToTab(tab.id)}
                className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[var(--ptxt)] font-bold' : 'hover:text-[var(--ptxt)]'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#00B050] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onMouseEnter={() => void loadExportVideoModal()}
            onFocus={() => void loadExportVideoModal()}
            onClick={() => {
              triggerHaptic('medium');
              try {
                soundEngine.getContext();
              } catch {
                // ignore
              }
              setIsExportOpen(true);
            }}
            className="flex items-center gap-1.5 lg:gap-2 px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg bg-[#00B050] hover:bg-[#00c85b] text-white text-xs lg:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
            <span>تصدير الفيديو</span>
          </button>
        </div>
      </header>

      {/* Main Studio Workspace: Persistent Isolated Sidebar + Editor + Stage */}
      <main className="flex-1 flex flex-col lg:grid lg:grid-cols-[256px_420px_1fr] min-h-0 overflow-hidden">
        <WorkspaceSidebar
          activeWorkspaceType={activeWorkspaceType}
          activeSlideType={project.slides[activeSlideIndex]?.slideType}
          activeProjectId={project.id}
          projects={projectsList}
          mobileOpen={isWorkspaceDrawerOpen}
          onCloseMobile={() => setIsWorkspaceDrawerOpen(false)}
          onSelectWorkspace={(ws) => void handleSelectWorkspace(ws)}
          onCreateProjectInWorkspace={(ws) => void handleCreateProjectInWorkspace(ws)}
          onSelectGameChallenge={(st) => void handleSelectGameChallenge(st)}
          onCreateGameChallenge={(st) => void handleCreateGameChallenge(st)}
          onSelectProjectId={(id) => void handleSelectProjectById(id)}
          onDeleteProjectId={(id) => void handleDeleteProjectById(id)}
          onOpenAllProjectsModal={() => setIsProjectsOpen(true)}
          onOpenBatchExport={() => setIsBatchExportOpen(true)}
          onOpenCalendar={() => setIsCalendarOpen(true)}
          onOpenSeriesStudio={onOpenSeriesStudio}
        />

        {/* Active Editor Panel (Bottom scrollable half on Mobile, Center column on RTL Desktop) */}
        <aside
          className={`order-2 lg:order-1 ${
            mobileStageMode === 'expanded' ? 'hidden lg:flex' : 'flex flex-1 min-h-0'
          } flex-col bg-[var(--panel)] lg:border-l border-t lg:border-t-0 border-[var(--pline)] min-h-0`}
        >
          {/* Unboxed workspace metadata strip + Undo/Redo + Projects + Consolidated Tools Menu */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 lg:px-4 lg:py-2 border-b border-[var(--pline)] text-[11px] lg:text-xs text-[var(--pmuted)] shrink-0">
            <div className="flex items-center gap-1 sm:gap-1.5 truncate min-w-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setIsProjectsOpen(true);
                }}
                title="فتح مكتبة المشاريع والفصل"
                className="font-bold text-[var(--ptxt)] hover:text-[#00B050] truncate max-w-[115px] sm:max-w-[155px] cursor-pointer transition-colors"
              >
                {project.name}
              </button>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">
                {project.slides.length}{' '}
                {activeWorkspaceType === 'reminder'
                  ? 'دعاء'
                  : activeWorkspaceType === 'stickman' || activeWorkspaceType === 'narrative'
                    ? 'مشهد'
                    : 'أسئلة'}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="font-mono-nums hidden sm:inline">
                {canvasDims.width}×{canvasDims.height}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums shrink-0">{totalDuration.toFixed(1)} ث</span>
            </div>

            <div className="flex items-center flex-wrap gap-1 shrink-0">
              {/* Simple vs Pro Workspace Mode Pill */}
              <div
                className="flex items-center border border-[var(--pline)] rounded-lg bg-[var(--surface)] p-0.5 shrink-0"
                title="تبديل بين الوضع البسيط السريع والوضع المتقدم الكامل"
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setStudioUiMode('simple');
                    if (activeTab === 'avatar' || activeTab === 'audio' || activeTab === 'import') {
                      setActiveTab('slides');
                    }
                  }}
                  className={`h-6 px-2 rounded-md text-[10px] font-extrabold transition-colors cursor-pointer ${
                    studioUiMode === 'simple'
                      ? 'bg-[#00B050] text-white'
                      : 'text-[var(--pmuted)] hover:text-[var(--ptxt)]'
                  }`}
                >
                  بسيط
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setStudioUiMode('pro');
                  }}
                  className={`h-6 px-2 rounded-md text-[10px] font-extrabold transition-colors cursor-pointer ${
                    studioUiMode === 'pro'
                      ? 'bg-[var(--gold)] text-black'
                      : 'text-[var(--pmuted)] hover:text-[var(--ptxt)]'
                  }`}
                >
                  متقدم
                </button>
              </div>

              <div className="flex items-center border border-[var(--pline)] rounded-lg bg-[var(--surface)] overflow-hidden">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  title="تراجع (Ctrl+Z)"
                  className="h-7 px-1.5 text-[var(--ptxt)] disabled:opacity-30 hover:text-[#00B050] cursor-pointer disabled:cursor-default"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={!canRedo}
                  title="إعادة (Ctrl+Y)"
                  className="h-7 px-1.5 text-[var(--ptxt)] disabled:opacity-30 hover:text-[#00B050] border-r border-[var(--pline)] cursor-pointer disabled:cursor-default"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onMouseEnter={() => void loadQuestionBankVaultModal()}
                onFocus={() => void loadQuestionBankVaultModal()}
                onClick={() => {
                  triggerHaptic('medium');
                  setIsVaultOpen(true);
                }}
                title="مكتبة الذاكرة الكبرى للأسئلة والمجلدات"
                className="flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg bg-[#00B050]/12 border border-[#00B050]/45 hover:border-[#00B050] text-[11px] font-bold text-[#00B050] dark:text-[#6ee7b7] cursor-pointer whitespace-nowrap"
              >
                <Brain className="w-3.5 h-3.5 shrink-0" />
                <span>الذاكرة</span>
                {vaultTotalCount > 0 && (
                  <span className="px-1 sm:px-1.5 py-0.2 rounded-full bg-[#00B050] text-white text-[10px] font-extrabold leading-tight font-mono-nums">
                    {vaultTotalCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onMouseEnter={() => void loadAiPresenterStudioModal()}
                onFocus={() => void loadAiPresenterStudioModal()}
                onClick={() => {
                  triggerHaptic('medium');
                  setIsAiPresenterOpen(true);
                }}
                title="الراوي الذكي – AI Presenter (فيديو بشري حقيقي)"
                className={`flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  project.template.aiPresenter?.enabled
                    ? 'bg-[#00B050] border-[#00B050] text-white'
                    : aiPresenterConfigured
                      ? 'bg-[#00B050]/15 border-[#00B050]/55 text-[#00B050] dark:text-[#6ee7b7] hover:border-[#00B050]'
                      : 'bg-[var(--surface)] border-[var(--pline)] text-[var(--ptxt)] hover:border-[var(--gold)]'
                }`}
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                <span>الراوي AI</span>
                {(aiPresenterConfigured || project.template.aiPresenter?.enabled) && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      project.template.aiPresenter?.enabled ? 'bg-white' : 'bg-[#00B050]'
                    }`}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleCreateBlankProject()}
                title="بدء مشروع جديد مستقل دون التأثير على المشروع الحالي"
                className="flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg bg-[#00B050] hover:bg-[#00c85b] text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>جديد</span>
              </button>

              <button
                type="button"
                onMouseEnter={() => void loadBrandKitSwitcherModal()}
                onFocus={() => void loadBrandKitSwitcherModal()}
                onClick={() => {
                  triggerHaptic('light');
                  setIsBrandKitModalOpen(true);
                }}
                title="هويات القنوات السريعة (ألوان + صوت + توقيت بضغطة)"
                className="flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg bg-[var(--surface)] border border-[var(--pline)] hover:border-[var(--gold)] text-[11px] font-bold text-[var(--gold)] cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">الهوية</span>
              </button>

              <button
                type="button"
                onMouseEnter={() => void loadContentCalendarModal()}
                onFocus={() => void loadContentCalendarModal()}
                onClick={() => {
                  triggerHaptic('light');
                  setIsCalendarOpen(true);
                }}
                title="تقويم النشر وجدولة الحلقات"
                className="flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg bg-[var(--surface)] border border-[var(--pline)] hover:border-[#00B050] text-[11px] font-bold text-[var(--ptxt)] hover:text-[#00B050] cursor-pointer whitespace-nowrap"
              >
                <Calendar className="w-3.5 h-3.5 shrink-0 text-[#00B050]" />
                <span className="hidden md:inline">التقويم</span>
              </button>

              <button
                type="button"
                onMouseEnter={() => void loadProjectsModal()}
                onFocus={() => void loadProjectsModal()}
                onClick={() => {
                  triggerHaptic('light');
                  setIsProjectsOpen(true);
                }}
                title="مكتبة المشاريع المحفوظة والحفظ السحابي"
                className="flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg bg-[var(--surface)] border border-[var(--pline)] hover:border-[#00B050] text-[11px] font-bold text-[#00B050] dark:text-[#6ee7b7] cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">المشاريع</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (cloudUser) {
                    triggerHaptic('light');
                    setIsProjectsOpen(true);
                  } else {
                    void handleCloudSignIn();
                  }
                }}
                title={
                  cloudUser
                    ? `متصل بالحفظ السحابي: ${cloudUser.email || ''}`
                    : 'ربط الإيميل (Firebase) لحفظ كل المشاريع والأسئلة'
                }
                className={`flex items-center gap-1 h-7 px-1.5 sm:px-2 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  cloudUser
                    ? 'bg-[#00B050]/12 border-[#00B050]/45 text-[#00B050] dark:text-[#6ee7b7]'
                    : 'bg-[var(--surface)] border-[var(--pline)] text-[var(--gold)] hover:border-[var(--gold)]'
                }`}
              >
                <Cloud className={`w-3.5 h-3.5 shrink-0 ${isCloudSyncing ? 'animate-pulse' : ''}`} />
                <span className="hidden md:inline max-w-[84px] truncate">
                  {cloudUser ? cloudUser.email?.split('@')[0] || 'سحابي' : 'ربط الإيميل'}
                </span>
              </button>

              <div className="relative" ref={toolsMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setIsToolsMenuOpen((v) => !v);
                  }}
                  title="الأدوات والمظهر والقفل"
                  className={`flex items-center gap-1 h-7 px-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isToolsMenuOpen
                      ? 'bg-[#00B050]/15 border-[#00B050] text-[#00B050] dark:text-[#6ee7b7]'
                      : 'bg-[var(--surface)] border-[var(--pline)] text-[var(--ptxt)] hover:border-[var(--gold)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>الأدوات</span>
                </button>

                {isToolsMenuOpen && (
                  <div className="absolute left-0 top-9 z-40 w-56 p-1.5 rounded-xl bg-[var(--panel)] border border-[var(--pline)] shadow-xl flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsAiPresenterOpen(true);
                      }}
                      className="flex items-center justify-between gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className="flex items-center gap-2">
                        <Video className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                        <span>الراوي الذكي – AI Presenter</span>
                      </span>
                      {project.template.aiPresenter?.enabled && (
                        <span className="w-2 h-2 rounded-full bg-[#00B050]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsThumbStudioOpen(true);
                      }}
                      className="flex items-center justify-between gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className="flex items-center gap-2">
                        <ImageIcon className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
                        <span>استوديو الغلاف (Thumbnail)</span>
                      </span>
                      {customThumbnailPreviewUrl && (
                        <span className="w-2 h-2 rounded-full bg-[#00B050]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsBrandKitModalOpen(true);
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Crown className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
                      <span>هويات القنوات السريعة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsCalendarOpen(true);
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                      <span>تقويم النشر وجدولة الحلقات</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsTranslateVideoOpen(true);
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                      <span>استنساخ الفيديو بلغة عالمية</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        void handleLaunchInteractiveChallengeFromTools();
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Gamepad2 className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                      <span>معاينة التحدي التفاعلي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        setIsBatchExportOpen(true);
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-bold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                      <span>تصدير وجدولة عدة مشاريع</span>
                    </button>
                    <PWAInstallButton
                      variant="menuItem"
                      onAction={() => setIsToolsMenuOpen(false)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setIsToolsMenuOpen(false);
                        setIsLockModalOpen(true);
                      }}
                      className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-semibold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                      <span>قفل الخصوصية</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !hapticsEnabled;
                        setHapticsEnabled(next);
                        setHapticsEnabledState(next);
                        if (next) triggerHaptic('selection');
                      }}
                      className="flex items-center justify-between gap-2 w-full px-3 py-2 rounded-lg text-xs font-semibold text-[var(--ptxt)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className="flex items-center gap-2">
                        <Smartphone className="w-3.5 h-3.5 text-[#00B050] shrink-0" />
                        <span>اهتزاز لمسي للأزرار</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          hapticsEnabled
                            ? 'bg-[#00B050]/20 text-[#00B050] dark:text-[#6ee7b7]'
                            : 'bg-[var(--surface)] text-[var(--pmuted)]'
                        }`}
                      >
                        {hapticsEnabled ? 'مفعّل' : 'مغلق'}
                      </span>
                    </button>

                    <div className="mt-1 pt-1.5 border-t border-[var(--pline)] px-2 pb-1">
                      <span className="block text-[10px] font-bold text-[var(--pmuted)] mb-1.5">
                        ثيم واجهة الاستوديو:
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {STUDIO_UI_THEMES.map((t) => {
                          const active = studioUiTheme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setStudioUiTheme(t.id);
                                setIsToolsMenuOpen(false);
                              }}
                              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#00B050]/16 border-[#00B050] text-[#00B050] dark:text-[#6ee7b7]'
                                  : 'bg-[var(--surface)] border-[var(--pline)] text-[var(--ptxt)] hover:border-[var(--gold)]'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                                style={{ backgroundColor: t.dot }}
                              />
                              <span className="truncate">{t.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div key={project.id} className="flex-1 overflow-y-auto p-3.5 lg:p-5 overscroll-contain">
            {aiNotice && (
              <div className="mb-4 flex items-start justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300 leading-relaxed">
                <span>{aiNotice}</span>
                <button
                  type="button"
                  onClick={() => setAiNotice(null)}
                  className="text-amber-300 hover:text-white font-bold px-1 cursor-pointer shrink-0"
                  aria-label="إغلاق التنبيه"
                >
                  ×
                </button>
              </div>
            )}

            <Suspense
              fallback={
                <PanelLoadingFallback
                  label={
                    activeTab === 'slides'
                      ? 'جارٍ تحميل محرر الأسئلة...'
                      : activeTab === 'ai'
                        ? 'جارٍ تحميل مولد الذكاء...'
                        : activeTab === 'avatar'
                          ? 'جارٍ تحميل تحركات الأفاتار...'
                          : activeTab === 'template'
                            ? 'جارٍ تحميل القالب والتصميم...'
                            : activeTab === 'audio'
                              ? 'جارٍ تحميل الأصوات والتوقيت...'
                              : activeTab === 'import'
                                ? 'جارٍ تحميل الاستيراد السريع...'
                                : 'جارٍ تحميل لوحة نشر يوتيوب...'
                  }
                />
              }
            >
              {activeTab === 'slides' && (
                <SlidesEditorPanel
                  slides={project.slides}
                  activeIndex={activeSlideIndex}
                  workspaceType={activeWorkspaceType}
                  aiVoiceName={project.preferredAiVoice ?? 'Kore'}
                  onAiVoiceChange={(voice) =>
                    updateProject((prev) => ({ ...prev, preferredAiVoice: voice }), true)
                  }
                  template={project.template}
                  onUpdateTemplate={(nextTemplate) =>
                    updateProject((prev) => ({ ...prev, template: nextTemplate }), true)
                  }
                  onSelectSlide={setActiveSlideIndex}
                  onUpdateSlide={handleUpdateSlide}
                  onAddSlide={handleAddSlide}
                  onDuplicateSlide={handleDuplicateSlide}
                  onDeleteSlide={handleDeleteSlide}
                  onReorderSlide={handleReorderSlide}
                  onUpdateAllSlides={handleUpdateAllSlides}
                  onSplitSlideToProject={(idx) => void handleSplitSlideToProject(idx)}
                  hasAiPresenter={Boolean(project.template.aiPresenter?.enabled)}
                  onOpenAiPresenterStudio={() => setIsAiPresenterOpen(true)}
                  onSavedToVault={() => setVaultRefreshTrigger((n) => n + 1)}
                />
              )}

              {activeTab === 'ai' && (
                <AiGeneratorPanel
                  workspaceType={activeWorkspaceType}
                  activeSlideType={project.slides[activeSlideIndex]?.slideType}
                  voiceName={project.preferredAiVoice ?? 'Kore'}
                  existingQuestions={project.slides.map((s) => s.question)}
                  vaultRefreshTrigger={vaultRefreshTrigger}
                  aiPresenterConfigured={aiPresenterConfigured}
                  hasAiPresenter={Boolean(project.template.aiPresenter?.enabled)}
                  hasExistingSlides={project.slides.length > 0}
                  currentTemplate={project.template}
                  onOpenAiPresenterStudio={() => setIsAiPresenterOpen(true)}
                  onOpenLargeVault={() => setIsVaultOpen(true)}
                  onVoiceChange={(voice) =>
                    updateProject((prev) => ({ ...prev, preferredAiVoice: voice }), true)
                  }
                  onApplyHookOnly={(hookPatch) => {
                    updateProject(
                      (prev) => ({
                        ...prev,
                        template: {
                          ...prev.template,
                          ...hookPatch,
                        },
                      }),
                      true
                    );
                    setActiveSlideIndex(0);
                    setActiveTab('slides');
                  }}
                  onInsertSlides={(
                    newSlides,
                    mode,
                    enableAutoSync,
                    warningMessage,
                    themePreset,
                    hookTemplatePatch
                  ) => {
                    const targetIdx = mode === 'replace' ? 0 : project.slides.length;
                    updateProject((prev) => {
                      const updatedSlides =
                        mode === 'replace' ? newSlides : [...prev.slides, ...newSlides];
                      const themedTemplate =
                        themePreset === true || themePreset === 'math'
                          ? applyChannelThemePreset(prev.template, 'channelMath')
                          : themePreset === 'islamic'
                            ? applyStudioThemePreset(prev.template, 'islamicAndalusian')
                            : typeof themePreset === 'string'
                              ? applyStudioThemePreset(prev.template, themePreset)
                              : prev.template;
                      const nextTemplate = hookTemplatePatch
                        ? { ...themedTemplate, ...hookTemplatePatch }
                        : themedTemplate;
                      return {
                        ...prev,
                        slides: updatedSlides,
                        template: nextTemplate,
                        timing: enableAutoSync
                          ? { ...prev.timing, autoSyncWithAudio: true }
                          : prev.timing,
                      };
                    }, true);
                    setAiNotice(warningMessage ?? null);
                    setActiveSlideIndex(targetIdx);
                    setActiveTab('slides');
                  }}
                />
              )}

              {activeTab === 'avatar' && (
                <AvatarMotionPanel
                  template={project.template}
                  onChange={(nextTemplate, immediate = true) =>
                    updateProject((prev) => ({ ...prev, template: nextTemplate }), immediate)
                  }
                />
              )}

              {activeTab === 'template' && (
                <TemplateDesignPanel
                  template={project.template}
                  timing={project.timing}
                  audio={project.audio}
                  slides={project.slides}
                  activeProjectId={project.id}
                  workspaceType={activeWorkspaceType}
                  aiVoiceName={project.preferredAiVoice ?? 'Kore'}
                  uiMode={studioUiMode}
                  canUndo={canUndo}
                  canRedo={canRedo}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onChange={(nextTemplate, immediate = true) =>
                    updateProject((prev) => ({ ...prev, template: nextTemplate }), immediate)
                  }
                  onTimingChange={(nextTiming) =>
                    updateProject((prev) => ({ ...prev, timing: nextTiming }), true)
                  }
                  onAudioChange={(nextAudio) =>
                    updateProject((prev) => ({ ...prev, audio: nextAudio }), true)
                  }
                  onOpenAiPresenterStudio={() => setIsAiPresenterOpen(true)}
                  onStartRecurringEpisode={(preset) => {
                    const freshSlide: QuestionSlide = {
                      id: `slide-${Date.now()}`,
                      badgeText: 'السؤال 1',
                      question: 'اكتب سؤال الحلقة الجديدة هنا',
                      options: ['الإجابة الصحيحة', 'خيار 2', 'خيار 3', 'خيار 4'],
                      correctIndex: 0,
                      explanationText: '',
                    };
                    updateProject((prev) => {
                      const hasBg = Boolean(preset.template.customBgDataUrl);
                      const hasLogo = Boolean(preset.template.brandLogoDataUrl);
                      return {
                        ...prev,
                        slides: [freshSlide],
                        template: {
                          ...DEFAULT_TEMPLATE,
                          ...preset.template,
                          customBgDataUrl: hasBg ? preset.template.customBgDataUrl : prev.template.customBgDataUrl,
                          customBgName: hasBg ? preset.template.customBgName : prev.template.customBgName,
                          brandLogoDataUrl: hasLogo ? preset.template.brandLogoDataUrl : prev.template.brandLogoDataUrl,
                          brandLogoName: hasLogo ? preset.template.brandLogoName : prev.template.brandLogoName,
                        },
                        timing: preset.timing ? { ...preset.timing } : prev.timing,
                        audio: preset.audio ? { ...preset.audio } : prev.audio,
                      };
                    }, true);
                    setActiveSlideIndex(0);
                    setActiveTab('slides');
                    setAiNotice(`تم فتح حلقة جديدة من القالب «${preset.name}» مع الحفاظ على كامل الهوية والمقدمة والنهاية ✓`);
                  }}
                />
              )}

              {activeTab === 'audio' && (
                <AudioTimingPanel
                  audio={project.audio}
                  timing={project.timing}
                  template={project.template}
                  workspaceType={activeWorkspaceType}
                  onAudioChange={(nextAudio) =>
                    updateProject((prev) => ({ ...prev, audio: nextAudio }), true)
                  }
                  onTimingChange={(nextTiming) =>
                    updateProject((prev) => ({ ...prev, timing: nextTiming }))
                  }
                  onTemplateChange={(nextTemplate, immediate = true) =>
                    updateProject((prev) => ({ ...prev, template: nextTemplate }), immediate)
                  }
                />
              )}

              {activeTab === 'import' && (
                <BulkImportPanel
                  project={project}
                  workspaceType={activeWorkspaceType}
                  onReplaceSlides={(newSlides) => {
                    updateProject((prev) => ({ ...prev, slides: newSlides }), true);
                    setActiveSlideIndex(0);
                  }}
                  onAppendSlides={(moreSlides) => {
                    updateProject(
                      (prev) => ({
                        ...prev,
                        slides: [...prev.slides, ...moreSlides],
                      }),
                      true
                    );
                  }}
                  onImportFullProject={(loaded) => {
                    void switchToProject(loaded, {
                      goToSlidesTab: true,
                      markMutated: true,
                      notice: `تم استيراد وفتح المشروع «${loaded.name}» بنجاح ✓`,
                    });
                  }}
                  onSavedToVault={() => setVaultRefreshTrigger((n) => n + 1)}
                  onOpenVault={() => setIsVaultOpen(true)}
                />
              )}

              {activeTab === 'youtube' && (
                <YouTubePublishPanel
                  project={project}
                  publishKit={publishKit}
                  tagsInput={tagsInput}
                  onUpdatePublishKit={handleUpdatePublishKit}
                  onUpdateTagsInput={handleUpdateTagsInput}
                  onResetDefaultKit={handleResetDefaultKit}
                  ytConnected={ytConnected}
                  ytChannel={ytChannel}
                  ytEmail={ytEmail}
                  ytPlaylists={ytPlaylists}
                  selectedPlaylistId={selectedPlaylistId}
                  onSelectPlaylistId={setSelectedPlaylistId}
                  ytPrivacy={ytPrivacy}
                  onChangePrivacy={setYtPrivacy}
                  ytUseSchedule={ytUseSchedule}
                  onChangeUseSchedule={setYtUseSchedule}
                  ytScheduleLocal={ytScheduleLocal}
                  onChangeScheduleLocal={setYtScheduleLocal}
                  ytAutoPostComment={ytAutoPostComment}
                  onChangeAutoPostComment={setYtAutoPostComment}
                  isConnectingYt={isConnectingYt}
                  ytAuthError={ytAuthError}
                  onConnectYouTube={() => void handleConnectYouTube()}
                  onDisconnectYouTube={() => void handleDisconnectYouTube()}
                  onOpenExport={() => {
                    try {
                      soundEngine.getContext();
                    } catch {
                      // ignore
                    }
                    setIsExportOpen(true);
                  }}
                  customThumbnailPreviewUrl={customThumbnailPreviewUrl}
                  onOpenThumbnailStudio={() => setIsThumbStudioOpen(true)}
                  onOpenCalendar={() => setIsCalendarOpen(true)}
                  onPreviewInteractiveChallenge={handleOpenInteractiveChallengeUrl}
                />
              )}
            </Suspense>
          </div>
        </aside>

        {/* Live Stage (Docked Top on Mobile, Left Column on RTL Desktop) */}
        <section
          className={`order-1 lg:order-2 flex flex-col items-center justify-center bg-[var(--page)] overflow-hidden ${
            mobileStageMode === 'expanded'
              ? 'flex-1 min-h-0'
              : mobileStageMode === 'collapsed'
              ? 'shrink-0 lg:flex-1 lg:min-h-0'
              : 'h-[215px] sm:h-[260px] shrink-0 lg:h-auto lg:flex-1 lg:min-h-0'
          }`}
        >
          <Suspense fallback={<StageLoadingFallback />}>
            <ShortsPreviewStage
              key={project.id}
              slides={project.slides}
              activeSlideIndex={activeSlideIndex}
              template={project.template}
              timing={project.timing}
              audio={project.audio}
              isExporting={isExportOpen}
              mobileStageMode={mobileStageMode}
              onChangeMobileStageMode={setMobileStageMode}
              onToggleSafeGuides={() => {
                triggerHaptic('light');
                updateProject(
                  (prev) => ({
                    ...prev,
                    template: {
                      ...prev.template,
                      showSafeGuides: !prev.template.showSafeGuides,
                    },
                  }),
                  true
                );
              }}
              onToggleAspectRatio={handleToggleAspectRatio}
              onCycleChannelTheme={handleCycleChannelTheme}
              onActiveSlideChange={setActiveSlideIndex}
              onUpdateTemplate={(nextTemplate) =>
                updateProject((prev) => ({ ...prev, template: nextTemplate }))
              }
            />
          </Suspense>
        </section>
      </main>

      {/* Native Phone Bottom Navigation Bar (< md / mobile) */}
      <nav
        aria-label="أقسام الاستوديو"
        className={`md:hidden grid ${
          studioUiMode === 'simple'
            ? 'grid-cols-4'
            : activeWorkspaceType === 'reminder'
              ? 'grid-cols-6'
              : 'grid-cols-7'
        } border-t border-[var(--pline)] bg-[var(--panel)] shrink-0 pb-[env(safe-area-inset-bottom)]`}
      >
        {[
          { id: 'slides', label: 'المشاهد', icon: Layers, simple: true },
          { id: 'ai', label: 'ذكاء', icon: Sparkles, simple: true },
          ...(activeWorkspaceType !== 'reminder'
            ? [{ id: 'avatar', label: 'الأفاتار', icon: Bot }]
            : []),
          { id: 'template', label: 'القالب', icon: Palette, simple: true },
          { id: 'audio', label: 'الأصوات', icon: Music },
          { id: 'import', label: 'استيراد', icon: Film },
          { id: 'youtube', label: 'يوتيوب', icon: Youtube, simple: true },
        ]
          .filter((t) => studioUiMode === 'pro' || t.simple)
          .map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id && mobileStageMode !== 'expanded';
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                navigateToTab(t.id as StudioTab);
                if (mobileStageMode === 'expanded') {
                  setMobileStageMode('compact');
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'text-[#00B050] dark:text-[#6ee7b7]'
                  : 'text-[var(--pmuted)] hover:text-[var(--ptxt)]'
              }`}
            >
              {active && (
                <span className="absolute top-0 inset-x-2 h-0.5 rounded-b-full bg-[#00B050]" />
              )}
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Video Export Modal */}
      {isExportOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <ExportVideoModal
            isOpen={isExportOpen}
            project={project}
            onClose={() => setIsExportOpen(false)}
            publishKit={publishKit}
            tagsInput={tagsInput}
            onUpdatePublishKit={handleUpdatePublishKit}
            onUpdateTagsInput={handleUpdateTagsInput}
            ytConnected={ytConnected}
            ytChannel={ytChannel}
            ytEmail={ytEmail}
            ytPlaylists={ytPlaylists}
            selectedPlaylistId={selectedPlaylistId}
            onSelectPlaylistId={setSelectedPlaylistId}
            ytPrivacy={ytPrivacy}
            onChangePrivacy={setYtPrivacy}
            ytUseSchedule={ytUseSchedule}
            onChangeUseSchedule={setYtUseSchedule}
            ytScheduleLocal={ytScheduleLocal}
            onChangeScheduleLocal={setYtScheduleLocal}
            ytAutoPostComment={ytAutoPostComment}
            onChangeAutoPostComment={setYtAutoPostComment}
            isConnectingYt={isConnectingYt}
            ytAuthError={ytAuthError}
            onConnectYouTube={handleConnectYouTube}
            onDisconnectYouTube={handleDisconnectYouTube}
            customThumbnailBlob={customThumbnailBlob}
            customThumbnailPreviewUrl={customThumbnailPreviewUrl}
            onOpenThumbnailStudio={() => setIsThumbStudioOpen(true)}
            onApplyQuickFixProject={(fixed) => updateProject(() => fixed, true)}
          />
        </Suspense>
      )}

      {/* YouTube Custom Thumbnail Studio Modal */}
      {isThumbStudioOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <ThumbnailStudioModal
            isOpen={isThumbStudioOpen}
            project={project}
            activeSlideIndex={activeSlideIndex}
            hasAttachedThumbnail={Boolean(customThumbnailBlob)}
            onClose={() => setIsThumbStudioOpen(false)}
            onAttachForYouTube={(blob, previewUrl) => {
              setCustomThumbnailBlob(blob);
              setCustomThumbnailPreviewUrl(previewUrl);
            }}
            onClearAttachedThumbnail={() => {
              setCustomThumbnailBlob(null);
              setCustomThumbnailPreviewUrl(null);
            }}
          />
        </Suspense>
      )}

      {/* Large Collapsible Question Bank & Nested Folders Vault */}
      {isVaultOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <QuestionBankVaultModal
            isOpen={isVaultOpen}
            workspaceType={activeWorkspaceType}
            onClose={() => {
              setIsVaultOpen(false);
              setVaultRefreshTrigger((n) => n + 1);
            }}
            voiceName={project.preferredAiVoice ?? 'Kore'}
            onVoiceChange={(voice) =>
              updateProject((prev) => ({ ...prev, preferredAiVoice: voice }), true)
            }
            activeTemplate={project.template}
            ytConnected={ytConnected}
            currentProjectSlides={project.slides}
            onInsertSlides={(
              newSlides,
              mode,
              enableAutoSync,
              warningMessage,
              themePreset,
              aspectRatioOverride
            ) => {
              const targetIdx = mode === 'replace' ? 0 : project.slides.length;
              updateProject((prev) => {
                const updatedSlides =
                  mode === 'replace' ? newSlides : [...prev.slides, ...newSlides];
                let nextTemplate =
                  themePreset === true || themePreset === 'math'
                    ? applyChannelThemePreset(prev.template, 'channelMath')
                    : themePreset === 'islamic'
                      ? applyStudioThemePreset(prev.template, 'islamicAndalusian')
                      : prev.template;
                if (aspectRatioOverride && nextTemplate.aspectRatio !== aspectRatioOverride) {
                  nextTemplate = {
                    ...nextTemplate,
                    aspectRatio: aspectRatioOverride,
                  };
                }
                return {
                  ...prev,
                  slides: updatedSlides,
                  template: nextTemplate,
                  timing: enableAutoSync
                    ? { ...prev.timing, autoSyncWithAudio: true }
                    : prev.timing,
                };
              }, true);
              setAiNotice(warningMessage ?? null);
              setActiveSlideIndex(targetIdx);
              setActiveTab('slides');
            }}
          />
        </Suspense>
      )}

      {/* Multi-Project Library Modal */}
      {isProjectsOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <ProjectsModal
            isOpen={isProjectsOpen}
            currentProject={project}
            activeWorkspaceType={activeWorkspaceType}
            onClose={() => {
              setIsProjectsOpen(false);
              void refreshProjectsList();
            }}
            onBeforeSwitchProject={flushSaveCurrentProject}
            onSelectProject={(loaded) => {
              void switchToProject(loaded, {
                goToSlidesTab: true,
                markMutated: true,
              });
            }}
            onRenameCurrent={(name) =>
              updateProject((prev) => ({ ...prev, name }), true)
            }
            onSplitAllSlidesToProjects={handleSplitAllSlidesToProjects}
            cloudUser={cloudUser}
            isCloudSyncing={isCloudSyncing}
            cloudSyncMeta={cloudSyncMeta}
            cloudError={cloudSyncError}
            onCloudSignIn={() => void handleCloudSignIn()}
            onCloudSignOut={() => void handleCloudSignOut()}
            onCloudSyncNow={() => void runCloudWorkspaceSync(true)}
            onOpenBatchExport={() => setIsBatchExportOpen(true)}
            onOpenCompilationBuilder={() => setIsCompilationOpen(true)}
          />
        </Suspense>
      )}

      {/* Multi-Project Batch Export & Staggered YouTube Scheduler */}
      {isBatchExportOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <BatchProjectsExportModal
            isOpen={isBatchExportOpen}
            onClose={() => setIsBatchExportOpen(false)}
            activeWorkspaceType={activeWorkspaceType}
            currentProject={project}
            ytConnected={ytConnected}
            ytChannel={ytChannel}
            ytPrivacy={ytPrivacy}
            onConnectYouTube={handleConnectYouTube}
            onCompleted={(msg) => setAiNotice(msg)}
          />
        </Suspense>
      )}

      {/* Compilation 16:9 & Series Splitter Factory Modal */}
      {isCompilationOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <CompilationBuilderModal
            isOpen={isCompilationOpen}
            currentProject={project}
            onClose={() => {
              setIsCompilationOpen(false);
              void refreshProjectsList();
            }}
            onBeforeSwitchProject={flushSaveCurrentProject}
            onSelectProject={(loaded) => {
              void switchToProject(loaded, {
                goToSlidesTab: true,
                markMutated: true,
              });
            }}
          />
        </Suspense>
      )}

      {/* Personal Passcode Lock Management Modal */}
      {isLockModalOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <ManageLockModal
            isOpen={isLockModalOpen}
            onClose={() => setIsLockModalOpen(false)}
            onLockNow={() => setIsLocked(true)}
          />
        </Suspense>
      )}

      {/* Realistic Human AI Presenter Studio Modal */}
      {isAiPresenterOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <AiPresenterStudioModal
            isOpen={isAiPresenterOpen}
            onClose={() => setIsAiPresenterOpen(false)}
            template={project.template}
            slides={project.slides}
            activeSlideIndex={activeSlideIndex}
            onConnectionChecked={(configured) => setAiPresenterConfigured(configured)}
            onUpdateTemplate={(next, immediate = true) =>
              updateProject((prev) => ({ ...prev, template: next }), immediate)
            }
          />
        </Suspense>
      )}

      {/* Quick Channel Brand Kit Switcher Modal */}
      {isBrandKitModalOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <BrandKitSwitcherModal
            isOpen={isBrandKitModalOpen}
            onClose={() => setIsBrandKitModalOpen(false)}
            project={project}
            workspaceType={activeWorkspaceType}
            onApplyProject={(updated, notice) => {
              updateProject(() => updated, true);
              setAiNotice(notice);
            }}
          />
        </Suspense>
      )}

      {/* Monthly Publishing Content Calendar Modal */}
      {isCalendarOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <ContentCalendarModal
            isOpen={isCalendarOpen}
            onClose={() => setIsCalendarOpen(false)}
            activeProjectId={project.id}
            onOpenProject={(id) => void handleSelectProjectById(id)}
          />
        </Suspense>
      )}

      {/* Multi-Language Global Video Cloner Modal */}
      {isTranslateVideoOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <TranslateVideoModal
            isOpen={isTranslateVideoOpen}
            onClose={() => setIsTranslateVideoOpen(false)}
            project={project}
            onClonedProject={(cloned, notice) => {
              void switchToProject(cloned, {
                goToSlidesTab: true,
                markMutated: true,
                notice,
              });
            }}
          />
        </Suspense>
      )}

      <OfflineIndicator />
    </div>
  );
}
