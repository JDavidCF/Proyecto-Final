export interface StoredCartLine {
  productId: string;
  quantity: number;
}

export function readCustomerCart(userId: string): StoredCartLine[] {
  const raw = localStorage.getItem(`stocknova_customer_cart_${userId}`);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((line): line is StoredCartLine => (
    typeof line === 'object'
    && line !== null
    && 'productId' in line
    && typeof line.productId === 'string'
    && 'quantity' in line
    && typeof line.quantity === 'number'
    && Number.isInteger(line.quantity)
    && line.quantity > 0
    && line.quantity <= 10000
  ));
}

export function writeCustomerCart(userId: string, lines: StoredCartLine[]): void {
  localStorage.setItem(`stocknova_customer_cart_${userId}`, JSON.stringify(lines));
}

export function readComparedProductIds(userId: string): string[] {
  const raw = localStorage.getItem(`stocknova_customer_compare_${userId}`);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((id): id is string => typeof id === 'string').slice(0, 4);
}

export function writeComparedProductIds(userId: string, ids: string[]): void {
  localStorage.setItem(`stocknova_customer_compare_${userId}`, JSON.stringify(ids.slice(0, 4)));
}
