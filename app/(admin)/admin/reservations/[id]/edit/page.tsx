'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/admin';
import { bookingFetch, BookingRequestError, dateKey, timeLabel, tokyoDate, type Reservation, type Availability } from '@/lib/admin-reservations';

const field='w-full rounded-md border bg-background p-2 text-sm';
function EditForm({r}:{r:Reservation}){
  const router=useRouter();
  const [menu,setMenu]=useState(r.menu);
  const [price,setPrice]=useState(String(r.price));
  const [date,setDate]=useState(dateKey(r.start_at));
  const [duration,setDuration]=useState(Math.round((Date.parse(r.end_at)-Date.parse(r.start_at))/60000));
  const [slot,setSlot]=useState(r.start_at);
  const [note,setNote]=useState(r.booking_note||'');
  const [adminNote,setAdminNote]=useState(r.admin_note||'');
  const [reason,setReason]=useState('');
  const [availability,setAvailability]=useState<Availability|null>(null);
  const [loading,setLoading]=useState(true);
  const [slotError,setSlotError]=useState('');
  const [error,setError]=useState('');
  const [confirm,setConfirm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [uncertain,setUncertain]=useState(false);
  const [reload,setReload]=useState(0);
  const busy=useRef(false);
  useEffect(()=>{
    const c=new AbortController();
    setAvailability(null);setSlotError('');setLoading(true);
    if(!date||date<tokyoDate()||![30,60,90,120].includes(duration)){setLoading(false);return ()=>c.abort()}
    bookingFetch<Availability>('/availability?'+new URLSearchParams({date,duration_minutes:String(duration),reservation_id:String(r.id)}),{signal:c.signal})
      .then(d=>{if(!c.signal.aborted){setAvailability(d);setSlot(old=>d.slots.find(s=>s.available&&Date.parse(s.start_at)===Date.parse(old))?.start_at||'')}})
      .catch(e=>{if(!c.signal.aborted)setSlotError(e instanceof Error?e.message:'空き状況を取得できませんでした。')})
      .finally(()=>{if(!c.signal.aborted)setLoading(false)});
    return ()=>c.abort();
  },[date,duration,r.id,reload]);
  const chosen=availability?.slots.find(s=>s.available&&s.start_at===slot);
  const valid=!!chosen&&!loading&&menu.trim().length>0&&price.trim()!==''&&Number.isInteger(Number(price))&&Number(price)>=0&&Number(price)<=1000000;
  async function save(){
    if(!valid||!confirm||busy.current)return;
    busy.current=true;setSaving(true);setError('');
    try{
      const d=await bookingFetch<{reservation:Reservation}>('/'+r.id,{method:'PATCH',body:JSON.stringify({expected_revision:r.booking_revision,menu:menu.trim(),price:Number(price),start_at:slot,duration_minutes:duration,booking_note:note.trim()||null,admin_note:adminNote.trim()||null,reason:reason.trim()||null})});
      if(d.reservation?.id!==r.id)throw Error('変更結果を確認できませんでした。');
      router.replace('/admin/reservations/'+r.id);
    }catch(e){
      setUncertain(!(e instanceof BookingRequestError)||e.status>=500||e.status===409);
      setError((e instanceof Error?e.message:'変更結果を確認できませんでした。')+' 予約詳細で最新情報を確認してください。');
    }finally{busy.current=false;setSaving(false)}
  }
  return confirm?<section className="rounded-lg border bg-card p-5 space-y-4">
    <h2 className="font-semibold">変更内容の確認</h2>
    <dl className="grid grid-cols-[auto_1fr] gap-3 text-sm">
      <dt>患者</dt><dd>{r.patient_name||'未登録'}</dd><dt>変更前</dt><dd>{dateKey(r.start_at)} {timeLabel(r.start_at)}〜{timeLabel(r.end_at)}</dd>
      <dt>変更後</dt><dd>{date} {chosen&&timeLabel(chosen.start_at)}〜{chosen&&timeLabel(chosen.end_at)}</dd><dt>メニュー</dt><dd>{menu}</dd><dt>料金</dt><dd>{Number(price).toLocaleString()}円</dd>
      <dt>共有メモ</dt><dd className="whitespace-pre-wrap break-all">{note||'なし'}</dd><dt>院内メモ</dt><dd className="whitespace-pre-wrap break-all">{adminNote||'なし'}</dd><dt>理由</dt><dd>{reason||'なし'}</dd>
    </dl><p className="text-sm text-muted-foreground">現段階では変更通知は送信されません。</p>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={saving||uncertain} onClick={()=>setConfirm(false)}>入力に戻る</Button><Button disabled={!valid||saving||uncertain} onClick={()=>void save()}>{saving?'変更中...':'変更を確定する'}</Button>{uncertain&&<Link href={'/admin/reservations/'+r.id}><Button variant="outline">予約詳細で確認</Button></Link>}</div>
  </section>:<form className="space-y-4" onSubmit={e=>{e.preventDefault();if(valid){setError('');setConfirm(true)}}}>
    <section className="rounded-lg border bg-card p-5 space-y-3"><h2 className="font-semibold">施術内容</h2><p className="text-sm">患者：{r.patient_name||'未登録'}</p>
      <label className="block text-sm">メニュー<Input required maxLength={255} value={menu} onChange={e=>setMenu(e.target.value)}/></label>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm">料金（円）<Input type="number" required min={0} max={1000000} step={1} value={price} onChange={e=>setPrice(e.target.value)}/></label><label className="text-sm">施術時間<select className={field} value={duration} onChange={e=>{setSlot('');setDuration(Number(e.target.value))}}>{![30,60,90,120].includes(duration)&&<option value={duration} disabled>{duration}分（変更してください）</option>}{[30,60,90,120].map(n=><option key={n} value={n}>{n}分</option>)}</select></label></div>
    </section>
    <section className="rounded-lg border bg-card p-5 space-y-3"><h2 className="font-semibold">予約日時（日本時間）</h2><div className="flex items-end gap-2"><label className="flex-1 text-sm">日付<Input type="date" required min={tokyoDate()} value={date} onChange={e=>{setSlot('');setDate(e.target.value)}}/></label><Button type="button" variant="outline" onClick={()=>setReload(n=>n+1)}>空き状況更新</Button></div>
      {loading?<p role="status">確認中...</p>:slotError?<p role="alert" className="text-destructive text-sm">{slotError}</p>:availability?.closed?<p>休診日です。</p>:availability?<div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{availability.slots.map(s=><Button key={s.start_at} type="button" disabled={!s.available} aria-pressed={slot===s.start_at} variant={slot===s.start_at?'default':'outline'} onClick={()=>setSlot(s.start_at)}>{timeLabel(s.start_at)}</Button>)}</div>:null}
      {chosen&&<p className="text-sm">{timeLabel(chosen.start_at)}〜{timeLabel(chosen.end_at)}</p>}
    </section>
    <section className="rounded-lg border bg-card p-5 space-y-3"><h2 className="font-semibold">メモ・変更理由</h2><label className="block text-sm">予約メモ（共有用）<textarea className={field} rows={3} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label><label className="block text-sm">院内専用メモ（患者非公開）<textarea className={field} rows={3} maxLength={3000} value={adminNote} onChange={e=>setAdminNote(e.target.value)}/></label><label className="block text-sm">変更理由（任意）<textarea className={field} rows={2} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label></section>
    <Button type="submit" disabled={!valid}>変更内容を確認する</Button>
  </form>;
}
export default function EditReservation({params}:{params:{id:string}}){
  const [rows,setRows]=useState<Reservation[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    const c=new AbortController();setLoading(true);setError('');setRows([]);
    bookingFetch<{reservations:Reservation[]}>('/'+encodeURIComponent(params.id),{signal:c.signal})
      .then(d=>{if(!c.signal.aborted)setRows(d.reservations)})
      .catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'予約を取得できませんでした。')})
      .finally(()=>{if(!c.signal.aborted)setLoading(false)});
    return ()=>c.abort();
  },[params.id]);
  const r=rows[0];
  return <div className="max-w-3xl"><PageHeader title="予約変更" description={'予約番号：'+params.id} actions={<Link href={'/admin/reservations/'+encodeURIComponent(params.id)}><Button variant="outline">予約詳細へ</Button></Link>}/>
    {loading?<p role="status">読み込み中...</p>:error?<p role="alert" className="text-destructive">{error}</p>:rows.length===1&&r.status==='upcoming'&&Date.parse(r.start_at)>Date.now()?<EditForm key={r.id+'-'+r.booking_revision} r={r}/>:<p>この予約は変更できません。</p>}
  </div>;
}
