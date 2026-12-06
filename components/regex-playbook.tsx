"use client";

import { useMemo, useState } from "react";

type ScenarioId = "like" | "substr" | "replace" | "count" | "split";

type Scenario = {
  id: ScenarioId;
  title: string;
  blurb: string;
  sample: string;
  oldSql: string;
  newSql: string;
  runOld: (input: string) => string;
  runNew: (input: string) => string;
};

function collapseSpacesOld(input: string): string {
  let value = input;
  while (value.includes("  ")) value = value.replaceAll("  ", " ");
  return value;
}

const scenarios: Scenario[] = [
  {
    id: "like",
    title: "Match · REGEXP_LIKE vs LIKE",
    blurb: "LIKE needs % wildcards and describes the whole string. REGEXP_LIKE matches anywhere and is case-sensitive by default.",
    sample: "AB1234",
    oldSql: `SELECT Code
FROM dbo.DemoProducts
WHERE Code LIKE N'[A-Z][A-Z][0-9][0-9][0-9][0-9]';
-- No {2}/{4} quantifiers in LIKE`,
    newSql: `SELECT Code
FROM dbo.DemoProducts
WHERE REGEXP_LIKE(Code, N'^[A-Za-z]{2}\\d{4}$');`,
    runOld: (input) => (/^[A-Z][A-Z][0-9][0-9][0-9][0-9]$/u.test(input) ? "MATCH (LIKE whole-string)" : "NO MATCH"),
    runNew: (input) => (/^[A-Za-z]{2}\d{4}$/u.test(input) ? "MATCH (REGEXP_LIKE)" : "NO MATCH"),
  },
  {
    id: "substr",
    title: "Extract · REGEXP_SUBSTR vs CHARINDEX",
    blurb: "Fixed-length SUBSTRING breaks when the ID grows. REGEXP_SUBSTR pulls the pattern.",
    sample: "Ticket for ORD-9042 is urgent",
    oldSql: `SELECT SUBSTRING(Note, CHARINDEX(N'ORD-', Note), 8)
FROM dbo.DemoNotes
WHERE CHARINDEX(N'ORD-', Note) > 0;`,
    newSql: `SELECT REGEXP_SUBSTR(Note, N'ORD-\\d+')
FROM dbo.DemoNotes
WHERE REGEXP_LIKE(Note, N'ORD-\\d+');`,
    runOld: (input) => {
      const at = input.indexOf("ORD-");
      if (at < 0) return "(no ORD- found)";
      return input.slice(at, at + 8);
    },
    runNew: (input) => input.match(/ORD-\d+/u)?.[0] ?? "(no match)",
  },
  {
    id: "replace",
    title: "Clean · REGEXP_REPLACE vs loops",
    blurb: "Collapsing spaces with REPLACE loops is painful. One REGEXP_REPLACE does it — still measure the plan in production.",
    sample: "the   quick    brown   fox",
    oldSql: `WHILE CHARINDEX(N'  ', @messy) > 0
  SET @messy = REPLACE(@messy, N'  ', N' ');`,
    newSql: `SELECT REGEXP_REPLACE(Note, N' +', N' ');`,
    runOld: collapseSpacesOld,
    runNew: (input) => input.replace(/ +/gu, " "),
  },
  {
    id: "count",
    title: "Count · REGEXP_COUNT vs LEN tricks",
    blurb: "Count digit groups or letters without LEN/REPLACE gymnastics.",
    sample: "Errors: 404, 500, 503 overnight",
    oldSql: `-- Awkward for digit-groups; letter trick example:
LEN(Word) - LEN(REPLACE(LOWER(Word), N'a', N''))`,
    newSql: `SELECT REGEXP_COUNT(Note, N'\\d{3}');
-- Expect 3 for 404, 500, 503`,
    runOld: (input) => {
      const digits = input.match(/\d{3}/gu) ?? [];
      return `Approx count via scan: ${digits.length}`;
    },
    runNew: (input) => String((input.match(/\d{3}/gu) ?? []).length),
  },
  {
    id: "split",
    title: "Split · REGEXP_SPLIT_TO_TABLE vs STRING_SPLIT",
    blurb: "STRING_SPLIT takes one character. REGEXP_SPLIT_TO_TABLE takes a pattern for mixed delimiters.",
    sample: "SQL, Python; AI | RAG",
    oldSql: `SELECT value
FROM STRING_SPLIT(N'SQL, Python; AI | RAG', N',');
-- Leaves spaces / other delimiters behind`,
    newSql: `SELECT ordinal, value
FROM REGEXP_SPLIT_TO_TABLE(
  N'SQL, Python; AI | RAG',
  N'[,;|\\s]+'
);`,
    runOld: (input) => input.split(",").map((part, index) => `${index + 1}. ${JSON.stringify(part)}`).join("\n"),
    runNew: (input) =>
      input
        .split(/[,;|\s]+/u)
        .filter(Boolean)
        .map((part, index) => `${index + 1}. ${part}`)
        .join("\n"),
  },
];

export function RegexPlaybook() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("like");
  const [input, setInput] = useState(scenarios[0].sample);

  const active = useMemo(() => scenarios.find((item) => item.id === scenarioId) ?? scenarios[0], [scenarioId]);

  function selectScenario(id: ScenarioId) {
    const next = scenarios.find((item) => item.id === id) ?? scenarios[0];
    setScenarioId(id);
    setInput(next.sample);
  }

  const oldResult = active.runOld(input);
  const newResult = active.runNew(input);

  return (
    <section className="regex-playbook" aria-label="Old style versus native REGEXP playbook">
      <header className="regex-playbook-header">
        <div>
          <p className="regex-playbook-kicker">Interactive playbook</p>
          <h3>Try old-school string tricks vs native REGEXP_*</h3>
          <p>Browser simulation of the DP-800-style demos. It mirrors the SQL patterns below — it is not a SQL Server engine.</p>
        </div>
      </header>

      <div className="regex-playbook-tabs" role="tablist" aria-label="Demo scenarios">
        {scenarios.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === active.id}
            className={item.id === active.id ? "active" : undefined}
            onClick={() => selectScenario(item.id)}
          >
            {item.title.split(" · ")[0]}
          </button>
        ))}
      </div>

      <p className="regex-playbook-blurb">{active.blurb}</p>

      <label className="regex-playbook-input">
        <span>Sample text</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={3} spellCheck={false} />
      </label>

      <div className="regex-playbook-grid">
        <article>
          <header>
            <strong>Old school</strong>
            <span>LIKE / CHARINDEX / loops</span>
          </header>
          <pre><code>{active.oldSql}</code></pre>
          <div className="regex-playbook-result">
            <span>Result</span>
            <pre>{oldResult}</pre>
          </div>
        </article>
        <article>
          <header>
            <strong>Native REGEXP_*</strong>
            <span>SQL Server 2025</span>
          </header>
          <pre><code>{active.newSql}</code></pre>
          <div className="regex-playbook-result">
            <span>Result</span>
            <pre>{newResult}</pre>
          </div>
        </article>
      </div>

      <p className="regex-playbook-note">
        When you move these patterns into a real database, still check the actual plan. Regex can be clearer and still more expensive than a selective SARGable predicate.
      </p>
    </section>
  );
}
