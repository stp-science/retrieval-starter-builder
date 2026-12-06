import audit from "./question-audit.json";
import type { StaffQuestion } from "./staff-question-bank";

/*
 * Department audit of the 2027 bank (checked against the 2027 unit plans and course outlines on the Science Drive).
 * question-audit.json lists, per topic id: questions to remove, questions to reword, and questions to add.
 * Matching is on the question wording, so the original banks stay untouched and each change is reviewable.
 */
type Removal = { topic: string; q: string };
type Replacement = { topic: string; q: string; newQ: string; newA: string };
type Addition = { topic: string; focus?: string; q: string; a: string; difficulty?: StaffQuestion["difficulty"]; kind?: StaffQuestion["kind"]; oneWord?: boolean };
type Audit = { remove: Removal[]; replace: Replacement[]; add: Addition[] };

const data = audit as Audit;
const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function hashId(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(36);
}

const byTopic = <T extends { topic: string }>(rows: T[]) => {
  const map = new Map<string, T[]>();
  for (const row of rows) map.set(row.topic, [...(map.get(row.topic) ?? []), row]);
  return map;
};
const removals = byTopic(data.remove ?? []);
const replacements = byTopic(data.replace ?? []);
const additions = byTopic(data.add ?? []);

type AuditableTopic = { id: string; questions: StaffQuestion[]; oneWordQuestions?: StaffQuestion[]; clozeQuestions?: StaffQuestion[] };

export function applyQuestionAudit<T extends AuditableTopic>(topic: T): T {
  const gone = new Set((removals.get(topic.id) ?? []).map((r) => key(r.q)));
  const swaps = new Map((replacements.get(topic.id) ?? []).map((r) => [key(r.q), r]));
  const fix = (list: StaffQuestion[] | undefined) =>
    list?.filter((q) => !gone.has(key(q.q))).flatMap((q) => {
      const r = swaps.get(key(q.q));
      if (!r) return [q];
      if (q.clozeText !== undefined) {
        const clozeText = r.newQ.replace(/^Complete:\s*/, "");
        // A cloze must keep its blank; a reworded item without one is dropped rather than shown broken.
        if (!clozeText.includes("________")) return [];
        return [{ ...q, q: r.newQ, clozeText, clozeAnswer: r.newA, a: clozeText.replace("________", r.newA) }];
      }
      return [{ ...q, q: r.newQ, a: r.newA }];
    });
  const seen = new Set(topic.questions.map((q) => key(q.q)));
  // Senior questions keep their "senior-y{year}-" id prefix so saved starters stay grouped by year.
  const prefix = topic.questions.find((q) => /^senior-y\d+-/.test(q.id))?.id.match(/^senior-y\d+-/)?.[0];
  const added: StaffQuestion[] = (additions.get(topic.id) ?? []).filter((a) => !seen.has(key(a.q))).map((a) => ({
    id: prefix ? `${prefix}${topic.id}-audit-${hashId(key(a.q))}` : `audit-${topic.id}-${hashId(key(a.q))}`,
    focusId: a.focus || topic.id,
    q: a.q,
    a: a.a,
    difficulty: a.difficulty ?? (a.kind === "explain" ? "stretch" : "core"),
    kind: a.kind ?? "short",
    oneWord: !!a.oneWord,
  }));
  const questions = [...(fix(topic.questions) ?? []), ...added];
  const oneWordQuestions = topic.oneWordQuestions ? [...(fix(topic.oneWordQuestions) ?? []), ...added.filter((q) => q.oneWord)] : topic.oneWordQuestions;
  return { ...topic, questions, oneWordQuestions, clozeQuestions: fix(topic.clozeQuestions) };
}
