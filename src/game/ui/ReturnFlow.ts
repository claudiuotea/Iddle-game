/**
 * What the player sees after time away (M2.md §7 decision 1, deposit-and-return.md §2, §4.4, §7): the "Welcome back" screen,
 * the filled deposit chip, or a short message.
 */
import { clockNoteDue, returnScreenDue, type AwayReport } from "../../core/offline";
import type { DepositView } from "../../core/view";
import type { DepositChip } from "./DepositChip";
import type { ReturnModal } from "./ReturnModal";
import type { Toast } from "./Toast";

export class ReturnFlow {
  private shownClockNote = false;
  private shownNoMechanicToast = false;

  constructor(
    private readonly parts: {
      modal: ReturnModal;
      chip: DepositChip;
      toast: Toast;
      /** The deposit as it is now. */
      deposit: () => DepositView;
      /** "Welcome back" is never shown on top of something else. */
      closeEverythingElse: () => void;
    },
  ) {}

  /** Returns whether the return modal opened. */
  show(report: AwayReport): boolean {
    const { modal, chip, toast } = this.parts;
    if (clockNoteDue(report)) {
      if (!this.shownClockNote) {
        this.shownClockNote = true;
        toast.show("Your device's clock changed. Time away couldn't be counted this time.");
      }
      return false;
    }
    // The return modal is still open (the tab was hidden meanwhile): show the new total, so the
    // amount on screen always equals what Collect pays.
    if (modal.isOpen && report.mode === "deposit") {
      this.openModal(report);
      return true;
    }
    if (returnScreenDue(report)) {
      if (this.parts.deposit().amount > 0) {
        this.openModal(report);
        return true;
      }
      if (!this.shownNoMechanicToast) {
        this.shownNoMechanicToast = true;
        toast.show("Hire a mechanic to earn while you're away!");
      }
      return false;
    }
    if (report.mode === "deposit" && report.earned > 0) chip.filled(report.earned);
    return false;
  }

  /** Opens the return modal, or rebuilds it with the new totals if it is still open (away times add up). */
  private openModal(report: AwayReport): void {
    this.parts.closeEverythingElse();
    const d = this.parts.deposit();
    const prev = this.parts.modal.shown;
    this.parts.modal.show({
      amount: d.amount,
      awaySeconds: report.awaySeconds + (prev?.awaySeconds ?? 0),
      notStoredSeconds: report.notStoredSeconds + (prev?.notStoredSeconds ?? 0),
      filledSeconds: d.filledSeconds,
      capSeconds: d.capSeconds,
      full: d.full,
      nextCapHours: d.nextCapHours,
      nextCapCost: d.nextCapCost,
      nextCapOpensIn: d.nextCapOpensIn,
      byMechanics: d.earnsAway,
    });
  }
}
