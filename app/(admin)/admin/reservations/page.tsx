'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek, eachDayOfInterval } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/admin';
import { bookingFetch, dateKey, timeLabel, tokyoDate, statusLabels, sourceLabels, type ReservationPage, type Reservation, type Block } from '@/lib/admin-reservations';

type View = 'month' | 'week' | 'day' | 'list';
const views: { key: View; label: string }[] = [{key:'month',label:'月'},{key:'week',label:'週'},{key:'day',label:'日'},{key:'list',label:'一覧'}];
const weekdays = ['日','月','火','水','木','金','土'];
const key = (d: Date) => format(d,'yyyy-MM-dd');
const selectClass = 'h-10 rounded-md border bg-background px-3 text-sm';
const tone = (r: Reservation) => r.status === 'canceled' ? 'bg-muted text-muted-foreground line-through' : r.status === 'past' ? 'bg-muted text-foreground' : 'bg-emerald-50 text-emerald-900 border-emerald-200';

export default function ReservationsPage() {
  const [anchor,setAnchor] = useState(tokyoDate);
  const [view,setView] = useState<View>('month');
  const [status,setStatus] = useState('all');
  const [source,setSource] = useState('all');
  const [search,setSearch] = useState('');
  const [rows,setRows] = useState<Reservation[]>([]);
  const [closedDates,setClosedDates] = useState<string[]>([]);
  const [blocks,setBlocks] = useState<Block[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [reload,setReload] = useState(0);
  const range = useMemo(() => {
    const d = parseISO(anchor);
    const from = view === 'month' ? startOfWeek(startOfMonth(d)) : view === 'week' ? startOfWeek(d) : view === 'list' ? startOfMonth(d) : d;
    const to = view === 'month' ? endOfWeek(endOfMonth(d)) : view === 'week' ? endOfWeek(d) : view === 'list' ? endOfMonth(d) : d;
    return { from:key(from),to:key(to),days:eachDayOfInterval({start:from,end:to}) };
  },[anchor,view]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setRows([]); setBlocks([]); setClosedDates([]);
    async function load() {
      try {
        const q = new URLSearchParams({from:range.from,to:range.to});
        const first = await bookingFetch<ReservationPage>('?' + q, {signal:controller.signal});
        const all = [...first.reservations];
        for(let page=2;page<=first.last_page;page++) {
          q.set('page',String(page));
          const next = await bookingFetch<ReservationPage>('?' + q,{signal:controller.signal});
          all.push(...next.reservations);
        }
        if (!controller.signal.aborted) { setRows(all); setBlocks(first.blocks); setClosedDates(first.closed_dates??[]); }
      } catch(e) { if(!controller.signal.aborted) setError(e instanceof Error ? e.message : '予約情報を取得できませんでした。'); }
      finally { if(!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  },[range,reload]);
  const filtered = rows.filter(r => (status==='all'||r.status===status) && (source==='all'||(r.booking_source||'unknown')===source) && (!search.trim()||((r.patient_name||'')+' '+r.menu).toLowerCase().includes(search.trim().toLowerCase())));
  function move(n:number) {
    const d=parseISO(anchor);
    setAnchor(key(view==='month'||view==='list'?addMonths(d,n):view==='week'?addWeeks(d,n):addDays(d,n)));
  }
  const dateTitle = view==='month'||view==='list'?format(parseISO(anchor),'yyyy年M月'):range.from+' ～ '+range.to;
  return <div>
    <PageHeader title="予約管理" description="施術予約・予約枠を一元管理" actions={<div className="flex flex-wrap gap-2"><Link href="/admin/reservations/settings"><Button variant="outline">予約設定</Button></Link><Link href="/admin/reservations/new"><Button><Plus className="mr-2 h-4 w-4"/>新規予約</Button></Link></div>}/>
    <div className="rounded-lg border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="前の期間" onClick={()=>move(-1)}><ChevronLeft className="h-4 w-4"/></Button>
          <h2 className="font-semibold text-sm sm:text-base">{dateTitle}</h2>
          <Button variant="outline" size="icon" aria-label="次の期間" onClick={()=>move(1)}><ChevronRight className="h-4 w-4"/></Button>
          <Button variant="outline" onClick={()=>setAnchor(tokyoDate())}>今日</Button>
        </div>
        <div className="flex gap-1">{views.map(v=><Button key={v.key} size="sm" variant={view===v.key?'default':'outline'} onClick={()=>setView(v.key)}>{v.label}</Button>)}<Button size="icon" variant="ghost" aria-label="再読み込み" onClick={()=>setReload(n=>n+1)}><RefreshCw className="h-4 w-4"/></Button></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="患者名・メニューで検索" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="予約状態" className={selectClass} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">すべての状態</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="予約経路" className={selectClass} value={source} onChange={e=>setSource(e.target.value)}><option value="all">すべての経路</option>{Object.entries(sourceLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}<option value="unknown">未分類</option></select>
      </div>
      {loading?<p role="status" className="py-8 text-center text-muted-foreground">予約情報を読み込み中...</p>:error?<p role="alert" className="rounded border border-destructive/30 p-4 text-destructive">{error}</p>:<>
        <p className="text-sm text-muted-foreground">{filtered.length}件の予約 ・ 予約枠 {blocks.length}件（日本時間）</p>
        {view==='list'?<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="border-b text-muted-foreground"><tr>{['日時','患者名','メニュー','経路','状態'].map(h=><th className="p-3 whitespace-nowrap" key={h}>{h}</th>)}</tr></thead><tbody>{filtered.map(r=><tr key={r.id+'-'+r.event_id} className="border-b"><td className="p-3 whitespace-nowrap"><Link className="font-medium hover:underline" href={'/admin/reservations/'+r.id}>{dateKey(r.start_at)} {timeLabel(r.start_at)}〜{timeLabel(r.end_at)}</Link></td><td className="p-3">{r.patient_name||'未登録'}</td><td className="p-3">{r.menu}</td><td className="p-3">{sourceLabels[r.booking_source||'']||'未分類'}</td><td className="p-3">{statusLabels[r.status]}</td></tr>)}</tbody></table>{!filtered.length&&<p className="p-6 text-center text-muted-foreground">該当する予約はありません。</p>}{blocks.length>0&&<div className="mt-4 border-t pt-3 text-sm"><h3 className="font-medium">予約枠・イベント</h3>{blocks.map(b=><p key={b.id} className="py-1">{dateKey(b.start_date)} {timeLabel(b.start_date)}〜{timeLabel(b.end_date)} {b.name}</p>)}</div>}</div>:
        <div className="overflow-x-auto"><div className={view==='day'?'':'min-w-[700px]'}>
          {view!=='day'&&<div className="grid grid-cols-7 text-center text-sm text-muted-foreground">{weekdays.map(w=><div className="p-2" key={w}>{w}</div>)}</div>}
          <div className={view==='day'?'grid grid-cols-1 border rounded':'grid grid-cols-7 border-l border-t'}>
            {range.days.map(d=>{const day=key(d);const closed=closedDates.includes(day);const items=filtered.filter(r=>dateKey(r.start_at)<=day&&dateKey(r.end_at)>day||(dateKey(r.start_at)<=day&&dateKey(r.end_at)===day&&timeLabel(r.end_at)!=='00:00'));const busy=blocks.filter(b=>dateKey(b.start_date)<=day&&dateKey(b.end_date)>day||(dateKey(b.start_date)<=day&&dateKey(b.end_date)===day&&timeLabel(b.end_date)!=='00:00'));return <div key={day} className={'min-h-[112px] border-b border-r p-2 space-y-1 '+(view==='month'&&day.slice(0,7)!==anchor.slice(0,7)?'bg-muted/40':'')}>
              <div className="flex justify-between items-center"><span className={'text-xs font-medium '+(day===tokyoDate()?'rounded-full bg-primary text-primary-foreground px-2 py-1':'')}>{format(d,'M/d')}</span>{closed?<span className="text-xs text-muted-foreground">休診</span>:day>=tokyoDate()?<Link aria-label={day+'の新規予約'} className="text-muted-foreground hover:text-primary" href={'/admin/reservations/new?date='+day}><Plus className="h-4 w-4"/></Link>:null}</div>
              {items.map(r=><Link key={r.id+'-'+r.event_id} href={'/admin/reservations/'+r.id} className={'block rounded border p-1.5 text-xs break-words '+tone(r)}><span className="font-medium">{timeLabel(r.start_at)}〜{timeLabel(r.end_at)}</span><br/>{r.patient_name||'未登録'}<br/>{r.menu}</Link>)}
              {busy.map(b=><div key={b.id} className="rounded border bg-muted p-1.5 text-xs">{timeLabel(b.start_date)}〜{timeLabel(b.end_date)}<br/>{b.name}</div>)}
            </div>})}
          </div>
        </div></div>}
      </>}
    </div>
  </div>;
}
