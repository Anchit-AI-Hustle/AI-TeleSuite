type Quote = { quote: string; timestamp: string; speaker: 'AGENT' | 'USER' | 'SYSTEM' };
type Segment = { start: number | null; speaker: Quote['speaker'] | null; words: string[] };

const words = (text: string) => text.toLowerCase().normalize('NFKC').replace(/['’]/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** "1 minute 5 seconds", "45 seconds" or "1:05", in seconds. */
function toSeconds(text: string): number | null {
  const clock = text.match(/^\s*(?:(\d+):)?(\d+):(\d{2})/);
  if (clock) return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  const min = text.match(/(\d+)\s*min/i);
  const sec = text.match(/(\d+)\s*sec/i);
  return min || sec ? Number(min?.[1] ?? 0) * 60 + Number(sec?.[1] ?? 0) : null;
}

function parse(transcript: string): Segment[] {
  const segments: Segment[] = [];
  let start: number | null = null;
  for (const raw of transcript.split('\n')) {
    let line = raw.trim();
    const time = line.match(/^\[([^\]]+?)\s*(?:[-–]\s*[^\]]+)?\]\s*/);
    const at = time ? toSeconds(time[1]) : null;
    if (time && at !== null) {
      start = at;
      line = line.slice(time[0].length);
    }
    if (!line) continue;
    const label = line.match(/^(agent|user|customer|system)\b(?:\s*\([^)]*\))?\s*:\s*/i);
    const previous = segments[segments.length - 1];
    const speaker = label ? (/^customer$/i.test(label[1]) ? 'USER' : (label[1].toUpperCase() as Quote['speaker'])) : null;
    segments.push({ start, speaker: speaker ?? previous?.speaker ?? null, words: words(label ? line.slice(label[0].length) : line) });
  }
  return segments;
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Checks each quote against the transcript. A language model asked for the time
 * of a quote makes one up, so the time and the speaker are read from the line the
 * quote is on. A quote that is not in the transcript is left out.
 */
export function groundEvidence<T extends Quote>(evidence: T[], transcript: string): T[] {
  const segments = parse(transcript);
  const all = segments.flatMap((segment) => segment.words.map((word) => ({ word, segment })));
  const text = ` ${all.map((w) => w.word).join(' ')} `;
  return evidence.flatMap((item) => {
    // "..." joins separate pieces of a quote; the first real piece places it.
    const pieces = item.quote.split(/\.{3,}|…/).map(words).filter((p) => p.length);
    const found = pieces.map((p) => text.indexOf(` ${p.join(' ')} `));
    if (!pieces.length || found.some((i) => i < 0)) return [];
    const index = text.slice(0, found[0] + 1).split(' ').length - 2;
    const segment = all[index]?.segment;
    if (!segment) return [];
    return [{
      ...item,
      timestamp: segment.start === null ? 'Not available' : clock(segment.start),
      speaker: segment.speaker ?? item.speaker,
    }];
  });
}
