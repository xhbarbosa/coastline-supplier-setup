import { Hammer } from 'lucide-react';
import type { ComponentType } from 'react';
import { EmptyState } from '../../../components/ui';
import { isFileMethod, stepMeta } from '../../../store/steps';
import type { StepId } from '../../../store/types';
import { useSetup } from '../SetupContext';
import { StepFrame } from '../StepFrame';
import { ConnectApi } from './ConnectApi';
import { ConnectEdi } from './ConnectEdi';
import { ConnectMixed } from './ConnectMixed';
import { ConnectFile } from './ConnectFile';
import { ConnectShopify } from './ConnectShopify';
import { Issues } from './Issues';
import { Mapping } from './Mapping';
import { StockRules } from './StockRules';
import { Method } from './Method';
import { Orders } from './Orders';
import { Price } from './Price';
import { Questions } from './Questions';
import { Review } from './Review';
import { Shipping } from './Shipping';
import { SkuCheck } from './SkuCheck';
import { Team } from './Team';
import { Welcome } from './Welcome';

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

function Connect() {
  const { supplier } = useSetup();
  if (supplier.connection?.method === 'shopify') return <ConnectShopify />;
  if (isFileMethod(supplier.connection?.method)) return <ConnectFile />;
  if (supplier.connection?.method === 'edi') return <ConnectEdi />;
  if (supplier.connection?.method === 'api') return <ConnectApi />;
  if (supplier.connection?.method === 'mixed') return <ConnectMixed />;
  return <Placeholder />;
}

/** Step id → screen. Later phases replace placeholders with real screens. */
export const STEP_SCREENS: Partial<Record<StepId, ComponentType>> = {
  welcome: Welcome,
  team: Team,
  method: Method,
  connect: Connect,
  skuCheck: SkuCheck,
  price: Price,
  questions: Questions,
  mapping: Mapping,
  issues: Issues,
  stockRules: StockRules,
  orders: Orders,
  shipping: Shipping,
  review: Review,
};

export function StepScreen({ id }: { id: StepId }) {
  const C = STEP_SCREENS[id] ?? Placeholder;
  return <C key={id} />;
}
