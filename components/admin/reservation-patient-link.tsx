'use client';
import {useState,useRef} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {bookingFetch} from '@/lib/admin-reservations';
type Patient={id:string;name:string;kana:string|null;phone:string|null};
export function ReservationPatientLink({id,name,phone,onLinked}:{id:string;name:string|null;phone?:string|null;onLinked:()=>void}){
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<Patient[]>([]);
  const [selected,setSelected]=useState<Patient|null>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [searched,setSearched]=useState(false);
  const lock=useRef(false);
  async function search(e:React.FormEvent){
    e.preventDefault();if(lock.current)return;
    const q=query.trim().replace(/[(),.%_*"\\]/g,' ').trim();if(!q)return;
    lock.current=true;setBusy(true);setError('');setSelected(null);setConfirmed(false);setResults([]);setSearched(false);
    try{
      const res=await fetch('/api/admin/patients?'+new URLSearchParams({q}),{cache:'no-store'});
      const data=await res.json();if(!res.ok||!Array.isArray(data.patients))throw Error('患者検索に失敗しました。');
      setResults(data.patients);setSearched(true);
    }catch(e){setError(e instanceof Error?e.message:'患者検索に失敗しました。')}
    finally{lock.current=false;setBusy(false)}
  }
  async function link(){
    if(!selected||!confirmed||lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{
      const result=await bookingFetch<{linked:boolean}>('/'+encodeURIComponent(id)+'/link-patient',{method:'POST',body:JSON.stringify({patient_id:selected.id,identity_confirmed:true})});
      if(result.linked!==true)throw Error('紐付け結果を確認できませんでした。');
      onLinked();
    }catch(e){setError((e instanceof Error?e.message:'紐付けに失敗しました。')+' 予約詳細を再読み込みして結果を確認してください。')}
    finally{lock.current=false;setBusy(false)}
  }
  return <section className="rounded-lg border bg-card p-5 space-y-3">
    <h2 className="font-semibold">MyCare患者との紐付け</h2>
    <p className="text-sm">既存予約の氏名：{name||'未登録'}／電話番号：{phone||'未登録'}。予約日時・施術内容は変更されません。</p>
    <form className="flex gap-2" onSubmit={search}><Input aria-label="患者検索" placeholder="氏名・カナ・電話番号" value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setSelected(null);setConfirmed(false);setResults([]);setSearched(false)}}/><Button disabled={busy||!query.trim()} type="submit">検索</Button></form>
    {searched&&!results.length&&<p className="text-sm">該当患者なし</p>}
    {results.length>50&&<p className="text-sm">検索条件を絞り込んでください。</p>}
    <div className="max-h-52 overflow-y-auto">{results.slice(0,50).map(p=><button type="button" disabled={busy} key={p.id} aria-pressed={selected?.id===p.id} className={'block w-full text-left border rounded p-2 mb-1 '+(selected?.id===p.id?'bg-accent':'')} onClick={()=>{setSelected(p);setConfirmed(false)}}>{p.name}　{p.kana||''}　{p.phone||''}</button>)}</div>
    {selected&&<div className="space-y-2"><p className="text-sm font-medium">紐付け先：{selected.name}（{selected.phone||'電話番号未登録'}）</p><label className="flex gap-2 text-sm"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>氏名だけでなく電話番号等で同一患者と確認しました。</label><p className="text-xs text-muted-foreground">紐付け後、この画面から別の患者への変更はできません。</p><Button disabled={busy||!confirmed} onClick={()=>void link()}>患者と紐付ける</Button></div>}
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
