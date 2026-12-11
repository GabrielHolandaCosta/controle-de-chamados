(() => {
  const validTime = value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

  function nextDay(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const day = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null;
    day.setUTCDate(day.getUTCDate() + 1);
    return day.toISOString().slice(0, 10);
  }

  function addCandidate(index, key, entry) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(entry);
  }

  function joinText(first, second) {
    const before = String(first ?? '').trim();
    const after = String(second ?? '').trim();
    return before && after && before !== after ? `${before} / ${after}` : before || after;
  }

  // Pass one person's complete set of entries before filtering by date.
  function mergePlantaoContinuations(entries) {
    const starts = new Map();
    const ends = new Map();
    for (const entry of entries) {
      const os = String(entry.os ?? '').trim();
      if (!/^\d{10}$/.test(os) || !validTime(entry.start) || !validTime(entry.end) || entry.start === entry.end) continue;
      if (entry.start < entry.end) addCandidate(starts, `${entry.date}|${os}|${entry.start}`, entry);

      // Some older entries used 23:59 as the last minute before a 00:00 continuation.
      const boundary = entry.end === '23:59' ? '00:00' : entry.end < entry.start ? entry.end : null;
      if (!boundary) continue;
      const tomorrow = nextDay(entry.date);
      if (tomorrow) addCandidate(ends, `${tomorrow}|${os}|${boundary}`, entry);
    }

    const joined = new Map();
    const continuations = new Set();
    for (const [key, firstParts] of ends) {
      const secondParts = starts.get(key);
      if (firstParts.length !== 1 || secondParts?.length !== 1) continue;
      const [first] = firstParts;
      const [second] = secondParts;
      if (second.end >= first.start) continue; // The existing time fields represent less than 24 hours.

      joined.set(first, {
        ...first,
        service: joinText(first.service, second.service),
        requester: joinText(first.requester, second.requester),
        department: joinText(first.department, second.department),
        opened: first.opened === 'SIM' || second.opened === 'SIM' ? 'SIM' : first.opened || second.opened,
        end: second.end,
        _continuationGapMinutes: first.end === '23:59' && second.start === '00:00' ? 1 : 0
      });
      continuations.add(second);
    }

    return entries.filter(entry => !continuations.has(entry)).map(entry => joined.get(entry) || entry);
  }

  if (typeof module === 'object' && module.exports) module.exports = mergePlantaoContinuations;
  else window.mergePlantaoContinuations = mergePlantaoContinuations;
})();
