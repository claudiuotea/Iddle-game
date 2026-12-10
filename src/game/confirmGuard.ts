/**
 * Keeps an era change from happening by accident (docs/ui/era-change.md §3.5): the confirm button ignores everything in
 * the first moments after the screen opened or after the price became affordable. Pure.
 */
export const CONFIRM_GUARD_MS = 600;

export class ConfirmGuard {
  private readyAtMs: number;

  constructor(
    private affordable: boolean,
    nowMs: number,
  ) {
    this.readyAtMs = nowMs + CONFIRM_GUARD_MS;
  }

  /** Call every frame. Returns true when the price just became affordable: a press that has already begun must be dropped. */
  update(affordable: boolean, nowMs: number): boolean {
    const became = affordable && !this.affordable;
    this.affordable = affordable;
    if (became) this.readyAtMs = nowMs + CONFIRM_GUARD_MS;
    return became;
  }

  ready(nowMs: number): boolean {
    return nowMs >= this.readyAtMs;
  }

  /** 0..1: how much of the pause has passed (the button fades in with it). */
  progress(nowMs: number): number {
    return Math.max(0, Math.min(1, 1 - (this.readyAtMs - nowMs) / CONFIRM_GUARD_MS));
  }
}
