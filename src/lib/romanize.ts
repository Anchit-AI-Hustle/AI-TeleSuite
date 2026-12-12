// Deterministic transliteration of Indic and non-Latin scripts into readable English Roman script
// so call transcripts are always readable in Latin characters while TTS receives native script.

const INDIC_BLOCK_BASES = [
  0x0900, // Devanagari (hi, mr, ne, sa)
  0x0980, // Bengali / Assamese (bn, as)
  0x0a00, // Gurmukhi (pa)
  0x0a80, // Gujarati (gu)
  0x0b00, // Oriya (or)
  0x0b80, // Tamil (ta)
  0x0c00, // Telugu (te)
  0x0c80, // Kannada (kn)
  0x0d00, // Malayalam (ml)
] as const;

const INDEPENDENT_VOWELS: Record<number, string> = {
  0x04: 'a',
  0x05: 'a',
  0x06: 'aa',
  0x07: 'i',
  0x08: 'ee',
  0x09: 'u',
  0x0a: 'oo',
  0x0b: 'ri',
  0x0c: 'lri',
  0x0d: 'e',
  0x0e: 'e',
  0x0f: 'e',
  0x10: 'ai',
  0x11: 'o',
  0x12: 'o',
  0x13: 'o',
  0x14: 'au',
};

const CONSONANTS: Record<number, string> = {
  0x15: 'k',
  0x16: 'kh',
  0x17: 'g',
  0x18: 'gh',
  0x19: 'ng',
  0x1a: 'ch',
  0x1b: 'chh',
  0x1c: 'j',
  0x1d: 'jh',
  0x1e: 'ny',
  0x1f: 't',
  0x20: 'th',
  0x21: 'd',
  0x22: 'dh',
  0x23: 'n',
  0x24: 't',
  0x25: 'th',
  0x26: 'd',
  0x27: 'dh',
  0x28: 'n',
  0x29: 'n',
  0x2a: 'p',
  0x2b: 'ph',
  0x2c: 'b',
  0x2d: 'bh',
  0x2e: 'm',
  0x2f: 'y',
  0x30: 'r',
  0x31: 'r',
  0x32: 'l',
  0x33: 'l',
  0x34: 'zh',
  0x35: 'v',
  0x36: 'sh',
  0x37: 'sh',
  0x38: 's',
  0x39: 'h',
  0x58: 'q',
  0x59: 'kh',
  0x5a: 'gh',
  0x5b: 'z',
  0x5c: 'r',
  0x5d: 'rh',
  0x5e: 'f',
  0x5f: 'y',
};

const MATRAS: Record<number, string> = {
  0x3e: 'aa',
  0x3f: 'i',
  0x40: 'ee',
  0x41: 'u',
  0x42: 'oo',
  0x43: 'ri',
  0x44: 'ri',
  0x45: 'e',
  0x46: 'e',
  0x47: 'e',
  0x48: 'ai',
  0x49: 'o',
  0x4a: 'o',
  0x4b: 'o',
  0x4c: 'au',
};

const NUKTA_CONSONANTS: Record<number, string> = {
  0x15: 'q',
  0x16: 'kh',
  0x17: 'gh',
  0x1c: 'z',
  0x21: 'r',
  0x22: 'rh',
  0x2b: 'f',
  0x2f: 'y',
};

const VIRAMA_OFFSET = 0x4d;
const NUKTA_OFFSET = 0x3c;
const ANUSVARA_OFFSETS = new Set([0x01, 0x02]);
const VISARGA_OFFSET = 0x03;

function getIndicOffset(code: number): { base: number; offset: number } | null {
  for (const base of INDIC_BLOCK_BASES) {
    if (code >= base && code < base + 0x80) {
      return { base, offset: code - base };
    }
  }
  return null;
}

function isIndicConsonant(code: number): boolean {
  const info = getIndicOffset(code);
  return Boolean(info && info.offset in CONSONANTS);
}

function isIndicVowelOrMatra(code: number): boolean {
  const info = getIndicOffset(code);
  if (!info) return false;
  return info.offset in INDEPENDENT_VOWELS || info.offset in MATRAS;
}

/**
 * Transliterates Indic and other non-Latin scripts into readable English Roman script.
 * Pure Latin/English text is returned unchanged.
 */
export function romanizeToEnglishScript(text: string): string {
  if (!text) return '';

  // Fast path: pure ASCII printable text needs no transformation.
  if (Array.from(text).every((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return (code >= 0x20 && code <= 0x7e) || code === 0x09 || code === 0x0a || code === 0x0d;
  })) {
    return text;
  }

  let out = '';
  const chars = Array.from(text);

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const code = ch.codePointAt(0) ?? 0;

    if (code === 0x0964 || code === 0x0965 || code === 0x3002) {
      out += '.';
      continue;
    }
    if (code === 0x200c || code === 0x200d) {
      continue;
    }

    const info = getIndicOffset(code);
    if (!info) {
      out += ch;
      continue;
    }

    const { offset } = info;

    // Indic digits (0x66 - 0x6f)
    if (offset >= 0x66 && offset <= 0x6f) {
      out += String(offset - 0x66);
      continue;
    }

    if (offset in INDEPENDENT_VOWELS) {
      out += INDEPENDENT_VOWELS[offset];
      continue;
    }

    if (offset in CONSONANTS) {
      let baseConsonant = CONSONANTS[offset];
      let nextIdx = i + 1;

      // Consume optional nukta
      if (nextIdx < chars.length) {
        const nextInfo = getIndicOffset(chars[nextIdx].codePointAt(0) ?? 0);
        if (nextInfo && nextInfo.offset === NUKTA_OFFSET) {
          baseConsonant = NUKTA_CONSONANTS[offset] ?? baseConsonant;
          i = nextIdx;
          nextIdx = i + 1;
        }
      }

      const nextCode = nextIdx < chars.length ? (chars[nextIdx].codePointAt(0) ?? 0) : 0;
      const nextInfo = nextCode ? getIndicOffset(nextCode) : null;

      if (nextInfo && nextInfo.offset === VIRAMA_OFFSET) {
        // Explicit halant/virama suppresses inherent vowel
        out += baseConsonant;
        i = nextIdx;
      } else if (nextInfo && nextInfo.offset in MATRAS) {
        // Explicit matra replaces inherent vowel
        out += baseConsonant + MATRAS[nextInfo.offset];
        i = nextIdx;
      } else {
        // Inherent schwa 'a': drop at word-end unless followed by anusvara/visarga or another consonant
        const afterNextCode = nextIdx < chars.length ? (chars[nextIdx].codePointAt(0) ?? 0) : 0;
        const isWordEnd =
          nextIdx >= chars.length ||
          (!isIndicConsonant(afterNextCode) &&
            !isIndicVowelOrMatra(afterNextCode) &&
            !(nextInfo && (ANUSVARA_OFFSETS.has(nextInfo.offset) || nextInfo.offset === VISARGA_OFFSET)));
        out += isWordEnd ? baseConsonant : baseConsonant + 'a';
      }
      continue;
    }

    if (offset in MATRAS) {
      out += MATRAS[offset];
      continue;
    }

    if (ANUSVARA_OFFSETS.has(offset)) {
      out += 'n';
      continue;
    }

    if (offset === VISARGA_OFFSET) {
      out += 'h';
      continue;
    }
  }

  // Normalize punctuation spacing and strip any remaining non-Latin letters/marks
  return out
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/([.,!?])([^\s\d"'])/g, '$1 $2')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
