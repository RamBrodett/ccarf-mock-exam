import type { DomainId, ScenarioId, TaskId } from "./types";

/** Facts taken from the official exam guide ("Exam Details at a Glance"). */
export const EXAM = {
  title: "Claude Certified Architect – Foundations",
  questions: 60,
  minutes: 120,
  passScaled: 720,
  scaledMin: 100,
  scaledMax: 1000,
} as const;

export interface DomainMeta {
  id: DomainId;
  name: string;
  short: string;
  /** Percent of scored content. */
  weight: number;
  blurb: string;
}

export const DOMAINS: DomainMeta[] = [
  {
    id: 1,
    name: "Agentic Architecture & Orchestration",
    short: "Agentic Architecture",
    weight: 27,
    blurb: "Agentic loops, coordinator–subagent patterns, hooks, decomposition, sessions.",
  },
  {
    id: 2,
    name: "Tool Design & MCP Integration",
    short: "Tool Design & MCP",
    weight: 18,
    blurb: "Tool descriptions, structured errors, tool distribution, MCP servers, built-in tools.",
  },
  {
    id: 3,
    name: "Claude Code Configuration & Workflows",
    short: "Claude Code Config",
    weight: 20,
    blurb: "CLAUDE.md, commands & skills, path rules, plan mode, iteration, CI/CD.",
  },
  {
    id: 4,
    name: "Prompt Engineering & Structured Output",
    short: "Prompting & Output",
    weight: 20,
    blurb: "Explicit criteria, few-shot, tool_use schemas, retry loops, batching, multi-pass review.",
  },
  {
    id: 5,
    name: "Context Management & Reliability",
    short: "Context & Reliability",
    weight: 15,
    blurb: "Context preservation, escalation, error propagation, large codebases, review, provenance.",
  },
];

export interface ScenarioMeta {
  id: ScenarioId;
  title: string;
  description: string;
  primaryDomains: DomainId[];
}

export const SCENARIOS: ScenarioMeta[] = [
  {
    id: 1,
    title: "Customer Support Resolution Agent",
    description:
      "You are building a customer support resolution agent using the Claude Agent SDK. The agent handles high-ambiguity requests like returns, billing disputes, and account issues. It has access to your backend systems through custom Model Context Protocol (MCP) tools (get_customer, lookup_order, process_refund, escalate_to_human). Your target is 80%+ first-contact resolution while knowing when to escalate.",
    primaryDomains: [1, 2, 5],
  },
  {
    id: 2,
    title: "Code Generation with Claude Code",
    description:
      "You are using Claude Code to accelerate software development. Your team uses it for code generation, refactoring, debugging, and documentation. You need to integrate it into your development workflow with custom slash commands, CLAUDE.md configurations, and understand when to use plan mode vs direct execution.",
    primaryDomains: [3, 5],
  },
  {
    id: 3,
    title: "Multi-Agent Research System",
    description:
      "You are building a multi-agent research system using the Claude Agent SDK. A coordinator agent delegates to specialized subagents: one searches the web, one analyzes documents, one synthesizes findings, and one generates reports. The system researches topics and produces comprehensive, cited reports.",
    primaryDomains: [1, 2, 5],
  },
  {
    id: 4,
    title: "Developer Productivity with Claude",
    description:
      "You are building developer productivity tools using the Claude Agent SDK. The agent helps engineers explore unfamiliar codebases, understand legacy systems, generate boilerplate code, and automate repetitive tasks. It uses the built-in tools (Read, Write, Bash, Grep, Glob) and integrates with Model Context Protocol (MCP) servers.",
    primaryDomains: [2, 3, 1],
  },
  {
    id: 5,
    title: "Claude Code for Continuous Integration",
    description:
      "You are integrating Claude Code into your Continuous Integration/Continuous Deployment (CI/CD) pipeline. The system runs automated code reviews, generates test cases, and provides feedback on pull requests. You need to design prompts that provide actionable feedback and minimize false positives.",
    primaryDomains: [3, 4],
  },
  {
    id: 6,
    title: "Structured Data Extraction",
    description:
      "You are building a structured data extraction system using Claude. The system extracts information from unstructured documents, validates the output using JavaScript Object Notation (JSON) schemas, and maintains high accuracy. It must handle edge cases gracefully and integrate with downstream systems.",
    primaryDomains: [4, 5],
  },
];

