import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' | 'wood' | 'teal';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  shimmer?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'btn-tavern-primary',
  secondary: 'btn-tavern-secondary',
  ghost: 'btn-tavern-ghost',
  danger: 'btn-tavern-danger',
  gold: 'btn-tavern-gold',
  wood: 'btn-tavern-wood',
  teal: 'btn-tavern-teal'
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'btn-tavern-sm',
  md: 'btn-tavern-md',
  lg: 'btn-tavern-lg'
};

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  shimmer = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn-tavern ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${shimmer ? 'shimmer-surface' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
