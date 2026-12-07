import { Check } from 'lucide-react';

interface FormWizardStepperProps {
  formWizardStep: 1 | 2 | 3;
  hasPrecheckResult: boolean;
  onStepClick: (step: 1 | 2 | 3) => void;
}

const steps = [
  { step: 1, title: 'Chuẩn bị giấy tờ' },
  { step: 2, title: 'Điền tờ khai' },
  { step: 3, title: 'Kết quả kiểm tra' },
] as const;

export function FormWizardStepper({ formWizardStep, hasPrecheckResult, onStepClick }: FormWizardStepperProps) {
  return (
    <nav aria-label="Tiến độ làm hồ sơ">
      <ol className="grid grid-cols-3 gap-2">
        {steps.map(({ step, title }) => {
          const current = step === formWizardStep;
          const complete = step < formWizardStep;
          const disabled = step === 3 && !hasPrecheckResult;
          return (
            <li key={step} className="min-w-0">
              <button
                type="button"
                aria-current={current ? 'step' : undefined}
                disabled={disabled}
                onClick={() => onStepClick(step)}
                className={'flex min-h-14 w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2 py-2 text-left text-xs font-medium transition-colors sm:px-3 sm:text-sm gov-focus-ring ' +
                  (current
                    ? 'border-[#B90E23] bg-[#FFF5F5] text-[#881320]'
                    : 'border-slate-200 bg-white text-slate-700 enabled:hover:bg-slate-100 disabled:text-slate-500')}
              >
                <span className={'grid size-6 shrink-0 place-items-center rounded-full text-xs ' +
                  (current ? 'bg-[#B90E23] text-white' : 'bg-slate-100 text-slate-700')}
                >
                  {complete ? <Check aria-label={'Đã qua bước ' + step} className="size-3.5" /> : step}
                </span>
                <span>{title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
