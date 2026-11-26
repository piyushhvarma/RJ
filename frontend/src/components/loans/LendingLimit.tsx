'use client';

const rupees = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

export function LendingLimit({ percent, onChange, valuation, appraisalComplete, principal }: {
    percent: string;
    onChange: (value: string) => void;
    valuation: number;
    appraisalComplete: boolean;
    principal: number;
}) {
    const valid = /^\d{1,3}(\.\d{1,2})?$/.test(percent) && Number(percent) > 0 && Number(percent) <= 100;
    // Appraisals are in whole rupees. Compare paise so the warning matches the displayed amount.
    const limitPaise = Math.round(valuation * Math.round(Number(percent) * 100) / 100);
    const excessPaise = Math.round(principal * 100) - limitPaise;
    const over = valid && appraisalComplete && excessPaise > 0;
    let message = '';
    if (percent) {
        if (!valid) message = 'Enter a percentage above 0 and up to 100, with up to two decimal places.';
        else if (!appraisalComplete) message = 'Complete each ornament valuation to see the limit.';
        else if (!(principal > 0)) message = 'Enter the principal to compare it with the limit.';
        else {
            const limit = rupees.format(limitPaise / 100);
            message = over
                ? `Principal is ${rupees.format(excessPaise / 100)} above the ${limit} limit. You can still issue this pledge.`
                : `Principal is ${excessPaise === 0 ? 'at' : 'within'} the ${limit} limit.`;
        }
    }

    return (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
            <label className="flex items-center gap-2 font-semibold">
                Lending limit (% of pledge value)
                <input type="number" min="0.01" max="100" step="0.01" placeholder="Optional"
                    value={percent} onChange={event => onChange(event.target.value)}
                    className="w-24 rounded border border-slate-300 px-2 py-1 font-mono" />
            </label>
            <span role="status" className={over ? 'font-semibold text-amber-800' : 'text-slate-600'}>{message}</span>
        </div>
    );
}
