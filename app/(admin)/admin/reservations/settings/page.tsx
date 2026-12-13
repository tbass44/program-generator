'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/admin';
import { bookingFetch, tokyoDate, BookingRequestError } from '@/lib/admin-reservations';

type Settings = { opening_time:string; last_start_time:string; closing_time:string; interval_minutes:number; duration_minutes:number; advance_days:number; lead_minutes:number; price:number; open_weekdays:number[] };
type Holiday = {id:number;date:string;memo:string|null};
const weekdays = ['月','火','水','木','金','土','日'];
const selectClass = 'h-10 w-full rounded-md border bg-background px-3 text-sm';
export default function SettingsPage() {
  const [settings,setSettings] = useState<Settings|null>(null);
  const [original,setOriginal] = useState<Settings|null>(null);
  const [holidays,setHolidays] = useState<Holiday[]>([]);
  const [date,setDate] = useState(tokyoDate);
  const [memo,setMemo] = useState('');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [reload,setReload] = useState(0);
  const lock = useRef(false);
  useEffect(()=>{
    const c = new AbortController();
    setLoading(true);setError('');
    Promise.all([bookingFetch<{settings:Settings}>('/settings',{signal:c.signal}),bookingFetch<{holidays:Holiday[]}>('/holidays',{signal:c.signal})])
      .then(([s,h])=>{if(!c.signal.aborted){setSettings(s.settings);setOriginal(s.settings);setHolidays(h.holidays);}})
      .catch(e=>{if(!c.signal.aborted){setSettings(null);setError(e instanceof Error?e.message:'設定を取得できませんでした。');}})
      .finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return ()=>c.abort();
  },[reload]);
  function change<K extends keyof Settings>(key:K,value:Settings[K]) {setSettings(s=>s?{...s,[key]:value}:s);}
  async function run(action:()=>Promise<void>, holiday=false) {
    if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
    try {await action();}
    catch(e){setError(holiday&&e instanceof BookingRequestError&&e.status===409?'既存予約または競合があるため休診日を変更できません。予約一覧を確認してください。':e instanceof Error?e.message:'処理に失敗しました。');}
    finally{lock.current=false;setBusy(false);}
  }
  const dirty=JSON.stringify(settings)!==JSON.stringify(original);
  async function save(){
    if(!settings||!dirty||!window.confirm('公式サイト・MyCareの予約受付条件を変更します。既存予約は変更されません。保存しますか？'))return;
    await run(async()=>{const r=await bookingFetch<{settings:Settings}>('/settings',{method:'PATCH',body:JSON.stringify(settings)});setSettings(r.settings);setOriginal(r.settings);setNotice('予約設定を保存しました。');});
  }
  async function refreshHolidays(){const r=await bookingFetch<{holidays:Holiday[]}>('/holidays');setHolidays(r.holidays);}
  async function add(){
    if(!date||date<tokyoDate()||holidays.some(h=>h.date===date))return;
    await run(async()=>{await bookingFetch('/holidays',{method:'POST',body:JSON.stringify({date,memo:memo.trim()||null})});await refreshHolidays();setMemo('');setNotice('休診日を登録しました。');},true);
  }
  async function remove(h:Holiday){
    if(!window.confirm(h.date+' の休診日を解除しますか？'))return;
    await run(async()=>{await bookingFetch('/holidays/'+h.id,{method:'DELETE',body:'{}'});await refreshHolidays();setNotice('休診日を解除しました。');},true);
  }
  return <div className="space-y-5">
    <PageHeader title="予約設定" description="公式サイトとMyCareの通常施術予約に共通で適用されます。" actions={<Link href="/admin/reservations"><Button variant="outline">予約管理に戻る</Button></Link>}/>
    {error&&<p role="alert" className="rounded-md border border-destructive/30 p-3 text-destructive">{error}</p>}
    {notice&&<p role="status" className="rounded-md border p-3">{notice}</p>}
    <Button variant="outline" disabled={busy||loading} onClick={()=>{if(!dirty||window.confirm('未保存の変更を破棄しますか？'))setReload(n=>n+1);}}>再読み込み</Button>
    {loading?<p role="status">設定を読み込み中...</p>:settings&&<>
      <form className="rounded-lg border bg-card p-5 space-y-5" onSubmit={e=>{e.preventDefault();void save();}}>
        <h2 className="font-semibold text-lg">営業時間・予約条件</h2>
        <fieldset disabled={busy} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            {([['opening_time','営業開始'],['last_start_time','最終予約開始'],['closing_time','営業終了']] as const).map(([key,label])=><label key={key} className="space-y-1 text-sm block"><span>{label}</span><Input type="time" required value={settings[key]} onChange={e=>change(key,e.target.value)}/></label>)}
          </div>
          <div><p className="text-sm mb-2">営業曜日</p><div className="flex flex-wrap gap-3">{weekdays.map((day,i)=><label key={day} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.open_weekdays.includes(i+1)} onChange={e=>change('open_weekdays',e.target.checked?[...settings.open_weekdays,i+1].sort((a,b)=>a-b):settings.open_weekdays.filter(n=>n!==i+1))}/>{day}</label>)}</div></div>
          <div className="grid gap-4 sm:grid-cols-2">
            {([['interval_minutes','予約間隔',[15,30,60]],['duration_minutes','標準施術時間',[30,60,90,120]]] as const).map(([key,label,options])=><label key={key} className="space-y-1 text-sm block"><span>{label}</span><select className={selectClass} value={settings[key]} onChange={e=>change(key,Number(e.target.value))}>{options.map(n=><option key={n} value={n}>{n}分</option>)}</select></label>)}
            {([['advance_days','患者予約受付期間（日）',1,365],['lead_minutes','患者直前予約制限（分）',0,1440],['price','標準施術料金（円）',0,1000000]] as const).map(([key,label,min,max])=><label key={key} className="space-y-1 text-sm block"><span>{label}</span><Input type="number" required min={min} max={max} step={1} value={settings[key]} onChange={e=>change(key,e.target.valueAsNumber)}/></label>)}
          </div>
          <p className="text-sm text-muted-foreground">既存予約は変更されません。受付期間と直前予約制限は患者側の予約に適用されます。</p>
          <Button type="submit" disabled={busy||!dirty||!settings.open_weekdays.length}>設定を保存</Button>
        </fieldset>
      </form>
      <section className="rounded-lg border bg-card p-5 space-y-4">
        <h2 className="font-semibold text-lg">臨時休診日</h2>
        <p className="text-sm text-muted-foreground">予約が入っている日は登録できません。休診日の解除後も通常の営業条件が適用されます。</p>
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();void add();}}>
          <label className="block text-sm space-y-1"><span>休診日</span><Input type="date" required min={tokyoDate()} value={date} disabled={busy} onChange={e=>setDate(e.target.value)}/></label>
          <label className="block text-sm space-y-1"><span>理由・メモ（任意）</span><Input value={memo} maxLength={1000} disabled={busy} onChange={e=>setMemo(e.target.value)}/></label>
          <Button type="submit" disabled={busy||!date||date<tokyoDate()||holidays.some(h=>h.date===date)}>休診日を登録</Button>
        </form>
        <div className="divide-y">{holidays.length===0?<p className="text-sm text-muted-foreground py-3">登録済みの休診日はありません。</p>:holidays.map(h=><div key={h.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-medium">{h.date}</p><p className="text-sm break-words text-muted-foreground">{h.memo||'休診日'}</p></div><Button variant="outline" size="sm" disabled={busy} onClick={()=>void remove(h)}>解除</Button></div>)}</div>
      </section>
    </>}
  </div>;
}
