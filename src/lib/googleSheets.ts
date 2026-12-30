import type { Book, BookFormat, GoogleSheetConfig } from '../types.ts';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const BOOK_SHEET_HEADERS = [
  'Book ID',
  'Title',
  'Subtitle',
  'Author',
  'Category',
  'Price (UGX)',
  'Compare At Price (UGX)',
  'Format',
  'Pages',
  'Language',
  'ISBN',
  'Published Year',
  'Featured',
  'Bestseller',
  'New Arrival',
  'Own Publication',
  'Summary',
  'Description',
  'Preview Excerpt',
  'Hard Copy Enabled',
  'Hard Copy Price (UGX)',
  'Hard Copy Stock',
  'Has PDF',
  'Downloads',
  'Last Updated',
] as const;

export interface SheetBookRow {
  rowNumber: number;
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  category: string;
  priceUgx?: number;
  priceRaw?: string;
  compareAtPriceUgx?: number | null;
  format?: BookFormat;
  formatRaw?: string;
  pages?: number;
  language?: string;
  isbn?: string;
  publishedYear?: number;
  featured?: boolean;
  bestseller?: boolean;
  newArrival?: boolean;
  isOwnPublication?: boolean;
  summary?: string;
  description?: string;
  previewExcerpt?: string;
  hardCopyEnabled?: boolean;
  hardCopyPriceUgx?: number | null;
  hardCopyPriceRaw?: string;
  hardCopyStock?: number | null;
}

export interface SheetFieldChange {
  field: keyof SheetBookRow;
  label: string;
  before: string;
  after: string;
}

export interface SheetUpdateProposal {
  id: string;
  title: string;
  rowNumber: number;
  changes: SheetFieldChange[];
  payload: Record<string, unknown>;
}

export interface SheetCreateProposal {
  rowNumber: number;
  title: string;
  author: string;
  category: string;
  priceUgx: number;
  payload: Record<string, unknown>;
}

export interface SheetDiffResult {
  updates: SheetUpdateProposal[];
  creates: SheetCreateProposal[];
  warnings: string[];
  unchangedCount: number;
}

export class SheetsAuthError extends Error {
  constructor(message = 'Your Google Sheets session expired. Please reconnect Google Sheets.') {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})/.exec(trimmed);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{10,120}$/.test(trimmed)) return trimmed;
  return null;
}

function quoteSheetTab(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

async function sheetsRequest<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${SHEETS_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401 || res.status === 403) {
    const text = await res.text().catch(() => '');
    let msg = '';
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string; status?: string } };
      msg = parsed.error?.message || '';
    } catch {
      msg = '';
    }
    if (res.status === 401 || /invalid authentication|token|insufficient.*scope/i.test(msg)) {
      throw new SheetsAuthError(
        'Google Sheets access expired or needs permission. Please click Connect Google Sheets to continue.'
      );
    }
    throw new Error(msg || 'You do not have permission to edit this spreadsheet.');
  }

  const text = await res.text().catch(() => '');
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errMsg =
      data &&
      typeof data === 'object' &&
      'error' in data &&
      (data as { error?: { message?: string } }).error?.message
        ? String((data as { error?: { message?: string } }).error?.message)
        : `Google Sheets request failed (${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

interface SpreadsheetMetadataResponse {
  spreadsheetId: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: { properties?: { sheetId?: number; title?: string; index?: number } }[];
}

export async function fetchSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string,
  preferredSheetName?: string
): Promise<{ spreadsheetId: string; title: string; sheetName: string; sheetId: number; url: string }> {
  const safeId = extractSpreadsheetId(spreadsheetId);
  if (!safeId) {
    throw new Error('Please paste a valid Google Sheets link or spreadsheet ID.');
  }
  const meta = await sheetsRequest<SpreadsheetMetadataResponse>(
    accessToken,
    `/${encodeURIComponent(safeId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index)`
  );
  const sheetList = meta.sheets || [];
  if (sheetList.length === 0) {
    throw new Error('This spreadsheet does not contain any sheet tabs.');
  }
  const matched =
    (preferredSheetName
      ? sheetList.find((s) => s.properties?.title === preferredSheetName)
      : undefined) ||
    sheetList.find((s) => s.properties?.title?.toLowerCase() === 'books') ||
    sheetList[0];

  const title = meta.properties?.title || 'Wisdom Book Store Catalog';
  const sheetName = matched.properties?.title || 'Books';
  const sheetId = Number(matched.properties?.sheetId || 0);
  const url = meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${safeId}/edit`;
  return { spreadsheetId: meta.spreadsheetId || safeId, title, sheetName, sheetId, url };
}

