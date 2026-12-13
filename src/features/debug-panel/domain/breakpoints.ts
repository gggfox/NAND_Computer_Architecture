/** Returns a new list with `address` added, or removed when it is already in the list. */
export const toggleBreakpoint = (
  breakpoints: readonly number[],
  address: number,
): readonly number[] =>
  breakpoints.includes(address)
    ? breakpoints.filter((item) => item !== address)
    : [...breakpoints, address];
