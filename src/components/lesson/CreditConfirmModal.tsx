"use client";

import { config } from "@/lib/config";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

export interface CreditConfirmModalProps {
  open: boolean;
  credits: number;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function CreditConfirmModal({
  open,
  credits,
  onClose,
  onConfirm,
  loading,
}: CreditConfirmModalProps) {
  const cost = config.credits.videoCost;
  const canAfford = credits >= cost;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate visual lesson?"
      description={`Creates an animated, narrated walkthrough with quiz for ${cost} credits. You currently have ${credits}.`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          loading={loading}
          disabled={!canAfford}
        >
          {canAfford ? `Use ${cost} credits` : "Not enough credits"}
        </Button>
      </div>
    </Modal>
  );
}
