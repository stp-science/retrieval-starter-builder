import type { Metadata } from "next";
import StudentQuiz from "./StudentQuiz";
import { buildStudentBank } from "./student-bank";
import "./student.css";

export const metadata: Metadata = {
  title: "Science Self-Test · St Peter's",
  description: "Retrieval practice for St Peter's Science students in Years 7–13: test yourself on your topics and check your answers.",
};

export default function StudentPage() {
  return <StudentQuiz topics={buildStudentBank()} />;
}
