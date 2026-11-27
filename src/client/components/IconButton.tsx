import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  children: ReactNode;
  variant?: "default" | "accent" | "ghost";
}

export function IconButton({
  label,
  children,
  className = "",
  variant = "default",
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`icon-button icon-button--${variant} ${className}`.trim()}
      aria-label={label}
      data-tooltip={label}
    >
      {children}
    </button>
  );
}