export interface TaskMeta {
  id: TaskId;
  domain: DomainId;
  title: string;
}

export const TASKS: TaskMeta[] = [
  { id: "1.1", domain: 1, title: "Design and implement agentic loops for autonomous task execution" },
  { id: "1.2", domain: 1, title: "Orchestrate multi-agent systems with coordinator-subagent patterns" },
  { id: "1.3", domain: 1, title: "Configure subagent invocation, context passing, and spawning" },
  { id: "1.4", domain: 1, title: "Implement multi-step workflows with enforcement and handoff patterns" },
  { id: "1.5", domain: 1, title: "Apply Agent SDK hooks for tool call interception and data normalization" },
  { id: "1.6", domain: 1, title: "Design task decomposition strategies for complex workflows" },
  { id: "1.7", domain: 1, title: "Manage session state, resumption, and forking" },
  { id: "2.1", domain: 2, title: "Design effective tool interfaces with clear descriptions and boundaries" },
  { id: "2.2", domain: 2, title: "Implement structured error responses for MCP tools" },
  { id: "2.3", domain: 2, title: "Distribute tools appropriately across agents and configure tool choice" },
  { id: "2.4", domain: 2, title: "Integrate MCP servers into Claude Code and agent workflows" },
  { id: "2.5", domain: 2, title: "Select and apply built-in tools (Read, Write, Edit, Bash, Grep, Glob) effectively" },
  { id: "3.1", domain: 3, title: "Configure CLAUDE.md files with appropriate hierarchy, scoping, and modular organization" },
  { id: "3.2", domain: 3, title: "Create and configure custom slash commands and skills" },
  { id: "3.3", domain: 3, title: "Apply path-specific rules for conditional convention loading" },
  { id: "3.4", domain: 3, title: "Determine when to use plan mode vs direct execution" },
  { id: "3.5", domain: 3, title: "Apply iterative refinement techniques for progressive improvement" },
  { id: "3.6", domain: 3, title: "Integrate Claude Code into CI/CD pipelines" },
  { id: "4.1", domain: 4, title: "Design prompts with explicit criteria to improve precision and reduce false positives" },
  { id: "4.2", domain: 4, title: "Apply few-shot prompting to improve output consistency and quality" },
  { id: "4.3", domain: 4, title: "Enforce structured output using tool use and JSON schemas" },
  { id: "4.4", domain: 4, title: "Implement validation, retry, and feedback loops for extraction quality" },
  { id: "4.5", domain: 4, title: "Design efficient batch processing strategies" },
  { id: "4.6", domain: 4, title: "Design multi-instance and multi-pass review architectures" },
  { id: "5.1", domain: 5, title: "Manage conversation context to preserve critical information across long interactions" },
  { id: "5.2", domain: 5, title: "Design effective escalation and ambiguity resolution patterns" },
  { id: "5.3", domain: 5, title: "Implement error propagation strategies across multi-agent systems" },
  { id: "5.4", domain: 5, title: "Manage context effectively in large codebase exploration" },
  { id: "5.5", domain: 5, title: "Design human review workflows and confidence calibration" },
  { id: "5.6", domain: 5, title: "Preserve information provenance and handle uncertainty in multi-source synthesis" },
];

export const domainById = (id: number) => DOMAINS.find((d) => d.id === id)!;
export const scenarioById = (id: number) => SCENARIOS.find((s) => s.id === id)!;
export const taskById = (id: string) => TASKS.find((t) => t.id === id)!;
export const tasksOfDomain = (d: number) => TASKS.filter((t) => t.domain === d);

/**
 * Split `total` questions across domains by exam weight using the largest-remainder
 * method. For 60 questions this gives 16 / 11 / 12 / 12 / 9.
 */
export function allocateByWeight(total: number): Record<DomainId, number> {
  const raw = DOMAINS.map((d) => ({ id: d.id, exact: (total * d.weight) / 100 }));
  const out = Object.fromEntries(raw.map((r) => [r.id, Math.floor(r.exact)])) as Record<DomainId, number>;
  let left = total - Object.values(out).reduce((a, b) => a + b, 0);
  const byRemainder = [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1));
  for (let i = 0; left > 0; i = (i + 1) % byRemainder.length, left--) out[byRemainder[i].id]++;
  return out;
}
