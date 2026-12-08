/**
 * 2027 only: Years 9 and 10 follow a different topic order, because some students
 * already did units in the 2026 draft curriculum.
 *
 * Year 9: Earth, Moon and Sun (Y8 unit 15) in Term 2, then Solar System and
 * Behaviour of Light (Y8 unit 14) in Term 3. Electricity and Circuits moves to Year 10.
 * Year 10: Solar System replaces Fluid Pressure and Buoyancy; Electricity and Circuits
 * replaces Earth Systems, Water and Ecosystems.
 *
 * For 2028, set YEAR_ORDER_2027 to {} to return to the original order in curriculum.json.
 */
export const YEAR_ORDER_2027: Record<number, string[]> = {
  9: ["y9-u17", "y9-u18", "y8-u15", "y9-u20", "y9-u19", "y8-u14", "y9-u22", "y9-u23", "y9-u24"],
  10: ["y10-u25", "y10-u26", "y10-u27", "y10-u28", "y9-u19", "y9-u21", "y10-u31"],
};

/** Replace the topics for each listed year with the listed topics, in order.
 *  A topic used by two years appears once per year with the same id. */
export function applyYearOrder<T extends { id: string; year: unknown }>(topics: T[]): T[] {
  const years = Object.keys(YEAR_ORDER_2027).map(Number);
  if (!years.length) return topics;
  const byId = new Map(topics.map((t) => [t.id, t] as const));
  const kept = topics.filter((t) => !(typeof t.year === "number" && years.includes(t.year)));
  const added = years.flatMap((y) =>
    YEAR_ORDER_2027[y].flatMap((id) => {
      const t = byId.get(id);
      return t ? [{ ...t, year: y } as T] : [];
    }),
  );
  return [...kept, ...added];
}
