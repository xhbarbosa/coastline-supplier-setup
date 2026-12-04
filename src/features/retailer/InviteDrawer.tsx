import { Drawer, EmptyState } from '../../components/ui';
import { Mail } from 'lucide-react';

/** Phase 4 builds the real form + live preview (SDD §8.4 R2). */
export function InviteDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Drawer open={open} onClose={onClose} title="Invite a supplier">
      <div className="p-6">
        <EmptyState icon={<Mail className="h-8 w-8" />} title="Invite form comes in phase 4">
          Requirements, personal note and the live email / welcome-page preview.
        </EmptyState>
      </div>
    </Drawer>
  );
}
