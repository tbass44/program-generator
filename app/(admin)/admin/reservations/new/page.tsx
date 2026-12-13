'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/admin';
import { bookingFetch, BookingRequestError, tokyoDate, timeLabel, type Availability, type BookingFields, type Reservation } from '@/lib/admin-reservations';

type Patient = { id: string; name: string; kana: string | null; phone: string | null; line_user_id?: string | null };
const menus = ['通常施術（AI姿勢分析＋カウンセリング）','初回施術','美容施術','カウンセリング','その他'];
const fieldClass = 'w-full rounded-md border bg-background px-3 py-2 text-sm';
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const validId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function NewReservationForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialDate = params.get('date') || '';
  const initialPatient = params.get('patient_id') || '';
  const [date,setDate] = useState(validDate(initialDate)&&initialDate>=tokyoDate()?initialDate:tokyoDate());
  const [patient,setPatient] = useState<Patient|null>(null);
  const [patients,setPatients] = useState<Patient[]>([]);
  const [query,setQuery] = useState('');
  const [patientError,setPatientError] = useState('');
  const [patientLoading,setPatientLoading] = useState(false);
  const [menu,setMenu] = useState(menus[0]);
  const [customMenu,setCustomMenu] = useState('');
  const [price,setPrice] = useState('');
  const [standardPrice,setStandardPrice] = useState(0);
  const [defaultsReady,setDefaultsReady] = useState(false);
  const [defaultsError,setDefaultsError] = useState('');
  const [defaultsReload,setDefaultsReload] = useState(0);
  const [duration,setDuration] = useState(90);
  const [slot,setSlot] = useState('');
  const [availability,setAvailability] = useState<Availability|null>(null);
  const [slotError,setSlotError] = useState('');
  const [loading,setLoading] = useState(true);
  const [reload,setReload] = useState(0);
  const [note,setNote] = useState('');
  const [adminNote,setAdminNote] = useState('');
  const [notifyLine,setNotifyLine] = useState(false);
  const [confirm,setConfirm] = useState(false);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [uncertain,setUncertain] = useState(false);
  const attempt = useRef<{ payload: string; key: string }|null>(null);
  const busy = useRef(false);
  const manualPatient = useRef(false);

  useEffect(()=>{
    const c=new AbortController();
    setDefaultsReady(false);setDefaultsError('');
    bookingFetch<{settings:{price:number;duration_minutes:number}}>('/settings',{signal:c.signal})
      .then(({settings})=>{
        if(!Number.isInteger(settings.price)||settings.price<0||settings.price>1000000||![30,60,90,120].includes(settings.duration_minutes))throw Error('標準施術設定が不正です。');
        if(!c.signal.aborted){setStandardPrice(settings.price);setDuration(settings.duration_minutes);setDefaultsReady(true);}
      })
      .catch(e=>{if(!c.signal.aborted)setDefaultsError(e instanceof Error?e.message:'予約設定を取得できませんでした。');});
    return ()=>c.abort();
  },[defaultsReload]);
  useEffect(()=>{
    if(!validId(initialPatient)) return;
    const controller=new AbortController();
    fetch('/api/admin/patients/'+initialPatient,{cache:'no-store',signal:controller.signal})
      .then(async r=>{if(!r.ok)throw Error();return r.json()})
      .then(d=>{if(!controller.signal.aborted&&!manualPatient.current)setPatient(d.patient)})
      .catch(()=>{if(!controller.signal.aborted&&!manualPatient.current)setPatientError('指定された患者を取得できませんでした。検索から選択してください。')});
    return ()=>controller.abort();
  },[initialPatient]);
  useEffect(()=>{
    if(patient||confirm)return;
    const controller=new AbortController();
    setPatientLoading(true);setPatientError('');
    const timer=window.setTimeout(async()=>{
      try{
        // Existing patient search uses PostgREST filter syntax; remove control punctuation.
        const q=query.trim().replace(/[(),.%_*"\\]/g,' ').trim();
        const res=await fetch('/api/admin/patients?'+new URLSearchParams({q}),{cache:'no-store',signal:controller.signal});
        const data=await res.json();
        if(!res.ok||!Array.isArray(data.patients))throw Error();
        if(!controller.signal.aborted)setPatients(data.patients);
      }catch{if(!controller.signal.aborted){setPatients([]);setPatientError('患者一覧を取得できませんでした。')}}
      finally{if(!controller.signal.aborted)setPatientLoading(false)}
    },250);
    return ()=>{window.clearTimeout(timer);controller.abort()};
  },[query,patient,confirm]);
  useEffect(()=>{
    const controller=new AbortController();
    setSlot('');setAvailability(null);setSlotError('');
    if(!defaultsReady||!validDate(date)||date<tokyoDate()){setLoading(false);return ()=>controller.abort()}
    setLoading(true);
    bookingFetch<Availability>('/availability?'+new URLSearchParams({date,duration_minutes:String(duration)}),{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setAvailability(data)})
      .catch(e=>{if(!controller.signal.aborted)setSlotError(e instanceof Error?e.message:'空き時間を取得できませんでした。')})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[date,duration,reload,defaultsReady]);
  const lineAvailable=/^U[0-9a-fA-F]{32}$/.test(patient?.line_user_id||'');
  const chosen=availability?.slots.find(s=>s.start_at===slot&&s.available);
  const menuName=(menu==='その他'?customMenu:menu).trim();
  const effectivePrice=price.trim()===''?standardPrice:Number(price);
  const valid=defaultsReady&&!!patient&&!!chosen&&menuName.length>0&&Number.isInteger(effectivePrice)&&effectivePrice>=0&&effectivePrice<=1000000&&!loading;
  function review(e:React.FormEvent){e.preventDefault();if(valid){setError('');setConfirm(true)}}
  async function submit(){
    if(!valid||!patient||busy.current)return;
    const fields:BookingFields={menu:menuName,price:price.trim()===''?null:effectivePrice,start_at:slot,duration_minutes:duration,booking_note:note.trim()||null,admin_note:adminNote.trim()||null};
    const payload=JSON.stringify({...fields,patient_id:patient.id,notify:{line:lineAvailable&&notifyLine}});
    if(!attempt.current||attempt.current.payload!==payload)attempt.current={payload,key:crypto.randomUUID()};
    busy.current=true;setSaving(true);setError('');
    try{
      const result=await bookingFetch<{reservation:Reservation;replayed:boolean}>('',{method:'POST',body:JSON.stringify({...JSON.parse(payload),idempotency_key:attempt.current.key})});
      if(!result.reservation?.id)throw Error('登録結果を確認できませんでした。');
      router.replace('/admin/reservations/'+result.reservation.id);
    }catch(e){
      // Keep the same key and payload for retry even if the first response was lost.
      if (!uncertain && e instanceof BookingRequestError && [400,401,403,404,409,415,422,429].includes(e.status)) {
        setError(e.message); return;
      }
      setUncertain(true);setError((e instanceof Error?e.message:'登録結果を確認できませんでした。')+' 同じ内容で再試行するか、予約一覧で登録状況を確認してください。');
    }finally{busy.current=false;setSaving(false)}
  }
  return <div className="max-w-3xl">
    <PageHeader title="新規予約" description="患者の施術予約を登録します" actions={<Link href="/admin/reservations"><Button variant="outline">予約一覧へ</Button></Link>}/>
    {confirm?<div className="rounded-lg border bg-card p-5 space-y-4">
      <h2 className="font-semibold">予約内容の確認</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-3 text-sm">
        <dt>患者</dt><dd>{patient?.name}</dd><dt>施術メニュー</dt><dd>{menuName}</dd><dt>料金</dt><dd>{price.trim()===''?'未入力（通知に表示しない）':effectivePrice.toLocaleString('ja-JP')+'円'}</dd>
        <dt>日時</dt><dd>{date} {chosen&&timeLabel(chosen.start_at)}〜{chosen&&timeLabel(chosen.end_at)}（{duration}分）</dd>
        <dt>共有メモ</dt><dd className="whitespace-pre-wrap break-all">{note||'なし'}</dd><dt>院内メモ</dt><dd className="whitespace-pre-wrap break-all">{adminNote||'なし'}</dd>
      </dl>
      <p className="text-sm text-muted-foreground">LINE通知：{lineAvailable&&notifyLine?'送信する':'送信しない'}</p>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={saving||uncertain} onClick={()=>setConfirm(false)}>入力に戻る</Button><Button disabled={saving||!valid} onClick={()=>void submit()}>{saving?'登録中...':uncertain?'同じ内容で再試行':'予約を登録する'}</Button>{uncertain&&<Link href="/admin/reservations"><Button variant="outline">予約一覧で確認</Button></Link>}</div>
    </div>:<form onSubmit={review} className="space-y-4">
      <section className="rounded-lg border bg-card p-5 space-y-3">
        <h2 className="font-semibold">1. 患者選択</h2>
        {patient?<div className="flex items-center justify-between gap-2 rounded border p-3"><div><p className="font-medium">{patient.name}</p><p className="text-xs text-muted-foreground">{patient.kana||''} {patient.phone||''}</p></div><Button type="button" variant="outline" onClick={()=>{manualPatient.current=true;setPatient(null);setNotifyLine(false)}}>変更</Button></div>:<>
          <Input aria-label="患者検索" placeholder="氏名・カナ・電話番号で検索" value={query} onChange={e=>{manualPatient.current=true;setQuery(e.target.value)}}/>
          {patientLoading?<p role="status" className="text-sm text-muted-foreground">検索中...</p>:<div className="max-h-52 overflow-y-auto divide-y rounded border">{patients.slice(0,50).map(p=><button type="button" key={p.id} onClick={()=>{manualPatient.current=true;setPatient(p);setNotifyLine(false)}} className="block w-full text-left p-3 hover:bg-accent"><span className="font-medium">{p.name}</span><span className="ml-2 text-xs text-muted-foreground">{p.kana||''} {p.phone||''}</span></button>)}{!patients.length&&<p className="p-3 text-sm text-muted-foreground">該当患者なし</p>}{patients.length>50&&<p className="p-3 text-xs text-muted-foreground">検索条件を絞り込んでください。</p>}</div>}
        </>}
        {patientError&&<p role="alert" className="text-sm text-destructive">{patientError}</p>}
      </section>
      <section className="rounded-lg border bg-card p-5 space-y-3">
        <h2 className="font-semibold">2. 施術内容</h2>
        {!defaultsReady&&<div role="status" className="text-sm">{defaultsError||"標準施術設定を読み込み中..."}{defaultsError&&<Button type="button" variant="outline" onClick={()=>setDefaultsReload(n=>n+1)}>再試行</Button>}</div>}
        <label className="block text-sm">施術メニュー<select className={fieldClass+' mt-1'} value={menu} onChange={e=>setMenu(e.target.value)}>{menus.map(m=><option key={m}>{m}</option>)}</select></label>
        {menu==='その他'&&<Input required maxLength={255} aria-label="メニュー名" value={customMenu} onChange={e=>setCustomMenu(e.target.value)}/>}
        <div className="grid grid-cols-2 gap-3"><label className="text-sm">料金（円・任意）<Input className="mt-1" type="number" min={0} max={1000000} step={1} disabled={!defaultsReady} placeholder="未入力可" value={price} onChange={e=>setPrice(e.target.value)}/><span className="mt-1 block text-xs text-muted-foreground">未入力の場合は通知に料金を表示しません。院内記録には標準料金を適用します。無料の場合は0を入力。</span></label><label className="text-sm">施術時間<select className={fieldClass+' mt-1'} disabled={!defaultsReady} value={duration} onChange={e=>{setSlot('');setDuration(Number(e.target.value))}}>{[30,60,90,120].map(n=><option key={n} value={n}>{n}分</option>)}</select></label></div>
      </section>
      <section className="rounded-lg border bg-card p-5 space-y-3">
        <h2 className="font-semibold">3. 予約日時（日本時間）</h2>
        <div className="flex items-end gap-2"><label className="flex-1 text-sm">予約日<Input className="mt-1" type="date" required min={tokyoDate()} value={date} onChange={e=>{setSlot('');setDate(e.target.value)}}/></label><Button type="button" variant="outline" onClick={()=>{setSlot('');setReload(n=>n+1)}}>空き状況更新</Button></div>
        {loading?<p role="status" className="text-sm">空き状況を確認中...</p>:slotError?<p role="alert" className="text-sm text-destructive">{slotError}</p>:availability?.closed?<p className="text-sm">休診日です。</p>:availability?<><div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{availability.slots.map(s=><Button type="button" key={s.start_at} disabled={!s.available} variant={slot===s.start_at?'default':'outline'} aria-pressed={slot===s.start_at} onClick={()=>setSlot(s.start_at)}>{timeLabel(s.start_at)}</Button>)}</div>{!availability.slots.some(s=>s.available)&&<p className="text-sm">空き時間がありません。</p>}</>:null}
        {chosen&&<p className="text-sm font-medium">選択：{timeLabel(chosen.start_at)}〜{timeLabel(chosen.end_at)}</p>}
      </section>
      <section className="rounded-lg border bg-card p-5 space-y-3">
        <h2 className="font-semibold">4. メモ</h2>
        <label className="block text-sm">予約メモ（共有用）<textarea className={fieldClass+' mt-1'} rows={3} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label>
        <label className="block text-sm">院内専用メモ（患者非公開）<textarea className={fieldClass+' mt-1'} rows={3} maxLength={3000} value={adminNote} onChange={e=>setAdminNote(e.target.value)}/></label>
      </section>
      <section className="rounded-lg border bg-card p-5 space-y-2">
        <h2 className="font-semibold">5. 予約通知</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lineAvailable&&notifyLine} disabled={!lineAvailable} onChange={e=>setNotifyLine(e.target.checked)}/>LINEで予約完了を通知する</label>
        {!lineAvailable&&<p className="text-sm text-muted-foreground">LINE連携済みの患者を選択すると通知できます。</p>}
      </section>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={!valid}>予約内容を確認する</Button>
    </form>}
  </div>;
}
export default function NewReservationPage(){return <Suspense fallback={<p>読み込み中...</p>}><NewReservationForm/></Suspense>}
