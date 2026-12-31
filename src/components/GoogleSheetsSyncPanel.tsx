import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Unlink,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  clearSheetsAccessToken,
  connectGoogleSheets,
  getSheetsAccessToken,
} from '../lib/firebase.ts';
import { syncBookDoc } from '../lib/firestoreSync.ts';
import {
  computeSheetDiff,
  createBooksSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetMeta,
  pullBooksFromSheet,
  pushBooksToSheet,
  SheetsAuthError,
  type SheetDiffResult,
} from '../lib/googleSheets.ts';
import type { Book, GoogleSheetConfig } from '../types.ts';

interface GoogleSheetsSyncPanelProps {
  user: User;
  storeName: string;
  books: Book[];
  categories: string[];
  googleSheet: GoogleSheetConfig | null;
  onSheetConfigChange: (config: GoogleSheetConfig | null) => void;
  onBooksUpdated: () => Promise<void> | void;
}

function formatSyncTime(iso?: string): string {
  if (!iso) return 'Not synced yet';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Not synced yet';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function GoogleIcon() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GoogleSheetsSyncPanel({
  user,
  storeName,
  books,
  categories,
  googleSheet,
  onSheetConfigChange,
  onBooksUpdated,
}: GoogleSheetsSyncPanelProps) {
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getSheetsAccessToken()));
  const [connecting, setConnecting] = useState(false);
  const [busyAction, setBusyAction] = useState<
    'idle' | 'create' | 'link' | 'push' | 'preview' | 'apply' | 'unlink'
  >('idle');
  const [linkInput, setLinkInput] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Explicit confirmation modals (mandatory before modifying user spreadsheet or store books)
  const [showPushConfirm, setShowPushConfirm] = useState(false);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState(false);
  const [pendingPull, setPendingPull] = useState<{
    meta: GoogleSheetConfig;
    diff: SheetDiffResult;
  } | null>(null);

  useEffect(() => {
    setHasToken(Boolean(getSheetsAccessToken()));
  }, [user]);

  const ensureToken = async (): Promise<string> => {
    const existing = getSheetsAccessToken();
    if (existing) return existing;
    setConnecting(true);
    try {
      const { accessToken } = await connectGoogleSheets();
      setHasToken(true);
      return accessToken;
    } finally {
      setConnecting(false);
    }
  };

  const handleConnect = async () => {
    setStatus(null);
    setConnecting(true);
    try {
      await connectGoogleSheets();
      setHasToken(true);
      setStatus({
        type: 'success',
        message: 'Google Sheets connected for this session. You can now create, sync, or pull book edits.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Google Sheets connection was cancelled or blocked. Please allow pop-ups and try again.',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleSheetsError = (err: unknown, fallback: string) => {
    if (err instanceof SheetsAuthError) {
      clearSheetsAccessToken();
      setHasToken(false);
      setStatus({ type: 'error', message: err.message });
      return;
    }
    setStatus({
      type: 'error',
      message: err instanceof Error ? err.message : fallback,
    });
  };

  const saveSheetConfigToServer = async (config: GoogleSheetConfig | null) => {
    const res = await apiFetch<{ googleSheet: GoogleSheetConfig | null }>(
      '/api/admin/google-sheet',
      {
        method: 'PUT',
        body: JSON.stringify(config === null ? { googleSheet: null } : config),
      },
      true
    );
    onSheetConfigChange(res.googleSheet);
    return res.googleSheet;
  };

  const handleCreateSpreadsheet = async () => {
    setStatus(null);
    setBusyAction('create');
    try {
      const token = await ensureToken();
      const created = await createBooksSpreadsheet(token, storeName, books);
      await saveSheetConfigToServer(created);
      setStatus({
        type: 'success',
        message: `Created "${created.title}" with ${books.length} ${
          books.length === 1 ? 'book' : 'books'
        }. Click "Open Spreadsheet" to view or edit your catalog.`,
      });
    } catch (err) {
      handleSheetsError(err, 'Could not create the Google Spreadsheet.');
    } finally {
      setBusyAction('idle');
    }
  };

  const handleLinkExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const id = extractSpreadsheetId(linkInput);
    if (!id) {
      setStatus({
        type: 'error',
        message: 'Please paste a valid Google Sheets link or spreadsheet ID.',
      });
      return;
    }
    setBusyAction('link');
    try {
      const token = await ensureToken();
      const meta = await fetchSpreadsheetMeta(token, id);
      const saved = await saveSheetConfigToServer({
        spreadsheetId: meta.spreadsheetId,
        title: meta.title,
        sheetName: meta.sheetName,
        url: meta.url,
        lastSyncedAt: googleSheet?.lastSyncedAt,
      });
      setLinkInput('');
      setStatus({
        type: 'success',
        message: `Linked "${saved?.title || meta.title}" (tab: ${meta.sheetName}). You can now sync website books to it or pull edits from it.`,
      });
    } catch (err) {
      handleSheetsError(err, 'Could not connect to that spreadsheet. Make sure your account has edit access.');
    } finally {
      setBusyAction('idle');
    }
  };

  const handleConfirmPush = async () => {
    if (!googleSheet) return;
    setShowPushConfirm(false);
    setStatus(null);
    setBusyAction('push');
    try {
      const token = await ensureToken();
      const updated = await pushBooksToSheet(token, googleSheet, books);
      await saveSheetConfigToServer(updated);
      setStatus({
        type: 'success',
        message: `Synced ${books.length} ${books.length === 1 ? 'book' : 'books'} to "${updated.title}".`,
      });
    } catch (err) {
      handleSheetsError(err, 'Failed to push books to Google Sheets.');
    } finally {
      setBusyAction('idle');
    }
  };

  const handlePreviewPull = async () => {
    if (!googleSheet) return;
    setStatus(null);
    setBusyAction('preview');
    try {
      const token = await ensureToken();
      const { rows, meta } = await pullBooksFromSheet(token, googleSheet);
      const diff = computeSheetDiff(books, rows, categories);
      if (diff.updates.length === 0 && diff.creates.length === 0) {
        if (diff.warnings.length > 0) {
          setPendingPull({ meta, diff });
        } else {
          setStatus({
            type: 'success',
            message: `Everything matches! Checked ${rows.length} ${
              rows.length === 1 ? 'row' : 'rows'
            } in "${meta.title}" — no edits to apply.`,
          });
        }
        return;
      }
      setPendingPull({ meta, diff });
    } catch (err) {
      handleSheetsError(err, 'Failed to read edits from Google Sheets.');
    } finally {
      setBusyAction('idle');
    }
  };

  const handleConfirmApplyPull = async () => {
    if (!pendingPull) return;
    const { diff } = pendingPull;
    setBusyAction('apply');
    setStatus(null);
    try {
      const res = await apiFetch<{
        updatedBooks: Book[];
        createdBooks: Book[];
        skipped: string[];
        googleSheet: GoogleSheetConfig | null;
      }>(
        '/api/admin/books/sync-from-sheet',
        {
          method: 'POST',
          body: JSON.stringify({
            updates: diff.updates.map((u) => u.payload),
            creates: diff.creates.map((c) => c.payload),
          }),
        },
        true
      );

      // Keep Firestore in sync for every modified or newly added book
      const changedBooks = [...(res.updatedBooks || []), ...(res.createdBooks || [])];
      await Promise.allSettled(changedBooks.map((book) => syncBookDoc(user, book)));

      if (res.googleSheet) {
        onSheetConfigChange(res.googleSheet);
      }
      setPendingPull(null);
      await onBooksUpdated();

      const parts: string[] = [];
      if (res.updatedBooks.length > 0) {
        parts.push(
          `updated ${res.updatedBooks.length} ${res.updatedBooks.length === 1 ? 'book' : 'books'}`
        );
      }
      if (res.createdBooks.length > 0) {
        parts.push(
          `added ${res.createdBooks.length} new ${res.createdBooks.length === 1 ? 'book' : 'books'}`
        );
      }
      setStatus({
        type: 'success',
        message:
          parts.length > 0
            ? `Spreadsheet edits applied: ${parts.join(' and ')}.`
            : 'No valid changes were applied.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to apply spreadsheet edits.',
      });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleConfirmUnlink = async () => {
    setShowUnlinkConfirm(false);
    setBusyAction('unlink');
    setStatus(null);
    try {
      await saveSheetConfigToServer(null);
      setStatus({
        type: 'success',
        message: 'Spreadsheet unlinked from the bookstore. Your Google Sheet file itself was not deleted.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to unlink spreadsheet.',
      });
    } finally {
      setBusyAction('idle');
    }
  };

  const isBusy = busyAction !== 'idle' || connecting;

  return (
    <div className="rounded-md border border-[#E6E9EF] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="rounded-md bg-brand-primary p-2.5 text-brand-accent-light shrink-0">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-xl font-semibold text-heading">
              Google Sheets Book Catalog
            </h2>
            <p className="text-xs text-muted mt-0.5 max-w-2xl">
              Put all your books and details into a Google Sheet so you can review and edit titles,
              prices, descriptions, and flags in a spreadsheet, then pull your edits straight back
              into the website.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!hasToken ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-2 rounded-md border border-[#DCE1E8] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2937] shadow-xs hover:bg-[#F8F9FB] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GoogleIcon />}
              {connecting ? 'Connecting...' : 'Sign in with Google'}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Google Sheets Connected
            </span>
          )}
        </div>
      </div>

      {!googleSheet ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[#F0F2F5]">
          <div className="lg:col-span-5 rounded-md border border-[#E6E9EF] bg-[#F8F9FB] p-4 flex flex-col justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-heading">Create a new spreadsheet</p>
              <p className="text-[11px] text-muted mt-1">
                Creates a neatly formatted sheet with all {books.length}{' '}
                {books.length === 1 ? 'book' : 'books'}, frozen headers, and price formatting.
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleCreateSpreadsheet()}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-primary px-4 py-2 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {busyAction === 'create' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5 text-brand-accent-light" />
              )}
              {busyAction === 'create'
                ? 'Creating spreadsheet...'
                : 'Create Spreadsheet with All Books'}
            </button>
          </div>

          <form
            onSubmit={handleLinkExisting}
            className="lg:col-span-7 rounded-md border border-[#E6E9EF] bg-[#F8F9FB] p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-heading">Or link an existing spreadsheet</p>
              <p className="text-[11px] text-muted mt-1">
                Paste a Google Sheets URL or ID that your Google account has permission to edit.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                disabled={isBusy}
                className="flex-1 rounded-md border border-[#DCE1E8] bg-white px-3 py-2 text-xs text-heading placeholder:text-[#94A3B8] focus:border-brand-primary focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={isBusy || !linkInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-brand-primary bg-white px-4 py-2 text-xs font-semibold text-heading hover:bg-brand-primary-tint disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'link' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                Link Sheet
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-3 pt-3 border-t border-[#F0F2F5]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-md border border-[#E6E9EF] bg-[#F8F9FB] p-3.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-heading truncate">
                  {googleSheet.title}
                </p>
                <span className="rounded bg-[#E6E9EF] px-2 py-0.5 text-[10px] font-semibold text-body">
                  Tab: {googleSheet.sheetName}
                </span>
              </div>
              <p className="text-[11px] text-muted mt-0.5">
                Last synced: {formatSyncTime(googleSheet.lastSyncedAt)}
                {googleSheet.lastDirection === 'push'
                  ? ' (Website → Sheet)'
                  : googleSheet.lastDirection === 'pull'
                  ? ' (Sheet → Website)'
                  : googleSheet.lastDirection === 'create'
                  ? ' (Created)'
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={googleSheet.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE1E8] bg-white px-3 py-2 text-xs font-semibold text-heading hover:bg-brand-primary-tint whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 text-brand-accent-dark" />
                Open Spreadsheet
              </a>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowPushConfirm(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand-primary px-3 py-2 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'push' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpFromLine className="h-3.5 w-3.5 text-brand-accent-light" />
                )}
                {busyAction === 'push' ? 'Syncing...' : 'Sync Website → Sheet'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handlePreviewPull()}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand-accent px-3 py-2 text-xs font-semibold text-brand-primary-deep hover:bg-brand-accent-dark disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'preview' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                )}
                {busyAction === 'preview' ? 'Reading sheet...' : 'Pull Edits from Sheet'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowUnlinkConfirm(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#DCE1E8] bg-white px-2.5 py-2 text-xs font-medium text-muted hover:text-red-600 hover:border-red-200 disabled:opacity-50 cursor-pointer"
                title="Unlink spreadsheet"
              >
                <Unlink className="h-3.5 w-3.5" />
                Unlink
              </button>
            </div>
          </div>

          <p className="text-[11px] text-muted">
            <strong>Tip:</strong> Edit any detail in the sheet (keep <strong>Book ID</strong> and
            Row 1 headers unchanged), then click <strong>Pull Edits from Sheet</strong> to review
            and apply your updates. Columns <strong>Has PDF</strong>, <strong>Downloads</strong>,
            and <strong>Last Updated</strong> are read-only status fields; PDF files stay safely
            protected on the server.
          </p>
        </div>
      )}

      {status && (
        <div
          role={status.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-2 rounded-md border px-3 py-2.5 text-xs ${
            status.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <div className="flex items-start gap-2">
            {status.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{status.message}</span>
          </div>
          {status.type === 'error' && /connect|permission|expired/i.test(status.message) && (
            <button
              type="button"
              disabled={connecting}
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              Reconnect
            </button>
          )}
        </div>
      )}

      {/* Confirm Push Website -> Spreadsheet Modal */}
      {showPushConfirm && googleSheet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-serif text-xl font-semibold text-heading">
                Update Spreadsheet Contents?
              </h3>
              <button
                type="button"
                onClick={() => setShowPushConfirm(false)}
                className="text-muted hover:text-heading cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-body">
              This will overwrite the contents of the <strong>{googleSheet.sheetName}</strong> tab
              in <strong>{googleSheet.title}</strong> with the current{' '}
              <strong>
                {books.length} {books.length === 1 ? 'book' : 'books'}
              </strong>{' '}
              from your website. Any unsynced edits currently in that tab will be replaced.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPushConfirm(false)}
                className="rounded-md border border-[#DCE1E8] px-4 py-2 text-xs font-semibold text-body hover:bg-[#F8F9FB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPush()}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand-primary px-4 py-2 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover cursor-pointer"
              >
                <ArrowUpFromLine className="h-3.5 w-3.5 text-brand-accent-light" />
                Confirm & Update Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review & Confirm Pull Edits from Spreadsheet Modal */}
      {pendingPull && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl flex flex-col max-h-[85vh]">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6E9EF] px-6 py-4">
              <div>
                <h3 className="font-serif text-xl font-semibold text-heading">
                  Review Changes from Spreadsheet
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Source: {pendingPull.meta.title} ({pendingPull.meta.sheetName}) ·{' '}
                  {pendingPull.diff.updates.length} to update · {pendingPull.diff.creates.length}{' '}
                  new · {pendingPull.diff.unchangedCount} unchanged
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction === 'apply'}
                onClick={() => setPendingPull(null)}
                className="text-muted hover:text-heading cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-4 space-y-4">
              {pendingPull.diff.warnings.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-1">
                  <p className="text-xs font-semibold text-amber-900">Notes to review:</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-800">
                    {pendingPull.diff.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {pendingPull.diff.updates.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-heading">
                    Books to update ({pendingPull.diff.updates.length})
                  </p>
                  {pendingPull.diff.updates.map((upd) => (
                    <div
                      key={upd.id}
                      className="rounded-md border border-[#E6E9EF] bg-[#F8F9FB] p-3 space-y-1.5"
                    >
                      <p className="text-xs font-semibold text-heading">
                        {upd.title}{' '}
                        <span className="font-normal text-muted">(Row {upd.rowNumber})</span>
                      </p>
                      <div className="space-y-1">
                        {upd.changes.map((c, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-baseline gap-1.5 text-[11px]"
                          >
                            <span className="font-semibold text-body">{c.label}:</span>
                            <span className="line-through text-red-600">{c.before}</span>
                            <span className="text-muted">→</span>
                            <span className="font-medium text-emerald-700">{c.after}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {pendingPull.diff.creates.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-heading">
                    New books to add ({pendingPull.diff.creates.length})
                  </p>
                  {pendingPull.diff.creates.map((cr, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-emerald-200 bg-emerald-50/60 p-3 text-xs"
                    >
                      <p className="font-semibold text-heading">
                        {cr.title}{' '}
                        <span className="font-normal text-muted">(Row {cr.rowNumber})</span>
                      </p>
                      <p className="text-[11px] text-body mt-0.5">
                        {cr.author} · {cr.category} · UGX {cr.priceUgx.toLocaleString()} (you can
                        attach a cover & PDF afterward in Books & PDFs)
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {pendingPull.diff.updates.length === 0 && pendingPull.diff.creates.length === 0 && (
                <p className="text-xs text-muted">
                  No valid updates were found to apply after checking the notes above.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E6E9EF] px-6 py-4">
              <button
                type="button"
                disabled={busyAction === 'apply'}
                onClick={() => setPendingPull(null)}
                className="rounded-md border border-[#DCE1E8] px-4 py-2 text-xs font-semibold text-body hover:bg-[#F8F9FB] cursor-pointer"
              >
                Cancel
              </button>
              {(pendingPull.diff.updates.length > 0 || pendingPull.diff.creates.length > 0) && (
                <button
                  type="button"
                  disabled={busyAction === 'apply'}
                  onClick={() => void handleConfirmApplyPull()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-brand-primary px-4 py-2 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === 'apply' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-brand-accent-light" />
                  )}
                  {busyAction === 'apply'
                    ? 'Applying changes...'
                    : `Confirm & Apply (${
                        pendingPull.diff.updates.length + pendingPull.diff.creates.length
                      })`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Unlink Modal */}
      {showUnlinkConfirm && googleSheet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl space-y-4">
            <h3 className="font-serif text-xl font-semibold text-heading">
              Unlink Spreadsheet?
            </h3>
            <p className="text-sm text-body">
              Disconnect <strong>{googleSheet.title}</strong> from Wisdom Book Store? Your
              spreadsheet file in Google Sheets will stay intact and untouched.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUnlinkConfirm(false)}
                className="rounded-md border border-[#DCE1E8] px-4 py-2 text-xs font-semibold text-body hover:bg-[#F8F9FB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmUnlink()}
                className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Unlink Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
