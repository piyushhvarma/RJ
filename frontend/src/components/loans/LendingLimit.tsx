'use client';

const rupees = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

export function LendingLimit({ percent, onChange, valuation, appraisalComplete, principal, compact = false }: {
    percent: string;
    onChange: (value: string) => void;
    valuation: number;
    appraisalComplete: boolean;
    principal: number;
    compact?: boolean;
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

    if (compact) {
        return (
            <div className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${over ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
                <label className="flex items-center gap-1.5 font-semibold text-slate-700 whitespace-nowrap">
                    Limit
                    <input type="number" min="0.01" max="100" step="0.01" placeholder="%"
                        value={percent} onChange={event => onChange(event.target.value)}
                        className="h-7 w-16 rounded border border-slate-300 bg-white px-2 font-mono text-xs focus:border-amber-500 focus:outline-none" />
                    <span className="font-normal text-slate-500">%</span>
                </label>
                {message && (
                    <span role="status" className={`max-w-[240px] truncate text-[11px] ${over ? 'font-semibold text-amber-800' : 'text-slate-600'}`} title={message}>
                        {message}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div className={`flex flex-wrap items-center gap-4 rounded-2xl border px-4 py-3 shadow-sm ${over ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
            <label className="flex items-center gap-3 font-semibold text-slate-800">
                Lending limit
                <input type="number" min="0.01" max="100" step="0.01" placeholder="Optional"
                    value={percent} onChange={event => onChange(event.target.value)}
                    className="h-10 w-28 rounded-lg border border-slate-300 bg-white px-3 font-mono focus:border-amber-500 focus:outline-none" />
                <span className="text-sm font-normal text-slate-500">% of pledged value</span>
            </label>
            <span role="status" className={over ? 'font-semibold text-amber-800' : 'text-slate-600'}>{message}</span>
        </div>
    );
}