function bookToRow(book: Book): (string | number | boolean)[] {
  return [
    book.id,
    book.title,
    book.subtitle || '',
    book.author,
    book.category,
    book.priceUgx,
    book.compareAtPriceUgx ?? '',
    book.format,
    book.pages,
    book.language || 'English',
    book.isbn || '',
    book.publishedYear,
    Boolean(book.featured),
    Boolean(book.bestseller),
    Boolean(book.newArrival),
    Boolean(book.isOwnPublication),
    book.summary || '',
    book.description || '',
    book.previewExcerpt || '',
    Boolean(book.hardCopyEnabled),
    book.hardCopyPriceUgx ?? '',
    typeof book.hardCopyStock === 'number' && Number.isFinite(book.hardCopyStock)
      ? book.hardCopyStock
      : '',
    Boolean(book.hasPdf),
    book.downloadCount ?? 0,
    book.updatedAt || '',
  ];
}

async function applyCatalogFormatting(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowCount: number
): Promise<void> {
  const columnWidths = [
    190, // Book ID
    260, // Title
    200, // Subtitle
    160, // Author
    190, // Category
    120, // Price (UGX)
    140, // Compare At Price
    125, // Format
    80,  // Pages
    110, // Language
    130, // ISBN
    110, // Published Year
    90,  // Featured
    95,  // Bestseller
    100, // New Arrival
    115, // Own Publication
    260, // Summary
    320, // Description
    260, // Preview Excerpt
    130, // Hard Copy Enabled
    150, // Hard Copy Price (UGX)
    125, // Hard Copy Stock
    90,  // Has PDF
    95,  // Downloads
    170, // Last Updated
  ];

  const requests: Record<string, unknown>[] = [
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: BOOK_SHEET_HEADERS.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 11 / 255, green: 31 / 255, blue: 58 / 255 },
            textFormat: {
              bold: true,
              foregroundColor: { red: 1, green: 1, blue: 1 },
              fontSize: 10,
            },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'CLIP',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
      },
    },
    // Subtle gold tint for read-only trailing columns header
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 22,
          endColumnIndex: BOOK_SHEET_HEADERS.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 56 / 255, green: 69 / 255, blue: 92 / 255 },
          },
        },
        fields: 'userEnteredFormat.backgroundColor',
      },
    },
    // Format dropdown validation for Format column (index 7)
    {
      setDataValidation: {
        range: {
          sheetId,
          startRowIndex: 1,
          endRowIndex: Math.max(50, rowCount + 25),
          startColumnIndex: 7,
          endColumnIndex: 8,
        },
        rule: {
          condition: {
            type: 'ONE_OF_LIST',
            values: [
              { userEnteredValue: 'Digital PDF' },
              { userEnteredValue: 'Print & PDF' },
            ],
          },
          showCustomUi: true,
          strict: false,
        },
      },
    },
    // Number formatting for Price columns (indices 5 & 6)
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 1,
          endRowIndex: Math.max(50, rowCount + 25),
          startColumnIndex: 5,
          endColumnIndex: 7,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
          },
        },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    // Header row height
    {
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'ROWS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: { pixelSize: 36 },
        fields: 'pixelSize',
      },
    },
  ];

  columnWidths.forEach((px, idx) => {
    requests.push({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: idx,
          endIndex: idx + 1,
        },
        properties: { pixelSize: px },
        fields: 'pixelSize',
      },
    });
  });

  // Don't fail sync if cosmetic formatting is rejected by sheet permissions/version
  await sheetsRequest(accessToken, `/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests }),
  }).catch(() => {});
}

export async function createBooksSpreadsheet(
  accessToken: string,
  storeName: string,
  books: Book[]
): Promise<GoogleSheetConfig> {
  const title = `${storeName || 'Wisdom Book Store'} - Books Catalog`;
  const sheetName = 'Books';

  const created = await sheetsRequest<SpreadsheetMetadataResponse>(accessToken, '', {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: sheetName,
            gridProperties: {
              rowCount: Math.max(100, books.length + 30),
              columnCount: BOOK_SHEET_HEADERS.length,
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const sheetId = Number(created.sheets?.[0]?.properties?.sheetId || 0);
  const url = created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  const values = [Array.from(BOOK_SHEET_HEADERS), ...books.map(bookToRow)];
  const range = `${quoteSheetTab(sheetName)}!A1:Y${values.length}`;

  await sheetsRequest(
    accessToken,
    `/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ range, majorDimension: 'ROWS', values }),
    }
  );

  await applyCatalogFormatting(accessToken, spreadsheetId, sheetId, books.length + 1);

  return {
    spreadsheetId,
    title,
    sheetName,
    url,
    lastSyncedAt: new Date().toISOString(),
    lastDirection: 'create',
  };
}

