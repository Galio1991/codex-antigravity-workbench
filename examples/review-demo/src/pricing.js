export function applyDiscount(price, percentage) {
  if (!Number.isFinite(price) || !Number.isFinite(percentage) ||
      price < 0 || percentage < 0 || percentage > 100) {
    throw new RangeError('Invalid price or percentage');
  }
  return price * (1 - percentage / 100);
}
