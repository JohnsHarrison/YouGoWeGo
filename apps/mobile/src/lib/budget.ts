// The restaurant's monthly budget in dollars and what comp lists cost (migration 0035).
// Private to the restaurant: none of this is shown to creators.

import { formatMoney } from '@/lib/collab-status';
import { rpc } from '@/lib/supabase';

/** budget_cents is null until the restaurant sets one in its profile. */
export type Budget = { budget_cents: number | null; used_cents: number };

/** The send function's hint when an offer would go over budget and wasn't confirmed. */
export const OVER_BUDGET_HINT = 'over_budget';

export async function loadBudget() {
  return ((await rpc('my_budget')) as Budget | null) ?? { budget_cents: null, used_cents: 0 };
}

/** A line on a comp list: how many, and the dish's cost to make (null if not entered). */
export type CostLine = { quantity: number; cost_cents: number | null };

/** Same rule as the database: cost × quantity, with missing costs counted as $0. */
export function listCost(lines: CostLine[]) {
  let cost = 0;
  let missing = 0;
  for (const line of lines) {
    if (line.cost_cents === null) missing += 1;
    else cost += line.cost_cents * line.quantity;
  }
  return { cost, missing };
}

/** e.g. "$120 of $300 used this month", or a nudge to set one. */
export function describeBudget(budget: Budget) {
  if (budget.budget_cents === null) {
    return `${formatMoney(budget.used_cents)} used this month · no monthly budget set`;
  }
  return `${formatMoney(budget.used_cents)} of ${formatMoney(budget.budget_cents)} used this month`;
}

/**
 * How an offer costing `cost` sits against the budget: what's left after it, or how far
 * over it goes. Null when no budget is set.
 */
export function budgetAfter(budget: Budget, cost: number) {
  if (budget.budget_cents === null) return null;
  const left = budget.budget_cents - budget.used_cents - cost;
  return { left, over: left < 0 };
}
