interface FieldErrorProps {
  errors?: Record<string, string[]>;
  name: string;
}

export function FieldError({ errors, name }: FieldErrorProps) {
  const messages = errors?.[name];
  if (!messages || messages.length === 0) return null;
  return <p className="mt-1 text-xs font-medium text-destructive">{messages[0]}</p>;
}
