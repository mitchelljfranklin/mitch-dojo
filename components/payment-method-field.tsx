"use client";

type PaymentMethodFieldProps<T extends string> = {
  name: string;
  legend: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
  idPrefix?: string;
};

export function PaymentMethodField<T extends string>({
  name,
  legend,
  value,
  options,
  labels,
  onChange,
  idPrefix = `${name}-method`,
}: PaymentMethodFieldProps<T>) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const inputId = `${idPrefix}-${option.toLowerCase()}`;
          return (
            <label key={option} htmlFor={inputId} className="cursor-pointer">
              <input
                id={inputId}
                type="radio"
                name={name}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                className="peer sr-only"
              />
              <span className="peer-focus-visible:ring-ring/50 peer-checked:border-primary peer-checked:bg-primary/5 hover:bg-accent/40 block rounded-lg border px-3 py-2 text-center text-sm transition-colors peer-checked:font-medium peer-focus-visible:ring-2">
                {labels[option]}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
