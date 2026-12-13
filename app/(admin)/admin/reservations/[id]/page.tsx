'use client';
import { useEffect, useState } from 'react';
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
  useEffect(()=>{
    const c=new AbortController();
    setLoading(true);setError('');setRows([]);
    bookingFetch<{reservations:Reservation[]}>('/'+encodeURIComponent(id),{signal:c.signal})
      .then(d=>{if(!c.signal.aborted)setRows(d.reservations)})
      .catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'予約を取得できませんでした。')})
      .finally(()=>{if(!c.signal.aborted)setLoading(false)});
    return ()=>c.abort();
  },[id,reload]);
  const r=rows[0];
  const editable=rows.length===1&&r?.status==='upcoming'&&new Date(r.start_at).getTime()>Date.now();
  return <div className="max-w-3xl">
    <PageHeader title="予約詳細" description={'予約番号：'+id} actions={<Link href="/admin/reservations"><Button variant="outline">予約一覧へ</Button></Link>}/>
    {loading?<p role="status">読み込み中...</p>:<>
      {error&&<div role="alert" className="mb-4 rounded border p-3 text-destructive text-sm">{error}<Button className="ml-2" variant="outline" onClick={()=>setReload(n=>n+1)}>再読み込み</Button></div>}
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
      {r&&editable&&<div className="flex flex-wrap gap-2"><Link href={'/admin/reservations/'+id+'/edit'}><Button>予約を変更する</Button></Link></div>}
      {r&&!editable&&<p className="text-sm text-muted-foreground">開始済み・キャンセル済み・複数枠の予約はこの画面では変更できません。</p>}
    </>}
  </div>;
}
