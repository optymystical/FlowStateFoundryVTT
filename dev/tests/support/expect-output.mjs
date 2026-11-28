// Print-and-check: a harness that prints what happened (handy to read) pins the lines that matter with `expect`, so a wrong result fails the run.
import { format } from "node:util";
import assert from "node:assert/strict";

/** Start recording what the harness prints (whitespace squeezed to single spaces). Call it first thing. */
export function capture() {
  const lines = [], log = console.log;
  console.log = (...a) => { lines.push(format(...a).replace(/\s+/g, " ").trim()); log(...a); };
  return {
    lines,
    /** Every wanted piece of text is in the output, in this order (each one after the one before it). */
    expect(wants, what = "output") {
      const text = lines.join("\n");
      let at = 0;
      for (const w of wants) {
        const i = text.indexOf(w, at);
        assert.ok(i >= 0, `${what}: expected, in order, "${w}"${text.includes(w) ? " (it is there, but out of order)" : ""}`);
        at = i + w.length;
      }
      log(`${what}: ok (${wants.length} checks)`);
    }
  };
}
