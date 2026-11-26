/** the customer's id in a form the staff can read out, e.g. "K7Q-4M2" */
export function formatCustomerCode(customerId: string) {
  const s = customerId.toUpperCase();
  return `${s.slice(0, 3)}-${s.slice(3, 6)}`;
}
