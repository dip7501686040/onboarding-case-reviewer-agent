import type { AutonomyMode } from '@ocr/contracts';

const MODES: { value: AutonomyMode; title: string; help: string }[] = [
  {
    value: 'APPROVAL_REQUIRED',
    title: 'Human approval required',
    help: 'Every review waits for a person.',
  },
  {
    value: 'REVIEW_ON_EXCEPTION',
    title: 'Human review only on exception',
    help: 'Clean approvals with no findings complete automatically.',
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
      <legend className="text-sm font-medium">Autonomy mode</legend>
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
