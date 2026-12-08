import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildStudentBank, STUDENT_YEARS } from "../app/student/student-bank.ts";
import { YEAR_ORDER_2027 } from "../app/2027/year-order-2027.ts";

const bank = buildStudentBank();

test("student self-test covers every 2027 Year 7–10 unit, and only the years switched on", () => {
  for (const year of [7, 8, 9, 10]) assert.ok(bank.filter((t) => t.year === year).length >= 7, `Year ${year}`);
  // 2027 order: Years 9 and 10 list the units in YEAR_ORDER_2027 (some shared with Year 8 or 9).
  const reordered = Object.keys(YEAR_ORDER_2027).map(Number);
  const expected = 31 - [9, 10].filter((y) => reordered.includes(y)).reduce((n, y) => n + (y === 9 ? 8 : 7), 0)
    + reordered.reduce((n, y) => n + YEAR_ORDER_2027[y].length, 0);
  assert.equal(bank.filter((t) => t.year <= 10).length, expected);
  for (const y of reordered) assert.deepEqual(bank.filter((t) => t.year === y).map((t) => t.id), YEAR_ORDER_2027[y], `Year ${y} order`);
  assert.deepEqual([...new Set(bank.map((t) => t.year))].sort((a, b) => a - b), [...STUDENT_YEARS].sort((a, b) => a - b));
});

test("every student question has an answer, a unique id and a valid type", () => {
  const ids = new Set();
  // A unit used by two years (2027 order) appears twice with the same questions, so check each unit once.
  const units = [...new Map(bank.map((t) => [t.id, t])).values()];
  for (const t of units) {
    assert.ok(t.qs.length >= 10, t.name);
    for (const q of t.qs) {
      assert.ok(q.q && q.a, `${t.id} ${q.id}`);
      assert.ok(["s", "e", "c"].includes(q.k));
      if (q.k === "c") assert.ok(q.q.includes("________"), q.q);
      assert.ok(!ids.has(q.id), `duplicate id ${q.id}`);
      ids.add(q.id);
    }
  }
});

test("Years 7–10 questions are linked to their learning focus", () => {
  for (const t of bank.filter((x) => x.year <= 10)) {
    const focusIds = new Set(t.focuses.map((f) => f.id));
    for (const q of t.qs) assert.ok(focusIds.has(q.f), `${t.id} ${q.id}`);
  }
});

test("static export includes the student page", { skip: !fs.existsSync(new URL("../out/student/index.html", import.meta.url)) }, () => {
  const html = fs.readFileSync(new URL("../out/student/index.html", import.meta.url), "utf8");
  for (const text of ["Test yourself", "Your year", "Science Self-Test", "Elements Compounds and Periodic Table"]) assert.ok(html.includes(text), text);
});
