const KEY = "samesame-daily";

export type LeaderboardEntry = {
  name: string;
  score: number;
  prompt: string;
  at: string;
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadAll(): Record<string, LeaderboardEntry[]> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function getTodayLeaderboard(): LeaderboardEntry[] {
  const all = loadAll();
  return (all[todayKey()] ?? []).slice(0, 10);
}

export function addScore(entry: Omit<LeaderboardEntry, "at">): LeaderboardEntry[] {
  const all = loadAll();
  const day = todayKey();
  const list = all[day] ?? [];
  list.push({ ...entry, at: new Date().toISOString() });
  list.sort((a, b) => b.score - a.score);
  all[day] = list.slice(0, 10);
  localStorage.setItem(KEY, JSON.stringify(all));
  return all[day];
}
