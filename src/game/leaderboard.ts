import type { ScoreBreakdown } from "./scoring";
import { imageDataToAscii } from "./ascii";

export type LeaderboardEntry = {
  name: string;
  score: number;
  prompt: string;
  drawings: { a: string; b: string };
  at: string;
};

const KEY = "samesame-daily-local";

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

/** All runs saved in this browser for today (newest first within same score). */
export function getTodayLeaderboard(): LeaderboardEntry[] {
  const day = todayKey();
  const list = loadAll()[day] ?? [];
  return [...list].sort(
    (a, b) => b.score - a.score || b.at.localeCompare(a.at)
  );
}

export function addScore(entry: {
  name: string;
  score: number;
  prompt: string;
  drawings: { a: string; b: string };
}): LeaderboardEntry[] {
  const all = loadAll();
  const day = todayKey();
  const list = all[day] ?? [];
  list.push({
    ...entry,
    name: entry.name.trim().slice(0, 12) || "anon",
    at: new Date().toISOString(),
  });
  all[day] = list;
  localStorage.setItem(KEY, JSON.stringify(all));
  return getTodayLeaderboard();
}

export function buildEntryFromRound(
  name: string,
  prompt: string,
  breakdown: ScoreBreakdown,
  left: ImageData,
  right: ImageData
): Omit<LeaderboardEntry, "at"> {
  return {
    name: name.trim().slice(0, 12) || "anon",
    score: breakdown.score,
    prompt,
    drawings: {
      a: imageDataToAscii(left),
      b: imageDataToAscii(right),
    },
  };
}
