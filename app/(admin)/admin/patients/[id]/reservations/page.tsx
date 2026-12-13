'use client';
import { PageHeader } from '@/components/admin';
import { PatientReservations } from '@/components/admin/patient-reservations';
export default function PatientReservationHistory({params}:{params:{id:string}}){
  return <div><PageHeader title="患者の予約履歴" description="次回予約・予約履歴の確認" backHref={'/admin/patients/'+encodeURIComponent(params.id)}/><PatientReservations key={params.id} patientId={params.id} full/></div>;
}
