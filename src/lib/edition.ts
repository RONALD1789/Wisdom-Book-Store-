import type { Book, CartItem, OrderEdition } from '../types.ts';

export function hasHardCopyOption(book: Book): boolean {
  return Boolean(
    book.hardCopyEnabled &&
      typeof book.hardCopyPriceUgx === 'number' &&
      book.hardCopyPriceUgx >= 1000
  );
}

export function isHardCopyInStock(book: Book, requestedQty = 1): boolean {
  if (!hasHardCopyOption(book)) return false;
  if (typeof book.hardCopyStock !== 'number' || !Number.isFinite(book.hardCopyStock)) {
    return true;
  }
  return book.hardCopyStock >= requestedQty;
}

export function getEditionUnitPriceUgx(book: Book, edition: OrderEdition = 'digital'): number {
  if (edition === 'hard_copy' && hasHardCopyOption(book)) {
    return book.hardCopyPriceUgx!;
  }
  return book.priceUgx;
}

export function getCartItemEdition(item: CartItem): OrderEdition {
  return item.edition === 'hard_copy' ? 'hard_copy' : 'digital';
}

export function getCartItemKey(bookId: string, edition: OrderEdition = 'digital'): string {
  return `${bookId}::${edition}`;
}

export function getEditionLabel(edition: OrderEdition = 'digital'): string {
  return edition === 'hard_copy' ? 'Hard Copy (Printed)' : 'Digital PDF';
}
