import { Hammer } from 'lucide-react';
import type { ComponentType } from 'react';
import { EmptyState } from '../../../components/ui';
import { stepMeta } from '../../../store/steps';
import type { StepId } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';

function Placeholder() {
  const { step, supplier } = useSetup();
  const meta = stepMeta(step.id, supplier.connection?.method);
  return (
    <StepFrame title={meta.title}>
      <EmptyState icon={<Hammer className="h-8 w-8" />} title="This step is built in a later phase">
        The shell, checklist, hand-off and time tracking work now. Continue marks this step done.
      </EmptyState>
    </StepFrame>
  );
}

/** Step id → screen. Later phases replace placeholders with real screens. */
export const STEP_SCREENS: Partial<Record<StepId, ComponentType>> = {};

export function StepScreen({ id }: { id: StepId }) {
  const C = STEP_SCREENS[id] ?? Placeholder;
  return <C />;
}
