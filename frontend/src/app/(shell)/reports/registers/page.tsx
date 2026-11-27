'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { csvRow, saveCsv } from '@/lib/api/reports';
import { getActiveBook } from '@/lib/auth/session';

type Register = { title: string; columns: string[]; total: number; rows: {rowId: string; loanId: string; cells: string[]}[] };
const control = 'block rounded border border-slate-300 bg-white px-2 py-1.5 text-sm';

function RegistersContent() {
    const searchParams = useSearchParams();
    const [id, setId] = useState(() => searchParams.get('register') || 'pledges');
    const [start, setStart] = useState('');
    const [end, setEnd] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [hidden, setHidden] = useState<string[]>([]);
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const book = getActiveBook();
    const catalog = useQuery({queryKey: ['register-list', book], queryFn: () => apiFetch<{id:string; title:string}[]>('/reports/registers')});
    const url = '/reports/registers/' + id + '?' + new URLSearchParams({start, end, search, page: String(page)});
    const report = useQuery({queryKey: ['register', book, url], queryFn: () => apiFetch<Register>(url)});
    const data = report.data;
    const visible = (values: string[], columns: string[]) => values.filter((_, i) => !hidden.includes(columns[i]));
    async function download() {
        setExporting(true);
        setExportError('');
        try {
            const all = await apiFetch<Register>(url + '&all=1');
            const lines = [all.columns, ...all.rows.map(row => row.cells)].map(row => csvRow(visible(row, all.columns)));
            saveCsv(lines.join('\r\n'), id);
        } catch (e) { setExportError((e as Error).message); }
        finally { setExporting(false); }
    }
    return <div className="mx-auto max-w-screen-2xl space-y-5 p-4 sm:p-6">
        <Link href="/reports" className="text-sm text-slate-600 underline">Shop reports</Link>
        <h1 className="text-2xl font-semibold">Detailed registers</h1>
        <div className="flex flex-wrap items-end gap-3 text-xs text-slate-600">
            <label>Register<select className={control} value={id} onChange={e => {setId(e.target.value);setPage(1);setHidden([]);}}>
                {catalog.data?.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select></label>
            <label>From<input className={control} type="date" value={start} onChange={e=>{setStart(e.target.value);setPage(1);}} /></label>
            <label>Through<input className={control} type="date" value={end} onChange={e=>{setEnd(e.target.value);setPage(1);}} /></label>
            <label>Search register<input className={control} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} /></label>
            <button disabled={!data || exporting} onClick={download} className={control}>{exporting ? 'Exporting…' : 'Export all matching rows'}</button>
        </div>
        {(report.error || catalog.error || exportError) && <p role="alert" className="text-red-700">{report.error?.message || catalog.error?.message || exportError}</p>}
        {report.isLoading && <p role="status">Loading register…</p>}
        {data && <>
            <div className="flex items-center justify-between"><h2 className="font-semibold">{data.title} · {data.total.toLocaleString('en-IN')} records</h2>
                <details className="relative"><summary className="cursor-pointer text-sm">Columns</summary>
                    <div className="absolute right-0 z-10 w-52 rounded border bg-white p-3 shadow">
                        {data.columns.map(col => <label className="block text-sm" key={col}><input type="checkbox" checked={!hidden.includes(col)}
                            disabled={!hidden.includes(col) && hidden.length === data.columns.length - 1}
                            onChange={()=>setHidden(hidden.includes(col) ? hidden.filter(h=>h!==col) : [...hidden,col])}/> {col}</label>)}
                    </div></details></div>
            <div className="overflow-auto rounded-lg border"><table className="w-full whitespace-nowrap text-left text-sm">
                <thead className="bg-slate-100 text-xs text-slate-600"><tr>{visible(data.columns,data.columns).map(col=><th key={col} className="p-2">{col}</th>)}<th className="p-2">Loan</th></tr></thead>
                <tbody>{data.rows.map(r=><tr key={r.rowId} className="border-t">{visible(r.cells,data.columns).map((v,j)=><td key={j} className="p-2 tabular-nums">{v || '—'}</td>)}<td className="p-2">{r.loanId && <Link href={'/loans/'+r.loanId} className="text-amber-800 underline">Open</Link>}</td></tr>)}</tbody>
            </table>{!data.total && <p className="p-4 text-slate-500">No matching records.</p>}</div>
            <div className="flex items-center gap-3 text-sm"><button disabled={page===1} className={control} onClick={()=>setPage(page-1)}>Previous</button>
                Page {page} of {Math.max(1,Math.ceil(data.total/100))}
                <button disabled={page*100>=data.total} className={control} onClick={()=>setPage(page+1)}>Next</button></div>
        </>}
    </div>;
}

export default function RegistersPage() {
    return <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading register…</div>}><RegistersContent /></Suspense>;
}
