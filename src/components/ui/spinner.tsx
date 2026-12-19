import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SpinnerProps extends React.ComponentProps<'svg'> {}

/**
 * Reusable shadcn Spinner component (`Loader2` with smooth spin).
 */
export const Spinner = ({ className, ...props }: SpinnerProps) => {
  return (
    <Loader2
      role="status"
      aria-label="Loading"
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  );
};

export default Spinner;
