'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/admin';
import { dateKey, timeLabel, statusLabels, type Reservation } from '@/lib/admin-reservations';

type Summary={next_reservation:Reservation|null;reservations:Reservation[];page:number;last_page:number;total:number};
function DateTime({r}:{r:Reservation}){return <>{dateKey(r.start_at)} {timeLabel(r.start_at)}〜{timeLabel(r.end_at)}</>}
export function PatientReservations({patientId,full=false}:{patientId:string;full?:boolean}){
  const [data,setData]=useState<Summary|null>(null);
  const [page,setPage]=useState(1);
  const [reload,setReload]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const base='/admin/patients/'+encodeURIComponent(patientId);
  useEffect(()=>{
    const c=new AbortController();setLoading(true);setError('');setData(null);
    fetch('/api/admin/patients/'+encodeURIComponent(patientId)+'/reservations?page='+page,{cache:'no-store',signal:c.signal})
      .then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.reservations))throw Error(d.error||'予約情報を取得できませんでした。');return d as Summary})
      .then(d=>{if(!c.signal.aborted)setData(d)})
      .catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:'予約情報を取得できませんでした。')})
      .finally(()=>{if(!c.signal.aborted)setLoading(false)});
    return ()=>c.abort();
  },[patientId,page,reload]);
  const next=data?.next_reservation;
  return <SectionCard title="予約情報" className="mb-6">
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><Link href={'/admin/reservations/new?patient_id='+encodeURIComponent(patientId)}><Button>新規予約</Button></Link>{!full&&<Link href={base+'/reservations'}><Button variant="outline">予約履歴を見る</Button></Link>}<Button variant="outline" onClick={()=>setReload(n=>n+1)}>再読み込み</Button></div>
      {loading?<p role="status" className="text-sm text-muted-foreground">予約情報を読み込み中...</p>:error?<p role="alert" className="text-sm text-destructive">{error}</p>:data&&<>
        <div className="rounded-lg border p-4 space-y-2"><h3 className="font-medium">次回予約</h3>{next?<><p className="font-semibold"><DateTime r={next}/></p><p className="text-sm">{next.menu} ・ {Number(next.price).toLocaleString('ja-JP')}円</p><div className="flex flex-wrap gap-2"><Link href={'/admin/reservations/'+next.id}><Button size="sm" variant="outline">詳細・キャンセル</Button></Link>{Date.parse(next.start_at)>Date.now()&&<Link href={'/admin/reservations/'+next.id+'/edit'}><Button size="sm" variant="outline">予約変更</Button></Link>}</div></>:<p className="text-sm text-muted-foreground">現在、次回予約はありません。</p>}</div>
        <div><h3 className="font-medium mb-2">{full?'予約履歴':'最近の予約'}（{data.total}件）</h3>
          {!data.reservations.length?<p className="text-sm text-muted-foreground">予約履歴はありません。</p>:<div className="divide-y rounded border">{(full?data.reservations:data.reservations.slice(0,5)).map(r=><Link key={r.id+'-'+r.event_id} href={'/admin/reservations/'+r.id} className="block p-3 hover:bg-accent"><div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-medium"><DateTime r={r}/></span><span>{statusLabels[r.status]}</span></div><p className="text-sm text-muted-foreground">{r.menu}</p></Link>)}</div>}
          {full&&<div className="flex items-center gap-3 mt-3"><Button variant="outline" size="sm" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>前へ</Button><span className="text-sm">{data.page} / {data.last_page}</span><Button variant="outline" size="sm" disabled={page>=data.last_page} onClick={()=>setPage(p=>p+1)}>次へ</Button></div>}
        </div>
      </>}
      <p className="text-xs text-muted-foreground">予約履歴は通院履歴とは別に管理されます。予約日時の経過だけでは来院済みになりません。</p>
    </div>
  </SectionCard>;
}
