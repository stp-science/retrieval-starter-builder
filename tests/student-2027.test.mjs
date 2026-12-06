import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildStudentBank } from "../app/student/student-bank.ts";

const bank = buildStudentBank();

test("student self-test covers every 2027 Year 7–13 course from the staff bank", () => {
  for (const year of [7, 8, 9, 10]) assert.ok(bank.filter((t) => t.year === year).length >= 7, `Year ${year}`);
  for (const year of [11, 12, 13]) for (const course of ["Biology", "Chemistry", "Physics"])
    assert.ok(bank.some((t) => t.year === year && t.course === course), `Year ${year} ${course}`);
  assert.equal(bank.filter((t) => t.year <= 10).length, 31);
});

test("every student question has an answer, a unique id and a valid type", () => {
  const ids = new Set();
  for (const t of bank) {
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
