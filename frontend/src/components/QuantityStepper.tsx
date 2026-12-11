import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

type QuantityStepperProps = {
  value: number;
  maximum: number;
  label: string;
  onChange: (value: number) => void;
};

export function QuantityStepper({ value, maximum, label, onChange }: QuantityStepperProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitDraft = () => {
    const parsed = Number(draft);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setDraft(String(value));
      return;
    }
    const bounded = Math.min(parsed, maximum);
    setDraft(String(bounded));
    if (bounded !== value) onChange(bounded);
  };

  return (
    <div className="inline-flex h-10 items-center overflow-hidden rounded-xl border border-[rgba(170,184,204,0.2)] bg-[#080D1B]">
      <button
        type="button"
        disabled={value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
        aria-label={`Reducir ${label}`}
        className="flex h-full w-9 items-center justify-center text-[#AAB8CC] transition hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={draft}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (/^\d+$/.test(next)) {
            const parsed = Number(next);
            if (parsed >= 1 && parsed <= maximum) onChange(parsed);
          }
        }}
        onBlur={commitDraft}
        aria-label={label}
        className="h-full w-12 border-x border-[rgba(170,184,204,0.12)] bg-transparent text-center font-mono-tabular text-sm text-[#EAF4FF] outline-none focus:bg-white/5"
      />
      <button
        type="button"
        disabled={value >= maximum}
        onClick={() => onChange(Math.min(maximum, value + 1))}
        aria-label={`Aumentar ${label}`}
        className="flex h-full w-9 items-center justify-center text-[#AAB8CC] transition hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
