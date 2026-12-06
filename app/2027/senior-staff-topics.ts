import { clarifyQuestion, isBareYesNoQuestion } from "../question-clarity";
import { scientificSkillsTopics } from "../scientific-skills-question-bank";
import { year11Topics } from "../year11-question-bank";
import { seniorTopics, type SeniorQuestion } from "../year12-question-bank";
import { year13Topics } from "../year13-question-bank";
import { expandedOneWordQuestions, expandedQuestions } from "../year-group-expansion";
import type { StaffQuestion } from "./staff-question-bank";

const isSeniorYear = (year: number | "IB"): year is 11 | 12 | 13 =>
  year === 11 || year === 12 || year === 13;

const originalSeniorTopics = [
  ...year11Topics,
  ...seniorTopics,
  ...year13Topics,
  ...scientificSkillsTopics.filter(
    (topic): topic is typeof topic & { year: 11 | 12 | 13 } => isSeniorYear(topic.year),
  ),
];

function wording(question: SeniorQuestion) {
  return question.q.trim().toLowerCase();
}

function questionId(year: number, topicId: string, question: SeniorQuestion) {
  // Keep an ID independent of ordering so existing class histories survive bank additions.
  const key = wording(question);
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `senior-y${year}-${topicId}-${(hash >>> 0).toString(36)}`;
}

function adapt(year: number, topicId: string, questions: SeniorQuestion[]) {
  const seen = new Set<string>();
  return questions
    .filter((question) => !isBareYesNoQuestion(question))
    .map(clarifyQuestion)
    .flatMap((question): StaffQuestion[] => {
      const key = wording(question);
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ ...question, id: questionId(year, topicId, question), focusId: topicId }];
    });
}

function clozePool(questions: StaffQuestion[]): StaffQuestion[] {
  // The existing staff renderer turns an answer/statement into a cloze item.
  // A complete multiword answer leaves usable context after a word is hidden.
  return questions
    .filter((question) => (question.a.match(/[A-Za-z][A-Za-z-]*/g) ?? []).length >= 5)
    .map((question) => ({ ...question, id: `${question.id}-cloze`, statement: question.a }));
}

/** Use the original course banks and the same wording and expansion rules as the main builder. */
export const seniorStaffTopics = originalSeniorTopics.map((topic) => {
  const questions = adapt(topic.year, topic.id, [...topic.questions, ...(expandedQuestions[topic.id] ?? [])]);
  const oneWordQuestions = topic.oneWordQuestions?.length
    ? adapt(topic.year, topic.id, [...topic.oneWordQuestions, ...(expandedOneWordQuestions[topic.id] ?? [])])
    : questions.filter((question) => question.kind === "short");
  return {
    ...topic,
    questions,
    oneWordQuestions,
    clozeQuestions: clozePool(questions),
  };
});
