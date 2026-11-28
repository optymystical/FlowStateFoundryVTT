// Foundry merges an object written to a flag into the object already there (a key left out survives; an array or anything else replaces what was there).
// The harnesses' `setFlag` goes through this so a test sees what a real world would store.
const plain = x => !!x && typeof x === "object" && !Array.isArray(x);
const mix = (cur, next) => (plain(cur) && plain(next) ? Object.fromEntries([...new Set([...Object.keys(cur), ...Object.keys(next)])].map(k => [k, k in next ? mix(cur[k], next[k]) : cur[k]])) : next);
/** The value a flag holds after `value` is written to `path` ("scope.key", dots nest) of `flags`. */
export const mergedFlag = (flags, path, value) => mix(String(path).split(".").reduce((o, p) => o?.[p], flags), value);
