import { Braces, FileSpreadsheet, HelpCircle, Network, Server, ShoppingBag, Shuffle } from 'lucide-react';
import type { Method } from '../../store/types';
import { METHOD_LABEL } from '../../store/steps';

const ICONS: Record<Method, typeof Server> = {
  shopify: ShoppingBag, ftp_theirs: Server, ftp_hosted: Server, upload: FileSpreadsheet, api: Braces, edi: Network, mixed: Shuffle,
};

export function MethodLabel({ method, className, plain }: { method?: Method; className?: string; plain?: boolean }) {
  const Icon = method ? ICONS[method] : HelpCircle;
  if (plain) return <span className={`text-[0.8571rem] text-slate-500 ${className ?? ''}`}>{method ? METHOD_LABEL[method] : 'Not chosen yet'}</span>;
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-slate-500 ${className ?? ''}`}>
      <Icon className="h-3.5 w-3.5" /> {method ? METHOD_LABEL[method] : 'Not chosen yet'}
    </span>
  );
}
