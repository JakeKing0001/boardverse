import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import type { ReactNode } from 'react';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Finestra al centro, sopra la barra e la chat. Si chiude con Esc o toccando fuori. */
export default function Modal({ title, onClose, children }: ModalProps) {
  return (
    <Dialog open onClose={onClose} className="relative z-[150]">
      <div aria-hidden="true" className="bv-modal-backdrop fixed inset-0" />
      <div className="fixed inset-0 grid grid-cols-1 place-items-center overflow-y-auto p-4">
        <DialogPanel className="bv-glass-strong w-full max-w-md rounded-2xl p-6 text-[var(--bv-text)] shadow-2xl">
          <DialogTitle className="break-words text-2xl font-bold">{title}</DialogTitle>
          {children}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
