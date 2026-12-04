import type {Metadata} from 'next';
import {ManageAppointment} from '@/components/site/appointment-booking';
import {DocumentLanguage} from '@/components/site/document-language';
export const metadata:Metadata={title:'Manage your appointment',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Manage(){return <><DocumentLanguage lang="en"/><ManageAppointment language="en"/></>;}