export async function pushBooksToSheet(
  accessToken: string,
  config: GoogleSheetConfig,
  books: Book[]
): Promise<GoogleSheetConfig> {
  // Always resolve real tab metadata instead of assuming Sheet1
  const meta = await fetchSpreadsheetMeta(accessToken, config.spreadsheetId, config.sheetName);
  const values = [Array.from(BOOK_SHEET_HEADERS), ...books.map(bookToRow)];
  const tab = quoteSheetTab(meta.sheetName);

  // Clear old rows first so removed books don't linger
  await sheetsRequest(
    accessToken,
    `/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(`${tab}!A1:Y1000`)}:clear`,
    { method: 'POST', body: JSON.stringify({}) }
  );

  const range = `${tab}!A1:Y${values.length}`;
  await sheetsRequest(
    accessToken,
    `/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ range, majorDimension: 'ROWS', values }),
    }
  );

  await applyCatalogFormatting(accessToken, meta.spreadsheetId, meta.sheetId, books.length + 1);

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.title,
    sheetName: meta.sheetName,
    url: meta.url,
    lastSyncedAt: new Date().toISOString(),
    lastDirection: 'push',
  };
}

function parseBoolCell(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim().toLowerCase();
  if (!s) return undefined;
  if (['true', 'yes', 'y', '1', 'on'].includes(s)) return true;
  if (['false', 'no', 'n', '0', 'off'].includes(s)) return false;
  return undefined;
}

function parseNumberCell(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val === undefined || val === null) return undefined;
  const cleaned = String(val)
    .replace(/ugx|ush|,/gi, '')
    .trim();
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export async function pullBooksFromSheet(
  accessToken: string,
  config: GoogleSheetConfig
): Promise<{ rows: SheetBookRow[]; meta: GoogleSheetConfig }> {
  const meta = await fetchSpreadsheetMeta(accessToken, config.spreadsheetId, config.sheetName);
  const range = `${quoteSheetTab(meta.sheetName)}!A1:Y1000`;

  const res = await sheetsRequest<{ values?: unknown[][] }>(
    accessToken,
    `/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`
  );

  const rawRows = res.values || [];
  if (rawRows.length === 0) {
    throw new Error('This spreadsheet is empty. Push your books to the sheet first.');
  }

  const headerRow = rawRows[0].map((cell) => normalizeHeader(String(cell || '')));
  const findCol = (...candidates: string[]): number => {
    for (const c of candidates) {
      const target = normalizeHeader(c);
      const idx = headerRow.indexOf(target);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const col = {
    id: findCol('book id', 'id'),
    title: findCol('title', 'book title', 'name'),
    subtitle: findCol('subtitle', 'sub title'),
    author: findCol('author'),
    category: findCol('category'),
    priceUgx: findCol('price ugx', 'price'),
    compareAtPriceUgx: findCol('compare at price ugx', 'compare at price', 'old price'),
    format: findCol('format'),
    pages: findCol('pages', 'page count'),
    language: findCol('language'),
    isbn: findCol('isbn'),
    publishedYear: findCol('published year', 'year'),
    featured: findCol('featured'),
    bestseller: findCol('bestseller', 'best seller'),
    newArrival: findCol('new arrival', 'new'),
    isOwnPublication: findCol('own publication', 'is own publication'),
    summary: findCol('summary'),
    description: findCol('description'),
    previewExcerpt: findCol('preview excerpt', 'excerpt'),
    hardCopyEnabled: findCol('hard copy enabled', 'hard copy', 'print available'),
    hardCopyPriceUgx: findCol('hard copy price ugx', 'hard copy price', 'print price ugx', 'print price'),
    hardCopyStock: findCol('hard copy stock', 'print stock', 'stock'),
  };

  if (col.title === -1) {
    throw new Error(
      'Could not find a "Title" column in Row 1. Please keep the column headers from the template.'
    );
  }

  const cellAt = (row: unknown[], idx: number): unknown => (idx >= 0 ? row[idx] : undefined);
  const strAt = (row: unknown[], idx: number): string => {
    const v = cellAt(row, idx);
    return v === undefined || v === null ? '' : String(v).trim();
  };

  const rows: SheetBookRow[] = [];
  for (let i = 1; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!r || r.every((c) => c === undefined || c === null || String(c).trim() === '')) {
      continue;
    }
    const rawFormat = strAt(r, col.format);
    let format: BookFormat | undefined;
    if (rawFormat) {
      const fLow = rawFormat.toLowerCase();
      if (fLow.includes('print') && fLow.includes('pdf')) format = 'Print & PDF';
      else if (fLow === 'print' || fLow === 'both') format = 'Print & PDF';
      else if (fLow.includes('digital') || fLow === 'pdf' || fLow === 'ebook') format = 'Digital PDF';
    }

    const rawCompare = strAt(r, col.compareAtPriceUgx);
    const parsedCompare = parseNumberCell(cellAt(r, col.compareAtPriceUgx));

    rows.push({
      rowNumber: i + 1,
      id: strAt(r, col.id),
      title: strAt(r, col.title),
      subtitle: col.subtitle >= 0 ? strAt(r, col.subtitle) : undefined,
      author: strAt(r, col.author),
      category: strAt(r, col.category),
      priceUgx: col.priceUgx >= 0 ? parseNumberCell(cellAt(r, col.priceUgx)) : undefined,
      priceRaw: col.priceUgx >= 0 ? strAt(r, col.priceUgx) : undefined,
      compareAtPriceUgx:
        col.compareAtPriceUgx >= 0
          ? rawCompare === ''
            ? null
            : parsedCompare !== undefined && parsedCompare > 0
            ? Math.round(parsedCompare)
            : undefined
          : undefined,
      format,
      formatRaw: rawFormat,
      pages: col.pages >= 0 ? parseNumberCell(cellAt(r, col.pages)) : undefined,
      language: col.language >= 0 ? strAt(r, col.language) : undefined,
      isbn: col.isbn >= 0 ? strAt(r, col.isbn) : undefined,
      publishedYear:
        col.publishedYear >= 0 ? parseNumberCell(cellAt(r, col.publishedYear)) : undefined,
      featured: col.featured >= 0 ? parseBoolCell(cellAt(r, col.featured)) : undefined,
      bestseller: col.bestseller >= 0 ? parseBoolCell(cellAt(r, col.bestseller)) : undefined,
      newArrival: col.newArrival >= 0 ? parseBoolCell(cellAt(r, col.newArrival)) : undefined,
      isOwnPublication:
        col.isOwnPublication >= 0 ? parseBoolCell(cellAt(r, col.isOwnPublication)) : undefined,
      summary: col.summary >= 0 ? strAt(r, col.summary) : undefined,
      description: col.description >= 0 ? strAt(r, col.description) : undefined,
      previewExcerpt: col.previewExcerpt >= 0 ? strAt(r, col.previewExcerpt) : undefined,
      hardCopyEnabled:
        col.hardCopyEnabled >= 0 ? parseBoolCell(cellAt(r, col.hardCopyEnabled)) : undefined,
      hardCopyPriceUgx:
        col.hardCopyPriceUgx >= 0
          ? strAt(r, col.hardCopyPriceUgx) === ''
            ? null
            : (() => {
                const n = parseNumberCell(cellAt(r, col.hardCopyPriceUgx));
                return n !== undefined && n > 0 ? Math.round(n) : undefined;
              })()
          : undefined,
      hardCopyPriceRaw: col.hardCopyPriceUgx >= 0 ? strAt(r, col.hardCopyPriceUgx) : undefined,
      hardCopyStock:
        col.hardCopyStock >= 0
          ? strAt(r, col.hardCopyStock) === ''
            ? null
            : (() => {
                const n = parseNumberCell(cellAt(r, col.hardCopyStock));
                return n !== undefined && n >= 0 ? Math.round(n) : undefined;
              })()
          : undefined,
    });
  }

  return {
    rows,
    meta: {
      spreadsheetId: meta.spreadsheetId,
      title: meta.title,
      sheetName: meta.sheetName,
      url: meta.url,
      lastSyncedAt: config.lastSyncedAt,
      lastDirection: config.lastDirection,
    },
  };
}

function truncatePreview(val: string, max = 60): string {
  if (!val) return '(empty)';
  return val.length > max ? `${val.slice(0, max)}…` : val;
}

export function computeSheetDiff(
  localBooks: Book[],
  sheetRows: SheetBookRow[],
  validCategories: string[]
): SheetDiffResult {
  const byId = new Map<string, Book>();
  localBooks.forEach((b) => byId.set(b.id, b));
  const categoryByLower = new Map<string, string>();
  validCategories.forEach((c) => categoryByLower.set(c.trim().toLowerCase(), c));

  const seenIds = new Set<string>();
  const updates: SheetUpdateProposal[] = [];
  const creates: SheetCreateProposal[] = [];
  const warnings: string[] = [];
  let unchangedCount = 0;

  for (const row of sheetRows) {
    if (row.id && seenIds.has(row.id)) {
      warnings.push(`Row ${row.rowNumber}: Duplicate Book ID "${row.id}" skipped.`);
      continue;
    }
    if (row.id) seenIds.add(row.id);

    const existing = row.id ? byId.get(row.id) : undefined;
    if (existing) {
      const changes: SheetFieldChange[] = [];
      const payload: Record<string, unknown> = { id: existing.id };

      if (row.title && row.title !== existing.title) {
        changes.push({ field: 'title', label: 'Title', before: existing.title, after: row.title });
        payload.title = row.title;
      }
      if (row.subtitle !== undefined && row.subtitle !== (existing.subtitle || '')) {
        changes.push({
          field: 'subtitle',
          label: 'Subtitle',
          before: truncatePreview(existing.subtitle || ''),
          after: truncatePreview(row.subtitle),
        });
        payload.subtitle = row.subtitle;
      }
      if (row.author && row.author !== existing.author) {
        changes.push({ field: 'author', label: 'Author', before: existing.author, after: row.author });
        payload.author = row.author;
      }
      if (row.category) {
        const matchedCat = categoryByLower.get(row.category.trim().toLowerCase());
        if (!matchedCat) {
          warnings.push(
            `Row ${row.rowNumber} ("${existing.title}"): Unknown category "${row.category}" — category left unchanged.`
          );
        } else if (matchedCat !== existing.category) {
          changes.push({
            field: 'category',
            label: 'Category',
            before: existing.category,
            after: matchedCat,
          });
          payload.category = matchedCat;
        }
      }
      if (row.priceUgx !== undefined) {
        const rounded = Math.round(row.priceUgx);
        if (rounded < 1000) {
          warnings.push(
            `Row ${row.rowNumber} ("${existing.title}"): Price "${row.priceRaw}" must be at least UGX 1,000 — price left unchanged.`
          );
        } else if (rounded !== existing.priceUgx) {
          changes.push({
            field: 'priceUgx',
            label: 'Price (UGX)',
            before: existing.priceUgx.toLocaleString(),
            after: rounded.toLocaleString(),
          });
          payload.priceUgx = rounded;
        }
      }
      if (row.compareAtPriceUgx !== undefined) {
        const prev = existing.compareAtPriceUgx ?? null;
        if (row.compareAtPriceUgx !== prev) {
          changes.push({
            field: 'compareAtPriceUgx',
            label: 'Compare At Price',
            before: prev ? prev.toLocaleString() : '(none)',
            after: row.compareAtPriceUgx ? row.compareAtPriceUgx.toLocaleString() : '(none)',
          });
          payload.compareAtPriceUgx = row.compareAtPriceUgx;
        }
      }
      if (row.format) {
        if (row.format !== existing.format) {
          changes.push({ field: 'format', label: 'Format', before: existing.format, after: row.format });
          payload.format = row.format;
        }
      } else if (row.formatRaw) {
        warnings.push(
          `Row ${row.rowNumber} ("${existing.title}"): Unrecognized format "${row.formatRaw}" — use "Digital PDF" or "Print & PDF".`
        );
      }
      if (row.pages !== undefined) {
        const pg = Math.round(row.pages);
        if (pg >= 1 && pg <= 10000 && pg !== existing.pages) {
          changes.push({
            field: 'pages',
            label: 'Pages',
            before: String(existing.pages),
            after: String(pg),
          });
          payload.pages = pg;
        }
      }
      if (row.language && row.language !== existing.language) {
        changes.push({
          field: 'language',
          label: 'Language',
          before: existing.language,
          after: row.language,
        });
        payload.language = row.language;
      }
      if (row.isbn !== undefined && row.isbn !== (existing.isbn || '')) {
        changes.push({
          field: 'isbn',
          label: 'ISBN',
          before: existing.isbn || '(empty)',
          after: row.isbn || '(empty)',
        });
        payload.isbn = row.isbn;
      }
      if (row.publishedYear !== undefined) {
        const yr = Math.round(row.publishedYear);
        if (yr >= 1900 && yr <= 2035 && yr !== existing.publishedYear) {
          changes.push({
            field: 'publishedYear',
            label: 'Published Year',
            before: String(existing.publishedYear),
            after: String(yr),
          });
          payload.publishedYear = yr;
        }
      }
      for (const [key, label] of [
        ['featured', 'Featured'],
        ['bestseller', 'Bestseller'],
        ['newArrival', 'New Arrival'],
        ['isOwnPublication', 'Own Publication'],
      ] as const) {
        if (row[key] !== undefined && row[key] !== Boolean(existing[key])) {
          changes.push({
            field: key,
            label,
            before: Boolean(existing[key]) ? 'Yes' : 'No',
            after: row[key] ? 'Yes' : 'No',
          });
          payload[key] = row[key];
        }
      }
      if (row.summary !== undefined && row.summary !== (existing.summary || '')) {
        changes.push({
          field: 'summary',
          label: 'Summary',
          before: truncatePreview(existing.summary || ''),
          after: truncatePreview(row.summary),
        });
        payload.summary = row.summary;
      }
      if (row.description !== undefined && row.description !== (existing.description || '')) {
        changes.push({
          field: 'description',
          label: 'Description',
          before: truncatePreview(existing.description || ''),
          after: truncatePreview(row.description),
        });
        payload.description = row.description;
      }
      if (
        row.previewExcerpt !== undefined &&
        row.previewExcerpt !== (existing.previewExcerpt || '')
      ) {
        changes.push({
          field: 'previewExcerpt',
          label: 'Preview Excerpt',
          before: truncatePreview(existing.previewExcerpt || ''),
          after: truncatePreview(row.previewExcerpt),
        });
        payload.previewExcerpt = row.previewExcerpt;
      }
      if (
        row.hardCopyEnabled !== undefined &&
        row.hardCopyEnabled !== Boolean(existing.hardCopyEnabled)
      ) {
        changes.push({
          field: 'hardCopyEnabled',
          label: 'Hard Copy Enabled',
          before: Boolean(existing.hardCopyEnabled) ? 'Yes' : 'No',
          after: row.hardCopyEnabled ? 'Yes' : 'No',
        });
        payload.hardCopyEnabled = row.hardCopyEnabled;
      }
      if (row.hardCopyPriceUgx !== undefined) {
        const prev = existing.hardCopyPriceUgx ?? null;
        if (row.hardCopyPriceUgx !== null && row.hardCopyPriceUgx < 1000) {
          warnings.push(
            `Row ${row.rowNumber} ("${existing.title}"): Hard Copy Price "${row.hardCopyPriceRaw}" must be at least UGX 1,000 — left unchanged.`
          );
        } else if (row.hardCopyPriceUgx !== prev) {
          changes.push({
            field: 'hardCopyPriceUgx',
            label: 'Hard Copy Price (UGX)',
            before: prev ? prev.toLocaleString() : '(none)',
            after: row.hardCopyPriceUgx ? row.hardCopyPriceUgx.toLocaleString() : '(none)',
          });
          payload.hardCopyPriceUgx = row.hardCopyPriceUgx;
        }
      }
      if (row.hardCopyStock !== undefined) {
        const prev =
          typeof existing.hardCopyStock === 'number' && Number.isFinite(existing.hardCopyStock)
            ? existing.hardCopyStock
            : null;
        if (row.hardCopyStock !== prev) {
          changes.push({
            field: 'hardCopyStock',
            label: 'Hard Copy Stock',
            before: prev !== null ? String(prev) : '(unlimited)',
            after: row.hardCopyStock !== null ? String(row.hardCopyStock) : '(unlimited)',
          });
          payload.hardCopyStock = row.hardCopyStock;
        }
      }

      if (changes.length > 0) {
        updates.push({
          id: existing.id,
          title: row.title || existing.title,
          rowNumber: row.rowNumber,
          changes,
          payload,
        });
      } else {
        unchangedCount++;
      }
    } else {
      // New book row added in the spreadsheet
      if (!row.title) {
        warnings.push(`Row ${row.rowNumber}: Missing Book Title — skipped.`);
        continue;
      }
      if (!row.author) {
        warnings.push(`Row ${row.rowNumber} ("${row.title}"): Missing Author — skipped.`);
        continue;
      }
      const price = row.priceUgx !== undefined ? Math.round(row.priceUgx) : 0;
      if (price < 1000) {
        warnings.push(
          `Row ${row.rowNumber} ("${row.title}"): New book needs a price of at least UGX 1,000 — skipped.`
        );
        continue;
      }
      const matchedCat =
        (row.category && categoryByLower.get(row.category.trim().toLowerCase())) ||
        validCategories[0] ||
        'Digital E-books';
      if (row.category && !categoryByLower.has(row.category.trim().toLowerCase())) {
        warnings.push(
          `Row ${row.rowNumber} ("${row.title}"): Unknown category "${row.category}" — will use "${matchedCat}".`
        );
      }

      creates.push({
        rowNumber: row.rowNumber,
        title: row.title,
        author: row.author,
        category: matchedCat,
        priceUgx: price,
        payload: {
          title: row.title,
          subtitle: row.subtitle || undefined,
          author: row.author,
          category: matchedCat,
          priceUgx: price,
          compareAtPriceUgx: row.compareAtPriceUgx ?? null,
          format: row.format || 'Digital PDF',
          pages: row.pages && row.pages >= 1 ? Math.round(row.pages) : 100,
          language: row.language || 'English',
          isbn: row.isbn || undefined,
          publishedYear:
            row.publishedYear && row.publishedYear >= 1900 && row.publishedYear <= 2035
              ? Math.round(row.publishedYear)
              : new Date().getFullYear(),
          featured: Boolean(row.featured),
          bestseller: Boolean(row.bestseller),
          newArrival: row.newArrival !== undefined ? Boolean(row.newArrival) : true,
          isOwnPublication: Boolean(row.isOwnPublication),
          summary: row.summary || `${row.title} by ${row.author}.`,
          description: row.description || row.summary || `${row.title} by ${row.author}.`,
          previewExcerpt: row.previewExcerpt || '',
          hardCopyEnabled: Boolean(
            row.hardCopyEnabled && typeof row.hardCopyPriceUgx === 'number' && row.hardCopyPriceUgx >= 1000
          ),
          hardCopyPriceUgx:
            typeof row.hardCopyPriceUgx === 'number' && row.hardCopyPriceUgx >= 1000
              ? row.hardCopyPriceUgx
              : null,
          hardCopyStock:
            typeof row.hardCopyStock === 'number' && row.hardCopyStock >= 0
              ? row.hardCopyStock
              : null,
        },
      });
    }
  }

  return { updates, creates, warnings, unchangedCount };
}
