// A retry extends the same round. History is per page and source, while
// dismissal follows the failure across pages in this tab.
const QUIET_MS = 45_000;
const RELATED_MS = 2_500;
const HISTORY_LIMIT = 12;
const ROUND_LIMIT = 64;

export const isStatusOnly = raw => /^HTTP [45]\d\d$/.test(raw);

function identical(a, b) {
    return a.source === b.source && a.raw === b.raw && a.info.id === b.info.id;
}

// A status check, the resource observer and a native toast can report the
// same request. Never group different detailed messages by category alone.
function matchesOtherSource(a, b) {
    if (a.source === b.source) return false;
    if (!a.native && !b.native &&
        !(a.source.startsWith('模型') && b.source.startsWith('模型'))) return false;
    if (a.raw === b.raw) return a.info.id === b.info.id;
    // The model check formats “401 Unauthorized” as “HTTP 401 · Unauthorized”.
    const plain = text => text.replace(/^HTTP ([45]\d\d) · /, '$1 ');
    if (plain(a.raw) === plain(b.raw)) return true;
    const [summary, detail] = isStatusOnly(a.raw) ? [a, b] : [b, a];
    return isStatusOnly(summary.raw) && detail.raw.match(/\b[45]\d\d\b/)?.[0] === summary.raw.slice(5);
}

export function createIncidentHistory() {
    const events = [];
    // Keep short-lived matches independent of the 12 visible history rows.
    // Each round holds at most one sample per reporting source.
    let rounds = [];
    function record(info, source, raw, native, page, time = Date.now()) {
        const sample = {info, source, raw, native};
        rounds = rounds.filter(r => time - r.time < QUIET_MS);
        const exact = rounds.find(r => r.samples.some(s => identical(s, sample)));
        const match = exact ?? rounds.find(r => time - r.time < RELATED_MS &&
            r.samples.every(s => matchesOtherSource(s, sample)));
        const round = match ?? {samples:[]};
        if (!exact) round.samples.push(sample);
        round.time = time;
        rounds = [round, ...rounds.filter(r => r !== round)].slice(0, ROUND_LIMIT);

        const index = events.findIndex(e => e.page === page && identical(e, sample) && time - e.time < QUIET_MS);
        const event = index < 0 ? {...sample, page} : events.splice(index, 1)[0];
        event.time = time;
        event.round = round;
        events.unshift(event);
        if (events.length > HISTORY_LIMIT) events.pop();
        // Only the first report can create a notice. Neither closing it nor
        // replacing it with a newer failure should make a retry pop up again.
        return {event, first: !match};
    }
    return {events, record};
}
