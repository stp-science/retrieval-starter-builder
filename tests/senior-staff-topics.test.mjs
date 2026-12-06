import assert from "node:assert/strict";
import test from "node:test";
import { seniorStaffTopics } from "../app/2027/senior-staff-topics.ts";
import { activityQuestions } from "../app/2027/staff-question-bank.ts";
import { composeStarter, lastStarterQuestions, selectNewQuestions } from "../app/2027/history-selection.ts";

const basicCourses = ["Biology", "Chemistry", "Physics"];
const allSeniorCourses = [...basicCourses, "Agricultural & Horticultural Science"];

test("2027 staff bank preserves the original senior courses and includes Scientific Skills in each", () => {
  for (const [year, courses] of [[11, basicCourses], [12, allSeniorCourses], [13, allSeniorCourses]]) {
    const topics = seniorStaffTopics.filter((topic) => topic.year === year);
    assert.deepEqual(new Set(topics.map((topic) => topic.course)), new Set(courses));
    for (const course of courses) {
      assert(topics.some((topic) => topic.course === course && topic.name === "Scientific Skills"));
      assert(topics.some((topic) => topic.course === course && topic.name !== "Scientific Skills"));
    }
  }
  assert.equal(new Set(seniorStaffTopics.map((topic) => topic.id)).size, seniorStaffTopics.length);
});

test("senior topics have stable unique IDs and working normal, One Worders and cloze pools", () => {
  const ids = new Map();
  for (const topic of seniorStaffTopics) {
    for (const activity of ["quick-quiz", "one-worders", "cloze-recall"]) {
      const bank = activityQuestions(topic, activity);
      assert(bank.length >= 6, `${topic.id} lacks ${activity} questions`);
      assert.equal(new Set(bank.map((question) => question.id)).size, bank.length);
      for (const question of bank) {
        assert(question.id && question.q && question.a);
        assert.equal(question.focusId, topic.id);
        if (ids.has(question.id)) assert.equal(ids.get(question.id), question.q);
        ids.set(question.id, question.q);
      }
    }
  }
});

test("senior prompts work with class history and explicit repeats", () => {
  const bank = seniorStaffTopics.find((topic) => topic.id === "y12-physics-mechanics").questions;
  const previous = bank[0];
  const history = { [previous.id]: { count: 1, lastUsed: 1234, revisit: false } };
  assert.deepEqual(lastStarterQuestions(bank, history), [previous]);
  const fresh = selectNewQuestions(bank, history, 6);
  assert.equal(fresh.length, 6);
  assert(!fresh.includes(previous));
  assert.equal(composeStarter(fresh, [previous], 6)[0], previous);
});
