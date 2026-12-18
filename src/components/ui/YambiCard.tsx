import * as React from 'react';
import { resolveProfileImageUrl } from '../../config/Constants';
import { cn } from '../../lib/utils';

export interface YambiCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6',
};

export const YambiCard = ({
  className,
  interactive = false,
  padding = 'md',
  style,
  children,
  ...props
}: YambiCardProps) => (
  <div
    className={cn(
      'rounded-2xl border transition-all duration-150',
      PADDING_MAP[padding],
      interactive && 'hover:shadow-md cursor-pointer',
      className
    )}
    style={{
      backgroundColor: 'var(--yambi-card)',
      borderColor: 'var(--yambi-border)',
      ...style,
    }}
    {...props}
  >
    {children}
  </div>
);

export interface YambiBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: 'default' | 'primary' | 'success' | 'error' | 'warning';
}

export const YambiBadge = ({
  tone = 'default',
  className,
  style,
  children,
  ...props
}: YambiBadgeProps) => {
  const toneStyles: Record<NonNullable<YambiBadgeProps['tone']>, React.CSSProperties> = {
    default: {
      backgroundColor: 'var(--yambi-like-border)',
      color: 'var(--yambi-text)',
    },
    primary: {
      backgroundColor: 'var(--yambi-badge-bg)',
      color: 'var(--yambi-badge-fg)',
    },
    success: {
      backgroundColor: 'rgba(22, 163, 74, 0.14)',
      color: 'var(--yambi-success)',
    },
    error: {
      backgroundColor: 'rgba(220, 38, 38, 0.14)',
      color: 'var(--yambi-error)',
    },
    warning: {
      backgroundColor: 'rgba(230, 115, 0, 0.15)',
      color: 'var(--yambi-accent-2)',
    },
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap',
        className
      )}
      style={{ ...toneStyles[tone], ...style }}
      {...props}
    >
      {children}
    </span>
  );
};

export interface YambiAvatarProps {
  src?: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const AVATAR_SIZES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

export const YambiAvatar = ({
  src,
  name = '',
  size = 'md',
  className,
}: YambiAvatarProps) => {
  const [imgFailed, setImgFailed] = React.useState(false);
  const resolvedSrc = React.useMemo(() => resolveProfileImageUrl(src), [src]);

  React.useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const initials = (name || 'Y')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (resolvedSrc && !imgFailed) {
    return (
      <img
        src={resolvedSrc}
        alt={name || 'Yambi'}
        onError={() => setImgFailed(true)}
        className={cn(
          'rounded-full object-cover border shrink-0',
          AVATAR_SIZES[size],
          className
        )}
        style={{ borderColor: 'var(--yambi-border)' }}
      />
    );
  }

  return (
    <div
      className={cn(
        'rounded-full font-bold flex items-center justify-center shrink-0 select-none',
        AVATAR_SIZES[size],
        className
      )}
      style={{
        backgroundColor: 'var(--yambi-btn-bg)',
        color: 'var(--yambi-btn-fg)',
      }}
    >
      {initials || 'Y'}
    </div>
  );
};
