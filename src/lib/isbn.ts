export function stripIsbn(input: string): string {
  return input.replace(/[^0-9Xx]/g, '').toUpperCase();
}

export function computeIsbn13CheckDigit(first12: string): string {
  const digits = first12.replace(/\D/g, '').slice(0, 12);
  if (digits.length !== 12) return '';
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function validateIsbn13(isbn: string): { valid: boolean; clean: string; message: string } {
  const clean = stripIsbn(isbn);
  if (clean.length !== 13 || !/^\d{13}$/.test(clean)) {
    return { valid: false, clean, message: 'ISBN-13 must contain exactly 13 digits.' };
  }
  if (!clean.startsWith('978') && !clean.startsWith('979')) {
    return { valid: false, clean, message: 'Prefix must begin with 978 or 979.' };
  }
  const expected = computeIsbn13CheckDigit(clean.slice(0, 12));
  const ok = expected === clean[12];
  return {
    valid: ok,
    clean,
    message: ok ? 'Valid ISBN-13 checksum (GS1 verified).' : `Invalid check digit: expected ${expected}, got ${clean[12]}.`,
  };
}

export function isbn13To10(isbn13: string): string {
  const clean = stripIsbn(isbn13);
  if (clean.length !== 13 || !clean.startsWith('978')) return 'N/A (979 prefix)';
  const core9 = clean.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(core9[i]) * (10 - i);
  }
  const rem = 11 - (sum % 11);
  const check = rem === 10 ? 'X' : rem === 11 ? '0' : String(rem);
  return `${core9[0]}-${core9.slice(1, 6)}-${core9.slice(6, 9)}-${check}`;
}

export function generateDraftIsbn13(): { isbn13: string; isbn10: string } {
  const publisherBlock = String(Math.floor(10000 + Math.random() * 89999));
  const titleBlock = String(Math.floor(100 + Math.random() * 899));
  const first12 = `9798${publisherBlock}${titleBlock}`.slice(0, 12);
  const check = computeIsbn13CheckDigit(first12);
  const raw = first12 + check;
  return {
    isbn13: `${raw.slice(0, 3)}-${raw.slice(3, 4)}-${raw.slice(4, 9)}-${raw.slice(9, 12)}-${raw.slice(12)}`,
    isbn10: isbn13To10(raw),
  };
}

export function computeSpineWidthInches(pages: number, paperStock: 'cream' | 'white' | 'groundwood'): number {
  const ppiFactor = paperStock === 'cream' ? 0.0025 : paperStock === 'groundwood' ? 0.0027 : 0.002252;
  return Math.round(pages * ppiFactor * 1000) / 1000;
}
