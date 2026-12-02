/**
 * Simple in-memory order store so the test backend can track state across
 * the create -> pay -> notify -> query lifecycle without needing a real
 * database. Swap this out for a real datastore before going anywhere near
 * production.
 */
const orders = new Map();

function save(order) {
  orders.set(order.merch_order_id, { ...orders.get(order.merch_order_id), ...order });
  return orders.get(order.merch_order_id);
}

function get(merchOrderId) {
  return orders.get(merchOrderId) || null;
}

function all() {
  return Array.from(orders.values());
}

function reset() {
  orders.clear();
}

module.exports = { save, get, all, reset };
