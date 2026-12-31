/** Maintenance windows keep their days as a bit mask, Monday = bit 0. */
export function hasDay(mask: number, index: number): boolean {
  return (mask & (1 << index)) !== 0;
}

export function toggleDay(mask: number, index: number): number {
  return mask ^ (1 << index);
}
