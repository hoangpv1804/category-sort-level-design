// Level difficulty as stored on a level. null = not decided here, Unity keeps its own value.

export const LEVEL_DIFFICULTIES = [
  { id: 'normal', unityName: 'Normal', label: 'Normal' },
  { id: 'hard', unityName: 'Hard', label: 'Hard' },
  { id: 'super_hard', unityName: 'SuperHard', label: 'Super Hard' }
];

export function parseDifficulty(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' || /^\d+$/.test(raw)) return LEVEL_DIFFICULTIES[Number(raw)]?.id ?? null;
  const key = String(raw).toLowerCase().replace(/[^a-z]/g, '');
  return LEVEL_DIFFICULTIES.find((entry) => entry.unityName.toLowerCase() === key)?.id ?? null;
}

export function difficultyUnityName(id) {
  return LEVEL_DIFFICULTIES.find((entry) => entry.id === id)?.unityName ?? null;
}

export function difficultyLabel(id) {
  return LEVEL_DIFFICULTIES.find((entry) => entry.id === id)?.label ?? 'Not set';
}

// null = below every tier, harder than Super Hard is meant to be
export function difficultyOfWinRate(winRate) {
  if (winRate > 95) return 'normal';
  if (winRate > 65) return 'hard';
  if (winRate > 40) return 'super_hard';
  return null;
}

const MOVE_LIMIT_RULES = {
  normal: { percentile: 'p95', extra: 6 },
  hard: { percentile: 'p90', extra: 3 },
  super_hard: { percentile: 'p75', extra: 1 }
};
const SMALLEST_SLACK = 2;

export function suggestMoveLimit({ difficulty, winMoves, minMoves }) {
  if (!winMoves) return null;
  const rule = MOVE_LIMIT_RULES[difficulty] || MOVE_LIMIT_RULES.normal;
  return Math.max(Math.ceil(winMoves[rule.percentile]) + rule.extra, (minMoves || 0) + SMALLEST_SLACK);
}
