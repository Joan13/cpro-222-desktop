import * as React from 'react';
import { cn } from '../../lib/utils';
import { useAppSelector } from '../../store/app/hooks';
import { selectTheme } from '../../store/reducers/themeSlice';
import type { TTheme } from '../../types/types';

export type YambiTextSize =
  | 'xsmall'
  | 'small'
  | 'normal'
  | 'big'
  | 'title'
  | 'homeTitle';

export type YambiTextColor =
  | keyof TTheme['colors']
  | 'default'
  | 'gray'
  | 'muted'
  | 'high'
  | 'high2'
  | 'high3'
  | 'design'
  | 'error'
  | 'success'
  | 'badge'
  | 'white'
  | (string & {});

export interface IYambiText extends React.HTMLAttributes<HTMLElement> {
  text?: string | number;
  children?: React.ReactNode;
  as?: 'span' | 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'div' | 'label';
  size?: YambiTextSize;
  color?: YambiTextColor;
  bold?: boolean;
  weight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  align?: 'left' | 'center' | 'right';
  numberLines?: number;
  lineThrough?: boolean;
  uppercase?: boolean;
}

const SIZE_CLASSES: Record<YambiTextSize, string> = {
  xsmall: 'text-[11px] leading-4',
  small: 'text-xs leading-4',
  normal: 'text-sm leading-5',
  big: 'text-base leading-6',
  title: 'text-xl leading-7 tracking-tight',
  homeTitle: 'text-2xl leading-8 tracking-tight',
};

const WEIGHT_CLASSES: Record<NonNullable<IYambiText['weight']>, string> = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
};

const resolveColorValue = (
  color: YambiTextColor | undefined,
  theme: TTheme
): string => {
  if (!color || color === 'default') return theme.colors.text;
  if (color === 'gray' || color === 'muted') return theme.colors.gray;
  if (color === 'high') return theme.colors.high_color;
  if (color === 'high2') return theme.colors.high_color2;
  if (color === 'high3') return theme.colors.high_color3;
  if (color === 'design') return theme.colors.primary_high_color;
  if (color === 'error') return theme.colors.error;
  if (color === 'success') return theme.colors.success;
  if (color === 'badge') return theme.colors.badge_color;
  if (color === 'white') return '#FFFFFF';

  if (color in theme.colors) {
    return theme.colors[color as keyof TTheme['colors']];
  }
  return color;
};

/**
 * Reusable Yambi typography component inspired by `cpro-222/src/components/app/Text.tsx`.
 * Automatically inherits the active Yambi theme palette from Redux.
 */
export const YambiText = ({
  text,
  children,
  as = 'span',
  size = 'normal',
  color = 'default',
  bold = false,
  weight,
  align,
  numberLines,
  lineThrough = false,
  uppercase = false,
  className,
  style,
  ...rest
}: IYambiText) => {
  const theme = useAppSelector(selectTheme);
  const resolvedColor = resolveColorValue(color, theme);

  const Tag = as;
  const weightClass = weight
    ? WEIGHT_CLASSES[weight]
    : bold || size === 'title' || size === 'homeTitle'
    ? 'font-bold'
    : 'font-normal';

  const alignClass =
    align === 'center'
      ? 'text-center'
      : align === 'right'
      ? 'text-right'
      : align === 'left'
      ? 'text-left'
      : '';

  const clampStyle: React.CSSProperties =
    numberLines && numberLines > 0
      ? {
          display: '-webkit-box',
          WebkitLineClamp: numberLines,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }
      : {};

  return (
    <Tag
      className={cn(
        SIZE_CLASSES[size],
        weightClass,
        alignClass,
        lineThrough && 'line-through',
        uppercase && 'uppercase tracking-wide',
        className
      )}
      style={{
        color: resolvedColor,
        ...clampStyle,
        ...style,
      }}
      {...rest}
    >
      {text !== undefined ? text : children}
    </Tag>
  );
};

export const TextTitleYambi = (props: Omit<IYambiText, 'size'>) => (
  <YambiText as="h2" size="title" bold {...props} />
);

export const TextBigYambi = (props: Omit<IYambiText, 'size'>) => (
  <YambiText size="big" weight="semibold" {...props} />
);

export const TextSmallYambi = (props: Omit<IYambiText, 'size'>) => (
  <YambiText size="small" color="gray" {...props} />
);

export default YambiText;
