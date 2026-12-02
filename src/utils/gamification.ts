export interface GamificationStats {
  xp: number;
  recordingsCount: number;
  resizesCount: number;
  trimsCount: number;
  snapshotsCount: number;
  downloadsCount: number;
}

export interface RankInfo {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
}

export interface Quest {
  id: string;
  title: string;
  rewardXp: number;
  completed: boolean;
}

const STORAGE_KEY = 'ultrarec_gamification_v1';

const RANKS = [
  { minXp: 0, title: 'Pixel Rookie' },
  { minXp: 100, title: 'Frame Hunter' },
  { minXp: 250, title: 'Clip Crafter' },
  { minXp: 500, title: 'Stream Knight' },
  { minXp: 900, title: 'Studio Pro' },
  { minXp: 1500, title: 'Master Director' },
];

export const DEFAULT_STATS: GamificationStats = {
  xp: 0,
  recordingsCount: 0,
  resizesCount: 0,
  trimsCount: 0,
  snapshotsCount: 0,
  downloadsCount: 0,
};

export function loadStats(): GamificationStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: GamificationStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function getRankInfo(xp: number): RankInfo {
  let idx = 0;
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (xp >= RANKS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = RANKS[idx];
  const next = RANKS[idx + 1];
  if (!next) {
    return {
      level: idx + 1,
      title: current.title,
      currentLevelXp: xp - current.minXp,
      nextLevelXp: 0,
      progressPct: 100,
    };
  }
  const span = next.minXp - current.minXp;
  const gained = xp - current.minXp;
  return {
    level: idx + 1,
    title: current.title,
    currentLevelXp: gained,
    nextLevelXp: span,
    progressPct: Math.min(100, Math.round((gained / span) * 100)),
  };
}

export function getQuests(stats: GamificationStats): Quest[] {
  return [
    {
      id: 'first-take',
      title: 'First Take — Capture 1 clip',
      rewardXp: 50,
      completed: stats.recordingsCount >= 1,
    },
    {
      id: 'sharp-cut',
      title: 'Sharp Cut — Trim or Snapshot a clip',
      rewardXp: 25,
      completed: stats.trimsCount + stats.snapshotsCount >= 1,
    },
    {
      id: 'mobile-ready',
      title: 'Multi-Screen — Resize for Mobile or Social',
      rewardXp: 30,
      completed: stats.resizesCount >= 1,
    },
  ];
}
