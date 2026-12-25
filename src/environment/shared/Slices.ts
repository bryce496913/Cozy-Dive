/**
 * Astra A11B: work done a little at a time, so that a swimmer already in the water never feels it.
 * Written as a generator that yields between its steps; one step can still run over the budget.
 */
export async function inSlices<T>(
  work: Generator<void, T>,
  /** False once nobody wants the result: the work stops there. */
  wanted: () => boolean,
  budget = 8,
): Promise<T | undefined> {
  let deadline = performance.now() + budget;
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
    if (performance.now() < deadline) continue;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (!wanted()) return undefined;
    deadline = performance.now() + budget;
  }
}
/** The same work in one go (tests and tools). */
export function atOnce<T>(work: Generator<void, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
