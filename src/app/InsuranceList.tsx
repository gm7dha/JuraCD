import { useEffect, useMemo, useState } from "react";

import { isoDay } from "../model/dates";
import { asSpreadsheet, gaps, insuranceList } from "../model/insurance";
import { giveFile } from "../services/files";
import { makeList, type MadeList } from "../services/insurance";
import { toast, useStore } from "../services/store";

const lacking = (n: number, all: number, what: string) => (!n ? "" : n === all ? `No CD has a ${what} yet.` : `${n} ${n === 1 ? "has" : "have"} no ${what} yet.`);

/** The list for an insurer. It's made as soon as this opens, so that sharing it takes one tap. */
export function InsuranceList() {
  const lib = useStore((s) => s.lib);
  const list = useMemo(() => insuranceList(lib), [lib]);
  // Catalogue facts arrive every few seconds: only what's printed counts as a change.
  const printed = useMemo(() => JSON.stringify(list.map(({ album, ...said }) => [said, album.id, album.photo, album.cover])), [list]);
  const [done, setDone] = useState(0);
  const [made, setMade] = useState<MadeList | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!list.length) return;
    const stop = new AbortController();
    setMade(null);
    setProblem(null);
    setDone(0);
    makeList(list, Date.now(), stop.signal, setDone).then(
      (m) => !stop.signal.aborted && setMade(m),
      (e) => !stop.signal.aborted && setProblem(e instanceof Error ? e.message : "The list couldn't be made."),
    );
    return () => stop.abort();
  }, [printed]);

  if (!list.length) return <p>Once you've added some CDs, you can make a list of them here for your home insurance.</p>;
  const missing = gaps(list);
  const give = (file: File) => void giveFile(file).catch(() => toast("The list couldn't be saved. Please try again."));
  return (
    <section>
      <p>A list of every CD you own, with its cover, condition, where you bought it and what you paid. Handy for home insurance.</p>
      {(missing.price > 0 || missing.condition > 0) && (
        <p className="muted">
          {lacking(missing.price, list.length, "price")} {lacking(missing.condition, list.length, "condition")} You can add these on each CD's page.
        </p>
      )}
      <div className="row">
        <button className="primary" disabled={!made} onClick={() => made && give(made.file)}>
          {made || problem ? "Save or print the list" : `Getting it ready… ${done} of ${list.length}`}
        </button>
        <button onClick={() => give(new File([asSpreadsheet(list)], `CD collection ${isoDay(Date.now())}.csv`, { type: "text/csv" }))}>Save as a spreadsheet</button>
      </div>
      {problem && <p className="note">{problem}</p>}
      {!!made?.blank && (
        <p className="muted blanks">
          {made.blank === 1 ? "One cover" : `${made.blank} covers`} couldn't be put in, so there's a blank disc instead.
        </p>
      )}
    </section>
  );
}
