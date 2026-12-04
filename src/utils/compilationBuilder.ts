import { deepCloneProject } from '../storage/projectStore';
import {
  DEFAULT_AUDIO,
  DEFAULT_TEMPLATE,
  QuestionSlide,
  QuizProject,
  VideoAspectRatio,
  cloneAudioSettings,
  computeProjectTimeline,
  createUniqueId,
  getActiveExportSlides,
  getTotalDuration,
  isNarrativeSlideType,
} from '../types/quiz';

export interface LiveIqStats {
  iq: number;
  rankLabel: string;
  rankColor: string;
  topPercentText: string;
}

export function computeLiveIqHudStats(
  slideIndex: number,
  totalSlides: number,
  startIq = 90
): LiveIqStats {
  const safeStart = Math.max(70, Math.min(130, Math.round(startIq || 90)));
  const safeTotal = Math.max(1, totalSlides);
  const clampedIdx = Math.max(0, Math.min(safeTotal - 1, slideIndex));
  const progress = safeTotal === 1 ? 1 : clampedIdx / (safeTotal - 1);
  const maxGain = Math.min(64, Math.max(36, safeTotal * 8));
  const iq = Math.round(safeStart + progress * maxGain);

  if (progress >= 0.84) {
    return {
      iq,
      rankLabel: 'عبقري 1% 🧠',
      rankColor: '#FACC15',
      topPercentText: 'أعلى 1% ذكاءً',
    };
  }
  if (progress >= 0.52) {
    return {
      iq,
      rankLabel: 'محترف 🎯',
      rankColor: '#38BDF8',
      topPercentText: 'أعلى 10%',
    };
  }
  if (progress >= 0.24) {
    return {
      iq,
      rankLabel: 'ذكي ⚡',
      rankColor: '#00B050',
      topPercentText: 'أعلى 35%',
    };
  }
  return {
    iq,
    rankLabel: 'إحماء 🌱',
    rankColor: '#A7F3D0',
    topPercentText: 'مستوى البداية',
  };
}

