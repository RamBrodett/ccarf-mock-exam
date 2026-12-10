import type { SeedQuestion } from "../types";
import { guideQuestions } from "./guide";
import { d1Questions } from "./d1";
import { d2Questions } from "./d2";
import { d3Questions } from "./d3";
import { d4Questions } from "./d4";
import { d5Questions } from "./d5";

/** The full seeded question bank (exam-guide samples + original scenario questions). */
export const allQuestions: SeedQuestion[] = [
  ...guideQuestions,
  ...d1Questions,
  ...d2Questions,
  ...d3Questions,
  ...d4Questions,
  ...d5Questions,
];
