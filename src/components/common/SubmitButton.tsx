import React from 'react';

interface SubmitButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isSubmitting?: boolean;
  submittingText?: string;
  variant?: 'primary' | 'danger' | 'amber' | 'emerald';
  children: React.ReactNode;
}

export const SubmitButton: React.FC<SubmitButtonProps> = ({
  isSubmitting = false,
  submittingText = 'در حال ثبت...',
  variant = 'primary',
  disabled,
  className = '',
  children,
  ...props
}) => {
  const variantStyles = {
    primary: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    amber: 'bg-amber-600 hover:bg-amber-700 text-white',
    emerald: 'bg-emerald-600 hover:bg-emerald-700 text-white'
  };

  const isDisabled = disabled || isSubmitting;

  return (
    <button
      {...props}
      type={props.type || 'submit'}
      disabled={isDisabled}
      className={`relative inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-xs font-bold shadow-xs transition-all ${
        isDisabled
          ? 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-90'
          : `${variantStyles[variant]} cursor-pointer`
      } ${className}`}
    >
      {isSubmitting ? (
        <>
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
          </span>
          <span>{submittingText}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
};
