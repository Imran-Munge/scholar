import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const buttonVariants = cva(
  'tactile-button inline-flex min-w-0 max-w-full items-center justify-center gap-2 rounded-lg text-center text-sm font-medium leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'tactile-button--primary bg-neutral-900 text-white hover:bg-neutral-800',
        secondary:
          'tactile-button--raised bg-neutral-100 text-neutral-900 border border-neutral-200 hover:bg-neutral-200/70',
        outline:
          'tactile-button--raised bg-white text-neutral-900 border border-neutral-200 hover:bg-neutral-50 hover:border-neutral-300',
        ghost:
          'tactile-button--flat bg-transparent text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 shadow-none hover:shadow-none',
        destructive:
          'tactile-button--primary bg-neutral-800 text-white border border-neutral-900 hover:bg-neutral-950',
      },
      size: {
        default: 'min-h-10 px-4 py-2',
        sm: 'min-h-9 px-3.5 py-2 text-xs',
        lg: 'min-h-11 px-5 py-2.5',
        icon: 'tactile-button--icon h-10 w-10 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
