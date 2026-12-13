'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/admin';
import { bookingFetch, dateKey, timeLabel, statusLabels, sourceLabels, type Reservation } from '@/lib/admin-reservations';

export default function ReservationDetail({params}:{params:{id:string}}) {
  const id=params.id;
  const [rows,setRows]=useState<Reservation[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  const [confirm,setConfirm]=useState(false);
  const [reason,setReason]=useState('');
  const [saving,setSaving]=useState(false);
  const busy=useRef(false);
  useEffect(()=>{
    const c=new AbortController();
    setLoading(true);setError('');setRows([]);setConfirm(false);
    bookingFetch<{reservations:Reservation[]}>('/'+encodeURIComponent(id),{signal:c.signal})
      .then(d=>{if(!c.signal.aborted)setRows(d.reservations)})
      .catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'予約を取得できませんでした。')})
      .finally(()=>{if(!c.signal.aborted)setLoading(false)});
    return ()=>c.abort();
  },[id,reload]);
  const r=rows[0];
  const editable=rows.length===1&&r?.status==='upcoming'&&new Date(r.start_at).getTime()>Date.now();
  async function cancel(){
    if(!editable||!confirm||busy.current)return;
    busy.current=true;setSaving(true);setError('');
    try{
      const d=await bookingFetch<{reservation:Reservation}>('/'+id+'/cancel',{method:'POST',body:JSON.stringify({expected_revision:r.booking_revision,reason:reason.trim()||null})});
      if(d.reservation?.status!=='canceled')throw Error('キャンセル結果を確認できませんでした。');
      setRows([d.reservation]);setConfirm(false);
    }catch(e){setError((e instanceof Error?e.message:'キャンセル結果を確認できませんでした。')+' 最新情報を再読み込みしてください。')}
    finally{busy.current=false;setSaving(false)}
  }
  return <div className="max-w-3xl">
    <PageHeader title="予約詳細" description={'予約番号：'+id} actions={<Link href="/admin/reservations"><Button variant="outline">予約一覧へ</Button></Link>}/>
    {loading?<p role="status">読み込み中...</p>:<>
      {error&&<div role="alert" className="mb-4 rounded border p-3 text-destructive text-sm">{error}<Button className="ml-2" variant="outline" disabled={saving} onClick={()=>setReload(n=>n+1)}>再読み込み</Button></div>}
      {rows.map((item,i)=><section key={item.event_id+'-'+i} className="rounded-lg border bg-card p-5 mb-4 space-y-4">
        <div className="flex items-center justify-between"><h2 className="font-semibold">{item.menu}</h2><span className="rounded border px-2 py-1 text-sm">{statusLabels[item.status]}</span></div>
        <dl className="grid grid-cols-[auto_1fr] gap-3 text-sm">
          <dt>患者名</dt><dd>{item.patient_id?<Link className="underline" href={'/admin/patients/'+item.patient_id}>{item.patient_name||'患者詳細'}</Link>:item.patient_name||'未登録'}</dd>
          <dt>日時</dt><dd>{dateKey(item.start_at)} {timeLabel(item.start_at)} ～ {dateKey(item.end_at)} {timeLabel(item.end_at)}</dd>
          <dt>施術時間</dt><dd>{Math.round((Date.parse(item.end_at)-Date.parse(item.start_at))/60000)}分</dd>
          <dt>料金</dt><dd>{Number(item.price).toLocaleString('ja-JP')}円</dd>
          <dt>予約経路</dt><dd>{sourceLabels[item.booking_source||'']||'未分類'}</dd>
          <dt>予約メモ</dt><dd className="whitespace-pre-wrap break-all">{item.booking_note||'なし'}</dd>
          <dt>院内専用メモ</dt><dd className="whitespace-pre-wrap break-all">{item.admin_note||'なし'}</dd>
          {item.canceled_date&&<><dt>キャンセル日時</dt><dd>{dateKey(item.canceled_date)} {timeLabel(item.canceled_date)}</dd></>}
        </dl>
      </section>)}
      {r&&editable&&!confirm&&<div className="flex flex-wrap gap-2"><Link href={'/admin/reservations/'+id+'/edit'}><Button>予約を変更する</Button></Link><Button variant="destructive" onClick={()=>setConfirm(true)}>キャンセルする</Button></div>}
      {r&&!editable&&<p className="text-sm text-muted-foreground">開始済み・キャンセル済み・複数枠の予約はこの画面では変更できません。</p>}
      {confirm&&editable&&<section className="rounded-lg border p-5 space-y-3">
        <h2 className="font-semibold">予約キャンセルの確認</h2><p className="text-sm">予約枠を解放します。予約履歴は残ります。現段階では通知は送信されません。</p>
        <label className="block text-sm">理由（任意）<textarea className="block w-full rounded border bg-background p-2 mt-1" rows={3} maxLength={1000} value={reason} disabled={saving} onChange={e=>setReason(e.target.value)}/></label>
        <div className="flex gap-2"><Button variant="outline" disabled={saving} onClick={()=>setConfirm(false)}>戻る</Button><Button variant="destructive" disabled={saving} onClick={()=>void cancel()}>{saving?'処理中...':'キャンセルを確定する'}</Button></div>
      </section>}
    </>}
  </div>;
}
