const ADMIN_FEE = 2000;
function checkoutAmounts(price, quantity = 1) {
  const subtotal = Number(price) * Number(quantity);
  if (!Number.isSafeInteger(subtotal) || subtotal < 0 || subtotal + ADMIN_FEE > 2147483647) throw new RangeError('Harga tidak valid.');
  return { subtotal, adminFee: ADMIN_FEE, total: subtotal + ADMIN_FEE, sellerReceives: subtotal };
}
function storedAmounts(order) {
  const subtotal = Number(order.harga) * Number(order.jumlah || 1);
  const total = Number(order.total_harga);
  const recordedFee = Number(order.platform_fee || 0);
  const adminFee = Math.max(0,total-subtotal);
  const legacySellerFee = adminFee === 0 ? recordedFee : 0;
  return { subtotal, adminFee, total, sellerReceives: Math.max(0,subtotal-legacySellerFee), legacySellerFee };
}
module.exports = { checkoutAmounts, storedAmounts };
