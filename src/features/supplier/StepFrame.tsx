import { ArrowLeft, ArrowRight, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../../components/ui';
import { useSetup } from './SetupContext';

/** Common step layout: title, body, and the footer (Back · Send to a teammate · Continue). */
export function StepFrame({
  title, subtitle, children, onContinue, continueLabel = 'Continue', continueDisabled, continueHint,
  hideFooter, hideHandOff, hideBack, aside, wide,
}: {
  title: ReactNode; subtitle?: ReactNode; children?: ReactNode;
  onContinue?: () => void; continueLabel?: ReactNode; continueDisabled?: boolean; continueHint?: ReactNode;
  hideFooter?: boolean; hideHandOff?: boolean; hideBack?: boolean; aside?: ReactNode;
  /** spreadsheet-style steps use the full width */
  wide?: boolean;
}) {
  const { complete, goBack, openHandOff, step } = useSetup();
  return (
    <div className="flex gap-8">
      <div className={wide ? 'min-w-0 max-w-[90rem] flex-1' : 'min-w-0 max-w-[62rem] flex-1'}>
        <h1 className="text-[2rem] font-semibold leading-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-2 text-[1.0714rem] text-slate-600">{subtitle}</p>}
        <div className="mt-8 space-y-8">{children}</div>
        {!hideFooter && (
          <div className="mt-10 flex items-center gap-3 border-t border-slate-200 pt-5">
            {!hideBack && step.id !== 'welcome' && (
              <Button variant="ghost" onClick={goBack}><ArrowLeft className="h-4 w-4" /> Back</Button>
            )}
            {!hideHandOff && (
              <button type="button" onClick={openHandOff} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand-700">
                <Send className="h-3.5 w-3.5" /> Send this step to a teammate
              </button>
            )}
            <div className="ml-auto flex items-center gap-3">
              {continueHint && <span className="text-sm text-slate-500">{continueHint}</span>}
              <Button disabled={continueDisabled} onClick={onContinue ?? (() => complete())}>
                {continueLabel} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
      {aside && <aside className="hidden w-[21.4286rem] shrink-0 xl:block"><div className="sticky top-6">{aside}</div></aside>}
    </div>
  );
}
