import type { AutonomyMode } from '@ocr/contracts';

const MODES: { value: AutonomyMode; title: string; help: string }[] = [
  {
    value: 'APPROVAL_REQUIRED',
    title: 'Always ask a person',
    help: 'The AI only recommends. A person makes every final decision.',
  },
  {
    value: 'REVIEW_ON_EXCEPTION',
    title: 'Ask a person only when there is a problem',
    help: 'A case with no problems at all is approved automatically. Any other case waits for a person.',
  },
];

export function AutonomyToggle({
  mode,
  onChange,
}: {
  mode: AutonomyMode;
  onChange: (mode: AutonomyMode) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Who makes the final decision?</legend>
      {MODES.map((option) => (
        <label key={option.value} className="flex gap-2 text-sm">
          <input
            type="radio"
            name="mode"
            checked={mode === option.value}
            onChange={() => onChange(option.value)}
          />
          <span>
            <span className="font-medium">{option.title}</span>
            <span className="block text-slate-500">{option.help}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