export function formatYouTubeTimestamp(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface CompilationBuildOptions {
  title?: string;
  aspectRatio?: VideoAspectRatio;
  includeRoundDividers?: boolean;
  enableIqLadder?: boolean;
}

export interface CompilationBuildResult {
  project: QuizProject;
  chaptersText: string;
  totalDurationSec: number;
  roundCount: number;
}

export function buildCompilationProject(
  sourceProjects: QuizProject[],
  options?: CompilationBuildOptions
): CompilationBuildResult {
  if (!sourceProjects || sourceProjects.length === 0) {
    throw new Error('يرجى اختيار مشروع واحد على الأقل للتجميع.');
  }

  const baseSource = deepCloneProject(sourceProjects[0], {
    newId: createUniqueId('comp'),
    newName: (options?.title || '').trim() || `تحدي العباقرة المجمع (${sourceProjects.length} جولات)`,
    freshSlideIds: true,
  });

  const targetRatio: VideoAspectRatio = options?.aspectRatio || '16:9';
  const includeDividers = options?.includeRoundDividers ?? true;
  const combinedSlides: QuestionSlide[] = [];
  const chapterSlideStarts: Array<{ slideIdx: number; title: string }> = [];

  sourceProjects.forEach((proj, pIdx) => {
    const cleanTitle = (proj.name || `الجولة ${pIdx + 1}`).trim();
    if (includeDividers) {
      chapterSlideStarts.push({
        slideIdx: combinedSlides.length,
        title: `الجولة ${pIdx + 1}: ${cleanTitle}`,
      });
      combinedSlides.push({
        id: createUniqueId(`comp-div-${pIdx + 1}`),
        slideType: 'quoteCard',
        badgeText: `الجولة ${pIdx + 1} من ${sourceProjects.length}`,
        question: cleanTitle,
        options: [
          `استعد لـ ${proj.slides.length} تحديات متتالية 🎯`,
          'اكتب عدد إجاباتك الصحيحة في التعليقات',
          '',
          '',
        ],
        correctIndex: 0,
        explanationText: `المستوى يتصاعد من السهل إلى المستحيل`,
        sceneDurationSec: 2.6,
      });
    } else {
      chapterSlideStarts.push({
        slideIdx: combinedSlides.length,
        title: cleanTitle,
      });
    }

    proj.slides.forEach((sl, sIdx) => {
      const clonedSlide: QuestionSlide = {
        ...sl,
        id: createUniqueId(`comp-s-${pIdx + 1}-${sIdx + 1}`),
        badgeText:
          (sl.badgeText || '').trim() || `الجولة ${pIdx + 1} · سؤال ${sIdx + 1}`,
        options: [...sl.options] as [string, string, string, string],
      };
      combinedSlides.push(clonedSlide);
    });
  });

  const template = {
    ...DEFAULT_TEMPLATE,
    ...baseSource.template,
    aspectRatio: targetRatio,
    showProgressCounter: true,
    showIntroHook: true,
    introHookText: (options?.title || '').trim() || 'ماراثون الذكاء: هل تستطيع الصمود حتى النهاية؟ 🏆',
    introHookDuration: 1.8,
    endCardText: 'بطل التحدي! كم نقطة جمعت من الماراثون؟ 🏆',
    showEndSubscribeCta: true,
    splitScreenEnabled: targetRatio === '16:9' ? false : baseSource.template.splitScreenEnabled,
    ...(options?.enableIqLadder
      ? { showIqMeter: true, iqStartValue: baseSource.template.iqStartValue || 90 }
      : {}),
  };

  const audio = cloneAudioSettings(baseSource.audio || DEFAULT_AUDIO);
  const compiledProject: QuizProject = {
    ...baseSource,
    id: createUniqueId('comp'),
    name: (options?.title || '').trim() || `ماراثون ${sourceProjects.length} جولات (${targetRatio})`,
    workspaceType: targetRatio === '16:9' ? 'quiz4' : baseSource.workspaceType,
    template,
    slides: combinedSlides,
    audio,
    updatedAt: Date.now(),
  };

  const schedules = computeProjectTimeline(
    compiledProject.slides,
    compiledProject.timing,
    compiledProject.audio,
    compiledProject.template
  );

  const chapterLines = chapterSlideStarts.map((entry, idx) => {
    const sched = schedules[entry.slideIdx];
    const startSec = idx === 0 ? 0 : sched ? sched.startTime : 0;
    return `${formatYouTubeTimestamp(startSec)} ${entry.title}`;
  });

  const totalDurationSec = getTotalDuration(
    compiledProject.slides,
    compiledProject.timing,
    compiledProject.audio,
    compiledProject.template
  );

  return {
    project: compiledProject,
    chaptersText: chapterLines.join('\n'),
    totalDurationSec,
    roundCount: sourceProjects.length,
  };
}

export interface SeriesSplitOptions {
  partsCount: number;
  cliffhangerLastQuestion?: boolean;
}

export function splitProjectIntoSeriesParts(
  source: QuizProject,
  options: SeriesSplitOptions
): QuizProject[] {
  const totalSlides = source.slides.length;
  if (totalSlides < 2) {
    throw new Error('يحتاج التقسيم إلى مشروع يحتوي على سؤالين على الأقل.');
  }
  const safeParts = Math.max(2, Math.min(totalSlides, Math.round(options.partsCount || 2)));
  const baseChunk = Math.floor(totalSlides / safeParts);
  const remainder = totalSlides % safeParts;
  const cliffOnEach = options.cliffhangerLastQuestion ?? true;

  const parts: QuizProject[] = [];
  let cursor = 0;

  for (let p = 0; p < safeParts; p++) {
    const count = baseChunk + (p < remainder ? 1 : 0);
    const slice = source.slides.slice(cursor, cursor + count);
    cursor += count;
    if (slice.length === 0) continue;

    const partNum = p + 1;
    const isFinalPart = partNum === safeParts;
    const partSlides = slice.map((sl, idx) => {
      const isLastInPart = idx === slice.length - 1;
      const canCliff =
        cliffOnEach &&
        isLastInPart &&
        !isFinalPart &&
        !isNarrativeSlideType(sl.slideType);
      return {
        ...sl,
        id: createUniqueId(`part${partNum}-s${idx + 1}`),
        options: [...sl.options] as [string, string, string, string],
        commentBaitCliffhanger: canCliff ? true : Boolean(sl.commentBaitCliffhanger),
      };
    });

    const cloned = deepCloneProject(source, {
      newId: createUniqueId(`part${partNum}`),
      newName: `${source.name} — الجزء ${partNum} من ${safeParts}`,
      freshSlideIds: false,
    });

    parts.push({
      ...cloned,
      slides: partSlides,
      template: {
        ...cloned.template,
        showIntroHook: true,
        introHookText:
          partNum === 1
            ? `الجزء 1 من ${safeParts} 🔥 هل تجتاز الأسئلة الأولى؟`
            : `الجزء ${partNum} من ${safeParts} ⚡ كمل التحدي من حيث توقفنا!`,
        showEndCard: true,
        endCardText: isFinalPart
          ? 'انتهى التحدي! كم مجموعك النهائي في الأجزاء كلها؟ 🏆'
          : `شاهد الجزء ${partNum + 1} الآن — الإجابة في التعليق المثبت ⏭️`,
        endCommentPollText: isFinalPart
          ? 'اكتب نتيجتك من التحدي الكامل بالتعليقات 👇'
          : `ما إجابة السؤال الأخير؟ الإجابة والجزء ${partNum + 1} في التعليقات 👇`,
      },
      updatedAt: Date.now() + p * 100,
    });
  }

  return parts;
}

export const AUTO_MIDROLL_ID_PREFIX = 'midroll-auto-';

export function isAutoMidRollSlide(slide?: QuestionSlide | null): boolean {
  if (!slide) return false;
  return Boolean(slide.id?.startsWith(AUTO_MIDROLL_ID_PREFIX));
}

export function removeAutoMidRollSlides(slides: QuestionSlide[]): QuestionSlide[] {
  return slides.filter((s) => !isAutoMidRollSlide(s));
}

export function insertMidRollBreakSlides(
  slides: QuestionSlide[],
  everyN = 5,
  customMessage?: string
): QuestionSlide[] {
  const cleanSlides = removeAutoMidRollSlides(slides);
  const interval = Math.max(2, Math.min(20, Math.round(everyN || 5)));
  if (cleanSlides.length <= interval) {
    return cleanSlides;
  }

  const out: QuestionSlide[] = [];
  let breakNum = 0;

  for (let i = 0; i < cleanSlides.length; i++) {
    out.push(cleanSlides[i]);
    const passedCount = i + 1;
    const hasMore = i < cleanSlides.length - 1;
    if (hasMore && passedCount % interval === 0) {
      breakNum += 1;
      const remaining = cleanSlides.length - passedCount;
      const headline =
        (customMessage || '').trim() ||
        `استراحة سريعة ☕ · وصلت للسؤال ${passedCount} من ${cleanSlides.length}!`;
      out.push({
        id: `${AUTO_MIDROLL_ID_PREFIX}${breakNum}-${Date.now().toString(36)}`,
        slideType: 'quoteCard',
        badgeText: `استراحة التحدي · جزء ${breakNum + 1}`,
        question: headline,
        options: [
          `كم نقطة جمعت حتى الآن؟ اكتب نتيجتك بالتعليقات 👇 · متبقي ${remaining} تحدٍ`,
          '',
          '',
          '',
        ],
        correctIndex: 0,
        explanationText: 'اضغط لايك واشترك لنكمل المرحلة التالية بقوة!',
        sceneDurationSec: 3.8,
      });
    }
  }

  return out;
}

export interface YouTubeChapterItem {
  timestamp: string;
  seconds: number;
  title: string;
  slideIndex: number;
}

export function generateYouTubeChaptersFromProject(project: QuizProject): {
  items: YouTubeChapterItem[];
  chaptersText: string;
} {
  const activeSlides = getActiveExportSlides(project.slides);
  const schedules = computeProjectTimeline(
    activeSlides,
    project.timing,
    project.audio,
    project.template
  );

  if (activeSlides.length === 0 || schedules.length === 0) {
    return {
      items: [{ timestamp: '00:00', seconds: 0, title: 'المقدمة', slideIndex: 0 }],
      chaptersText: '00:00 المقدمة',
    };
  }

  const items: YouTubeChapterItem[] = [];
  const hasIntroHook = Boolean(project.template.showIntroHook) && (schedules[0]?.startTime ?? 0) >= 0.5;
  if (hasIntroHook) {
    const hookLabel =
      (project.template.introHookText || '').trim().replace(/\s+/g, ' ').slice(0, 48) ||
      'المقدمة والتمهيد';
    items.push({
      timestamp: '00:00',
      seconds: 0,
      title: hookLabel,
      slideIndex: -1,
    });
  }

  const manySlides = activeSlides.length > 18;
  const step = manySlides ? 2 : 1;

  for (let i = 0; i < activeSlides.length; i++) {
    const slide = activeSlides[i];
    const sched = schedules[i];
    if (!sched) continue;
    const isBreak = isAutoMidRollSlide(slide);
    if (i > 0 && !isBreak && manySlides && i % step !== 0) {
      continue;
    }
    const rawSec = i === 0 && !hasIntroHook ? 0 : Math.floor(sched.startTime);
    const prevSec = items.length > 0 ? items[items.length - 1].seconds : -1;
    const sec = items.length === 0 ? 0 : Math.max(prevSec + 1, rawSec);
    const cleanQ = (slide.question || '').trim().replace(/\s+/g, ' ');
    const badge = (slide.badgeText || '').trim();
    const labelBase = isBreak
      ? badge || `استراحة وتفاعل`
      : cleanQ
        ? cleanQ.slice(0, 52)
        : badge || `الفقرة ${i + 1}`;
    const numberedTitle = isBreak
      ? labelBase
      : manySlides
        ? `${i + 1}. ${labelBase}`
        : `${i + 1}) ${labelBase}`;

    items.push({
      timestamp: formatYouTubeTimestamp(sec),
      seconds: sec,
      title: numberedTitle,
      slideIndex: i,
    });
  }

  return {
    items,
    chaptersText: items.map((it) => `${it.timestamp} ${it.title}`).join('\n'),
  };
}

