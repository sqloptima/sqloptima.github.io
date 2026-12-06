"use client";

import { useMemo, useState } from "react";
import { estimateMaxServerMemory, maxServerMemoryTsql, type SqlEdition } from "@/lib/max-server-memory";

const editions: { id: SqlEdition; label: string }[] = [
  { id: "enterprise", label: "Enterprise (no fixed cap)" },
  { id: "standard", label: "Standard, through SQL Server 2022 (128 GB)" },
  { id: "standard2025", label: "Standard, SQL Server 2025 (256 GB)" },
  { id: "web", label: "Web (64 GB)" },
  { id: "express", label: "Express (1,410 MB)" },
];

function gb(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function MaxServerMemoryCalculator() {
  const [ramGb, setRamGb] = useState("64");
  const [sqlEdition, setSqlEdition] = useState<SqlEdition>("enterprise");
  const [instances, setInstances] = useState("1");
  const [otherServicesGb, setOtherServicesGb] = useState("0");
  const [alwaysOnReadable, setAlwaysOnReadable] = useState(false);
  const [copied, setCopied] = useState(false);

  const estimate = useMemo(
    () => estimateMaxServerMemory({
      ramGb: Number(ramGb),
      sqlEdition,
      sqlInstances: Number(instances),
      otherServicesGb: Number(otherServicesGb),
      alwaysOnReadable,
    }),
    [alwaysOnReadable, instances, otherServicesGb, ramGb, sqlEdition],
  );
  const tsql = maxServerMemoryTsql(estimate);

  async function copyScript() {
    await navigator.clipboard.writeText(tsql);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return <form className="memory-calculator" onSubmit={(event) => event.preventDefault()} aria-label="Max server memory calculator">
    <div className="memory-calculator-fields">
      <label>
        <span>RAM (GB)</span>
        <input type="number" min="1" step="1" value={ramGb} onChange={(event) => setRamGb(event.target.value)} />
      </label>
      <label>
        <span>SQL Server edition</span>
        <select value={sqlEdition} onChange={(event) => setSqlEdition(event.target.value as SqlEdition)}>
          {editions.map((edition) => <option key={edition.id} value={edition.id}>{edition.label}</option>)}
        </select>
      </label>
      <label>
        <span>SQL instances on this host</span>
        <input type="number" min="1" step="1" value={instances} onChange={(event) => setInstances(event.target.value)} />
      </label>
      <label>
        <span>Other services (GB)</span>
        <input type="number" min="0" step="1" value={otherServicesGb} onChange={(event) => setOtherServicesGb(event.target.value)} />
      </label>
      <label className="memory-calculator-check">
        <input type="checkbox" checked={alwaysOnReadable} onChange={(event) => setAlwaysOnReadable(event.target.checked)} />
        <span>Readable Always On secondary on this host</span>
      </label>
    </div>
    <dl className="memory-calculator-result">
      <div><dt>OS reserve</dt><dd>{estimate.osReserveGb} GB</dd></div>
      <div><dt>Other services</dt><dd>{gb(estimate.otherServicesGb)} GB</dd></div>
      <div><dt>Always On headroom</dt><dd>{gb(estimate.alwaysOnHeadroomGb)} GB</dd></div>
      <div><dt>max server memory</dt><dd>{estimate.maxServerMemoryMb.toLocaleString("en-US")} MB <small>({gb(estimate.maxServerMemoryMb / 1024)} GB)</small></dd></div>
      <div><dt>min server memory</dt><dd>{estimate.minServerMemoryMb.toLocaleString("en-US")} MB</dd></div>
    </dl>
    <p>{estimate.why}</p>
    <p>{estimate.sharedHost
      ? "min server memory is about half of max because another instance, another service, or a readable replica shares the host."
      : "min server memory stays at 0 on a dedicated instance. Microsoft’s configuration article also recommends leaving it at 0 unless you have a measured reason to pin a floor."}</p>
    <div className="memory-calculator-script">
      <button type="button" onClick={copyScript}>{copied ? "Copied" : "Copy sp_configure"}</button>
      <pre><code>{tsql}</code></pre>
    </div>
  </form>;
}
